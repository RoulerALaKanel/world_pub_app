import { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { useAuth } from '../../../src/context/AuthContext';
import { supabase } from '../../../src/lib/supabase';
import { channelName } from '../../../src/lib/realtime';
import { withRetry, throttle } from '../../../src/lib/apiClient';
import { logger } from '../../../src/lib/logger';
import { Conversation, Profile } from '../../../src/lib/database.types';
import { Radius } from '../../../src/lib/theme';
import { useTheme } from '../../../src/theme/ThemeContext';
import { MessageCircle, ChevronRight } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';

import { useBlockedIds } from '../../../src/lib/safety';
import { tr, locale } from '../../../src/i18n/tr';
interface ConvWithProfile extends Conversation { partner?: Profile }

function makeBackoff() {
  let attempt = 0;
  return () => { const d = Math.min(2000 * 2 ** attempt, 30000); attempt++; return d; };
}

function isOnline(lastSeen?: string | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 60_000;
}

export default function MessagesListScreen() {
  const blockedIds = useBlockedIds();
  const { user } = useAuth();
  const { theme, isDark } = useTheme();
  const { t } = useTranslation();
  const [convs, setConvs] = useState<ConvWithProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const listChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backoff = useRef(makeBackoff());

  const loadConvs = useCallback(async () => {
    if (!user) return;
    try {
      setError(null);
      const { data, error: err } = await withRetry(() =>
        supabase.from('conversations')
          .select('*')
          .or(`participant_a.eq.${user.id},participant_b.eq.${user.id}`)
          .order('last_message_at', { ascending: false })
      );
      if (err) throw err;
      if (!data) { setLoading(false); return; }
      const partnerIds = data.map((c) => c.participant_a === user.id ? c.participant_b : c.participant_a);
      const { data: profiles } = await withRetry(() =>
        supabase.from('profiles').select('id,display_name,avatar_url,last_seen').in('id', partnerIds)
      );
      const profileMap: Record<string, Profile> = {};
      (profiles || []).forEach((p) => { profileMap[p.id] = p as unknown as Profile; });
      setConvs(data.map((c) => ({ ...c, partner: profileMap[c.participant_a === user.id ? c.participant_b : c.participant_a] })));
    } catch (err) {
      logger.captureError('messages_load_convs', err);
      setError(tr('Impossible de charger les conversations.'));
    } finally {
      setLoading(false);
    }
  }, [user]);

  const throttledLoad = useCallback(throttle(loadConvs, 2000), [loadConvs]);

  const subscribeConvList = useCallback(() => {
    if (!user) return;
    const ch = supabase.channel(channelName('msgs-list'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, throttledLoad)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'conversations' }, throttledLoad)
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR') {
          if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = setTimeout(() => {
            supabase.removeChannel(ch);
            subscribeConvList();
          }, backoff.current());
        } else if (status === 'SUBSCRIBED') {
          backoff.current = makeBackoff();
        }
      });
    listChannelRef.current = ch;
  }, [user, throttledLoad]);

  useEffect(() => {
    if (!user) return;
    loadConvs();
    subscribeConvList();
    return () => {
      if (listChannelRef.current) supabase.removeChannel(listChannelRef.current);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    };
  }, [user, loadConvs, subscribeConvList]);

  const initials = (name?: string) => (name || '?')[0].toUpperCase();

  const visible = convs.filter((c) => !blockedIds.has(c.participant_a) && !blockedIds.has(c.participant_b));

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.textPrimary }]}>{t('messages')}</Text>
      </View>
      {error && (
        <View style={[styles.errorBox, { backgroundColor: theme.danger + '20' }]}>
          <Text style={[styles.errorText, { color: theme.danger }]}>{error}</Text>
          <TouchableOpacity onPress={loadConvs}>
            <Text style={[styles.retryText, { color: theme.accent }]}>{tr('Réessayer')}</Text>
          </TouchableOpacity>
        </View>
      )}
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} />
      ) : visible.length === 0 ? (
        <View style={styles.empty}>
          <View style={[styles.emptyIconBox, { backgroundColor: theme.accent + '20' }]}>
            <MessageCircle size={32} color={theme.accent} strokeWidth={1.5} />
          </View>
          <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>{t('no_conversations')}</Text>
          <Text style={[styles.emptySub, { color: theme.textSecondary }]}>{tr('Démarrez depuis la marketplace en contactant un influenceur')}</Text>
        </View>
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          renderItem={({ item: conv }) => {
            const online = isOnline((conv.partner as any)?.last_seen);
            return (
              <TouchableOpacity
                style={[styles.convCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
                onPress={() => router.push(`/(tabs)/messages/${conv.id}` as any)}
                activeOpacity={0.75}
              >
                <View style={[styles.convAvatar, { backgroundColor: theme.accent + '22' }]}>
                  <Text style={[styles.convAvatarText, { color: theme.accent }]}>{initials(conv.partner?.display_name)}</Text>
                  <View style={[styles.convOnline, { backgroundColor: online ? theme.success : theme.border, borderColor: theme.surface }]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.convName, { color: theme.textPrimary }]}>{conv.partner?.display_name || tr('Utilisateur')}</Text>
                  <Text style={[styles.convTime, { color: theme.textMuted }]}>{new Date(conv.last_message_at).toLocaleDateString(locale())}</Text>
                </View>
                <ChevronRight size={16} color={theme.textMuted} strokeWidth={2} />
              </TouchableOpacity>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 20, paddingVertical: 16 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },

  errorBox: { margin: 16, borderRadius: 12, padding: 12, gap: 6 },
  errorText: { fontSize: 13, textAlign: 'center' },
  retryText: { fontWeight: '600', fontSize: 13, textAlign: 'center' },

  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 12 },
  emptyIconBox: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptySub: { fontSize: 14, textAlign: 'center', lineHeight: 20 },

  convCard: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.md, padding: 14, gap: 12, borderWidth: 1 },
  convAvatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  convAvatarText: { fontSize: 18, fontWeight: '700' },
  convOnline: { position: 'absolute', bottom: 1, right: 1, width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  convName: { fontSize: 15, fontWeight: '600' },
  convTime: { fontSize: 12, marginTop: 2 },
});
