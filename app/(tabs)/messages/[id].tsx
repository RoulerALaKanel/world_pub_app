import { useState, useEffect, useRef } from 'react';
import {
  View, Text, FlatList, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { TOTAL_TAB_BAR_HEIGHT } from '../_layout';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams, router } from 'expo-router';
import { useAuth } from '../../../src/context/AuthContext';
import { supabase } from '../../../src/lib/supabase';
import { channelName } from '../../../src/lib/realtime';
import { withRetry } from '../../../src/lib/apiClient';
import { logger } from '../../../src/lib/logger';
import { containsPersonalInfo } from '../../../src/lib/messageFilter';
import { Message, Profile } from '../../../src/lib/database.types';
import { useTheme } from '../../../src/theme/ThemeContext';
import { ChevronLeft, Send, Shield, MoreVertical } from 'lucide-react-native';

import { useBlockedIds } from '../../../src/lib/safety';
import { SafetyMenu } from '../../../src/components/SafetyMenu';
import { tr, locale } from '../../../src/i18n/tr';
function isOnline(lastSeen?: string | null): boolean {
  if (!lastSeen) return false;
  return Date.now() - new Date(lastSeen).getTime() < 60_000;
}

export default function ConversationScreen() {
  const { id: convId } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const { theme, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const [partner, setPartner] = useState<Profile | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [safety, setSafety] = useState<{ messageId?: string } | null>(null);
  const blockedIds = useBlockedIds();
  const flatRef = useRef<FlatList>(null);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // Mise à jour last_seen toutes les 30 s
  useEffect(() => {
    if (!user) return;
    const update = () =>
      supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', user.id)
        .then(() => {}, () => {});
    update();
    const interval = setInterval(update, 30_000);
    return () => clearInterval(interval);
  }, [user]);

  // Chargement initial
  useEffect(() => {
    if (!convId || !user) return;
    (async () => {
      try {
        const { data: conv, error: convErr } = await supabase
          .from('conversations')
          .select('*')
          .eq('id', convId)
          .maybeSingle();
        if (convErr) throw convErr;
        if (!conv) { router.back(); return; }

        const partnerId = conv.participant_a === user.id ? conv.participant_b : conv.participant_a;

        const [{ data: partnerData }, { data: msgs, error: msgsErr }] = await Promise.all([
          supabase.from('profiles').select('id,display_name,avatar_url,last_seen').eq('id', partnerId).maybeSingle(),
          supabase.from('messages').select('*').eq('conversation_id', convId)
            .order('created_at', { ascending: true }).limit(100),
        ]);

        if (msgsErr) throw msgsErr;
        setPartner(partnerData as Profile | null);
        setMessages(msgs || []);

        supabase.from('messages')
          .update({ is_read: true })
          .eq('conversation_id', convId)
          .neq('sender_id', user.id)
          .then(() => {}, () => {});

        channelRef.current = supabase
          .channel(channelName(`conv-${convId}`))
          .on('postgres_changes', {
            event: 'INSERT', schema: 'public', table: 'messages',
            filter: `conversation_id=eq.${convId}`,
          }, (payload) => {
            setMessages((prev) => [...prev, payload.new as Message]);
            setTimeout(() => flatRef.current?.scrollToEnd(), 100);
            if (payload.new.sender_id !== user.id) {
              supabase.from('messages').update({ is_read: true }).eq('id', payload.new.id)
                .then(() => {}, () => {});
            }
          })
          .subscribe();
      } catch (err) {
        logger.captureError('conv_screen_load', err);
      } finally {
        setLoading(false);
      }
    })();
    return () => { if (channelRef.current) supabase.removeChannel(channelRef.current); };
  }, [convId, user]);

  const sendMessage = async () => {
    if (!text.trim() || !convId || !user || sending) return;
    const content = text.trim();

    if (containsPersonalInfo(content)) {
      Alert.alert(
        tr('Coordonnées détectées'),
        tr('Les numéros de téléphone et adresses email ne sont pas autorisés. Échangez uniquement via l\'app.'),
        [{ text: tr('Compris') }]
      );
      return;
    }

    setText('');
    setSending(true);
    try {
      const { error } = await withRetry(async () =>
        supabase.from('messages').insert({
          conversation_id: convId,
          sender_id: user.id,
          content,
          is_read: false,
        })
      );
      if (error) {
        Alert.alert(tr('Message non envoyé'), error.message.includes('blocked')
          ? tr('Vous ne pouvez plus échanger avec cet utilisateur.')
          : tr('Une erreur est survenue. Réessayez.'));
        throw error;
      }
      supabase.from('conversations')
        .update({ last_message_at: new Date().toISOString() })
        .eq('id', convId)
        .then(() => {}, () => {});
    } catch (err) {
      logger.captureError('conv_screen_send', err);
      setText(content);
    } finally {
      setSending(false);
    }
  };

  const online = isOnline((partner as any)?.last_seen);
  const initials = (name?: string | null) => (name || '?')[0].toUpperCase();

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <ActivityIndicator style={{ marginTop: 80 }} color={theme.accent} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: theme.surface }]}
          onPress={() => router.back()}
        >
          <ChevronLeft size={22} color={theme.textSecondary} strokeWidth={2} />
        </TouchableOpacity>
        <View style={{ position: 'relative' }}>
          <View style={[styles.avatar, { backgroundColor: theme.accent + '33' }]}>
            <Text style={[styles.avatarText, { color: theme.accent }]}>{initials(partner?.display_name)}</Text>
          </View>
          {online && <View style={[styles.onlineDot, { backgroundColor: theme.success, borderColor: theme.background }]} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.name, { color: theme.textPrimary }]}>{partner?.display_name || tr('Utilisateur')}</Text>
          <Text style={[styles.status, { color: online ? theme.success : theme.textMuted }]}>
            {online ? tr('En ligne') : tr('Hors ligne')}
          </Text>
        </View>
        {partner && (
          <TouchableOpacity onPress={() => setSafety({})} accessibilityLabel={tr('Signaler ou bloquer')} hitSlop={12}>
            <MoreVertical size={20} color={theme.textSecondary} strokeWidth={2} />
          </TouchableOpacity>
        )}
      </View>

      {/* Messages + barre de saisie dans KeyboardAvoidingView */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? TOTAL_TAB_BAR_HEIGHT : 0}
      >
        <FlatList
          ref={flatRef}
          data={messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={styles.msgList}
          onContentSizeChange={() => flatRef.current?.scrollToEnd({ animated: false })}
          removeClippedSubviews
          renderItem={({ item: msg }) => {
            const isMine = msg.sender_id === user?.id;
            return (
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={isMine}
                onLongPress={() => setSafety({ messageId: msg.id })}
                style={[
                styles.bubble,
                isMine
                  ? [styles.bubbleMine, { backgroundColor: theme.accent }]
                  : [styles.bubbleOther, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }],
              ]}>
                <Text style={[styles.bubbleText, isMine ? styles.bubbleTextMine : { color: theme.textPrimary }]}>
                  {msg.content}
                </Text>
                <Text style={[styles.bubbleTime, { color: isMine ? 'rgba(255,255,255,0.5)' : theme.textMuted }]}>
                  {new Date(msg.created_at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}
                </Text>
              </TouchableOpacity>
            );
          }}
        />

        {/* Barre de saisie */}
        <View style={[styles.securityBanner, { borderTopColor: theme.border }]}>
          <Shield size={11} color={theme.textMuted} strokeWidth={2} />
          <Text style={[styles.securityText, { color: theme.textMuted }]}>
            {tr('Les coordonnées personnelles sont protégées — échangez uniquement via l\'app')}</Text>
        </View>
        {partner && blockedIds.has(partner.id) ? (
          <TouchableOpacity style={[styles.inputRow, { borderTopColor: theme.border, justifyContent: 'center' }]} onPress={() => setSafety({})}>
            <Text style={[styles.securityText, { color: theme.textSecondary, textAlign: 'center' }]}>{tr('Utilisateur bloqué. Touchez pour débloquer.')}</Text>
          </TouchableOpacity>
        ) : (
        <View style={[styles.inputRow, { borderTopColor: theme.border, backgroundColor: theme.background }]}>
          <TextInput
            style={[styles.input, { backgroundColor: theme.surface, color: theme.textPrimary, borderColor: theme.border }]}
            value={text}
            onChangeText={setText}
            placeholder={tr('Message...')}
            placeholderTextColor={theme.textMuted}
            multiline
          />
          <TouchableOpacity
            style={[styles.sendBtn, { backgroundColor: theme.accent, shadowColor: theme.accent }, (!text.trim() || sending) && { opacity: 0.4 }]}
            onPress={sendMessage}
            disabled={!text.trim() || sending}
          >
            {sending
              ? <ActivityIndicator size="small" color="#fff" />
              : <Send size={18} color="#fff" strokeWidth={2} />
            }
          </TouchableOpacity>
        </View>
        )}
      </KeyboardAvoidingView>
      {partner && (
        <SafetyMenu targetId={partner.id} messageId={safety?.messageId} visible={!!safety} onClose={() => setSafety(null)} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, gap: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 15, fontWeight: '700' },
  name: { fontSize: 16, fontWeight: '700' },
  status: { fontSize: 11, marginTop: 1 },
  onlineDot: { position: 'absolute', bottom: 0, right: 0, width: 10, height: 10, borderRadius: 5, borderWidth: 2 },

  msgList: { padding: 16, gap: 10, flexGrow: 1 },
  bubble: { maxWidth: '78%', borderRadius: 18, padding: 12, paddingHorizontal: 14 },
  bubbleMine: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  bubbleOther: { alignSelf: 'flex-start', borderBottomLeftRadius: 4, borderWidth: 1 },
  bubbleText: { fontSize: 15, lineHeight: 21 },
  bubbleTextMine: { color: '#fff' },
  bubbleTime: { fontSize: 10, marginTop: 4 },

  securityBanner: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingVertical: 6, borderTopWidth: 1 },
  securityText: { fontSize: 11, flex: 1 },

  inputRow: { flexDirection: 'row', gap: 10, paddingTop: 12, paddingBottom: 12, paddingHorizontal: 12, alignItems: 'flex-end' },
  input: { flex: 1, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, maxHeight: 100, borderWidth: 1 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.4, shadowRadius: 8, elevation: 4 },
});
