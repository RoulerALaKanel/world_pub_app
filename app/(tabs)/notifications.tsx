import { useState, useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { channelName } from '../../src/lib/realtime';
import { Notification } from '../../src/lib/database.types';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { Bell, CheckCheck, Shield, ChevronRight } from 'lucide-react-native';
import { BackHeader } from '../../src/components/BackHeader';


import { tr, locale } from '../../src/i18n/tr';
export default function NotificationsScreen() {
  const { user, profile } = useAuth();
  const { theme, isDark } = useTheme();
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);

  const TYPE_CONFIG: Record<string, { emoji: string; color: string }> = {
    message:        { emoji: '💬', color: theme.accent   },
    order:          { emoji: '📦', color: theme.gold     },
    offer:          { emoji: '💰', color: theme.success  },
    accepted:       { emoji: '✅', color: theme.success  },
    declined:       { emoji: '❌', color: theme.danger   },
    recommendation: { emoji: '⭐', color: theme.accent   },
  };

  useEffect(() => {
    if (!user) return;
    load();
    const ch = supabase.channel(channelName('notifs-screen'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${user.id}` },
        (payload) => setNotifs((prev) => [payload.new as Notification, ...prev]))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user]);

  const load = async () => {
    const { data } = await supabase.from('notifications').select('*').eq('user_id', user!.id).order('created_at', { ascending: false }).limit(50);
    setNotifs(data || []);
    setLoading(false);
  };

  const markRead = async (id: string) => {
    setNotifs((prev) => prev.map((n) => n.id === id ? { ...n, is_read: true } : n));
    await supabase.from('notifications').update({ is_read: true }).eq('id', id);
  };

  const markAllRead = async () => {
    setNotifs((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await supabase.from('notifications').update({ is_read: true }).eq('user_id', user!.id);
  };

  const unreadCount = notifs.filter((n) => !n.is_read).length;
  const needsVerification = profile?.role === 'influencer' && !profile?.verified_badge && !profile?.is_identity_verified;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader
        title={tr('Notifications')}
        rightElement={unreadCount > 0 ? (
          <TouchableOpacity onPress={markAllRead} activeOpacity={0.75}>
            <CheckCheck size={20} color={theme.accent} strokeWidth={2} />
          </TouchableOpacity>
        ) : undefined}
      />

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} />
      ) : (
        <>
          {needsVerification && (
            <TouchableOpacity
              style={[styles.verifyCard, { backgroundColor: theme.accent + '10', borderColor: theme.accent + '40' }]}
              onPress={() => router.push('/auth/verify-identity')}
              activeOpacity={0.8}
            >
              <View style={[styles.verifyIconBox, { backgroundColor: theme.accent + '20' }]}>
                <Shield size={20} color={theme.accent} strokeWidth={2} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.verifyTitle, { color: theme.textPrimary }]}>{tr('Vérifiez votre identité')}</Text>
                <Text style={[styles.verifySub, { color: theme.textSecondary }]}>{tr('Connectez un réseau social pour obtenir votre badge vérifié et gagner la confiance des marques.')}</Text>
              </View>
              <ChevronRight size={18} color={theme.accent} strokeWidth={2} />
            </TouchableOpacity>
          )}
          <FlatList
          data={notifs}
          keyExtractor={(n) => n.id}
          contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 100 }}
          showsVerticalScrollIndicator={false}
          renderItem={({ item: n }) => {
            const cfg = TYPE_CONFIG[n.type] || { emoji: '🔔', color: theme.textSecondary };
            return (
              <TouchableOpacity
                style={[styles.notifCard, { backgroundColor: theme.surface, borderColor: theme.border }, !n.is_read && { borderColor: theme.accent + '40', backgroundColor: theme.accent + '08' }]}
                onPress={() => markRead(n.id)}
                activeOpacity={0.75}
              >
                <View style={[styles.notifIconBox, { backgroundColor: cfg.color + '22' }]}>
                  <Text style={styles.notifEmoji}>{cfg.emoji}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.notifTitle, { color: theme.textPrimary }]}>{n.title}</Text>
                  <Text style={[styles.notifBody, { color: theme.textSecondary }]}>{n.body}</Text>
                  <Text style={[styles.notifTime, { color: theme.textMuted }]}>
                    {new Date(n.created_at).toLocaleDateString(locale(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </Text>
                </View>
                {!n.is_read && <View style={[styles.unreadDot, { backgroundColor: cfg.color }]} />}
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={[styles.emptyIconBox, { backgroundColor: theme.accent + '20' }]}>
                <Bell size={32} color={theme.accent} strokeWidth={1.5} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>{tr('Aucune notification')}</Text>
              <Text style={[styles.emptySub, { color: theme.textSecondary }]}>{tr('Vous recevrez ici vos alertes en temps réel')}</Text>
            </View>
          }
        />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  notifCard: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: Radius.md, padding: 14, borderWidth: 1 },
  notifIconBox: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  notifEmoji: { fontSize: 20 },
  notifTitle: { fontSize: 14, fontWeight: '700', marginBottom: 3 },
  notifBody: { fontSize: 13, lineHeight: 18 },
  notifTime: { fontSize: 11, marginTop: 5 },
  unreadDot: { width: 8, height: 8, borderRadius: 4, marginTop: 4 },

  empty: { alignItems: 'center', paddingTop: 80, gap: 12 },
  emptyIconBox: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptySub: { fontSize: 14, textAlign: 'center' },

  verifyCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    marginHorizontal: 16, marginTop: 16, marginBottom: 4,
    borderRadius: Radius.md, padding: 14, borderWidth: 1.5,
  },
  verifyIconBox: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  verifyTitle: { fontSize: 14, fontWeight: '700', marginBottom: 3 },
  verifySub: { fontSize: 12, lineHeight: 17 },
});
