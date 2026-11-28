import { useState, useEffect, useRef } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet, ScrollView,
  Animated, ActivityIndicator,
} from 'react-native';
import { useRouter, useNavigation } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius } from '../../src/lib/theme';
import { Shield, Check, ChevronRight, ChevronLeft, CircleAlert as AlertCircle } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';


import { tr } from '../../src/i18n/tr';
type Platform = 'instagram' | 'tiktok' | 'youtube' | 'twitch' | 'snapchat';
type VerifyState = 'idle' | 'loading' | 'success' | 'error';

interface PlatformConfig {
  id: Platform;
  label: string;
  color: string;
  bgColor: string;
  envKey: string;
}

const PLATFORMS: PlatformConfig[] = [
  { id: 'instagram', label: tr('Instagram'),  color: '#E1306C', bgColor: '#E1306C22', envKey: 'EXPO_PUBLIC_INSTAGRAM_CLIENT_ID' },
  { id: 'tiktok',    label: tr('TikTok'),     color: '#F0F0F5', bgColor: '#F0F0F510', envKey: 'EXPO_PUBLIC_TIKTOK_CLIENT_ID' },
  { id: 'youtube',   label: tr('YouTube'),    color: '#FF0000', bgColor: '#FF000022', envKey: 'EXPO_PUBLIC_GOOGLE_CLIENT_ID' },
  { id: 'twitch',    label: tr('Twitch'),     color: '#9146FF', bgColor: '#9146FF22', envKey: 'EXPO_PUBLIC_TWITCH_CLIENT_ID' },
  { id: 'snapchat',  label: tr('Snapchat'),   color: '#FFFC00', bgColor: '#FFFC0018', envKey: 'EXPO_PUBLIC_SNAPCHAT_CLIENT_ID' },
];

// AUTH: Small SVG-like platform icons using Text (no native SVG dep required)
function PlatformIcon({ platform, size, color }: { platform: Platform; size: number; color: string }) {
  const icons: Record<Platform, string> = {
    instagram: '📸',
    tiktok:    '🎵',
    youtube:   '▶',
    twitch:    '🎮',
    snapchat:  '👻',
  };
  return <Text style={{ fontSize: size - 2, lineHeight: size + 4 }}>{icons[platform]}</Text>;
}

// AUTH: Build OAuth authorization URL for each platform.
// Only the public client id lives in the app; the code returned by the
// platform is exchanged server-side by supabase/functions/verify-social.
const CLIENT_IDS: Record<Platform, string | undefined> = {
  instagram: process.env.EXPO_PUBLIC_INSTAGRAM_CLIENT_ID,
  tiktok:    process.env.EXPO_PUBLIC_TIKTOK_CLIENT_ID,
  youtube:   process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID,
  twitch:    process.env.EXPO_PUBLIC_TWITCH_CLIENT_ID,
  snapchat:  process.env.EXPO_PUBLIC_SNAPCHAT_CLIENT_ID,
};

const isConfigured = (platform: Platform) => {
  const id = CLIENT_IDS[platform];
  return !!id && !id.startsWith('your_') && id !== '__placeholder__';
};

function buildAuthUrl(platform: Platform, redirectUri: string, state: string): string {
  const clientId = encodeURIComponent(CLIENT_IDS[platform] ?? '');
  const redirect = encodeURIComponent(redirectUri);
  switch (platform) {
    case 'instagram': // Instagram API with Instagram Login (Basic Display was shut down in Dec 2024)
      return `https://www.instagram.com/oauth/authorize?client_id=${clientId}&redirect_uri=${redirect}&response_type=code&scope=instagram_business_basic&state=${state}`;
    case 'tiktok':
      return `https://www.tiktok.com/v2/auth/authorize/?client_key=${clientId}&redirect_uri=${redirect}&response_type=code&scope=${encodeURIComponent('user.info.basic,user.info.profile,user.info.stats')}&state=${state}`;
    case 'youtube':
      return `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${redirect}&response_type=code&scope=${encodeURIComponent('https://www.googleapis.com/auth/youtube.readonly')}&state=${state}`;
    case 'twitch':
      return `https://id.twitch.tv/oauth2/authorize?client_id=${clientId}&redirect_uri=${redirect}&response_type=code&scope=user%3Aread%3Aemail&state=${state}`;
    case 'snapchat':
      return `https://accounts.snapchat.com/login/oauth2/authorize?client_id=${clientId}&redirect_uri=${redirect}&response_type=code&scope=${encodeURIComponent('https://auth.snapchat.com/oauth2/api/user.display_name')}&state=${state}`;
    default:
      return '';
  }
}

function readCallback(resultUrl: string): { code: string | null; state: string | null; error: string | null } {
  const query = resultUrl.split('?')[1]?.split('#')[0] ?? '';
  const params = new URLSearchParams(query);
  return { code: params.get('code'), state: params.get('state'), error: params.get('error') };
}

export default function VerifyIdentityScreen() {
  const { user, refreshProfile } = useAuth();
  const { theme, isDark } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const router = useRouter();
  const [state, setState] = useState<VerifyState>('idle');
  const [activePlatform, setActivePlatform] = useState<Platform | null>(null);
  const [verifiedUsername, setVerifiedUsername] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [retrying, setRetrying] = useState(false);

  const scaleAnim = useRef(new Animated.Value(0)).current;
  const isLeavingRef = useRef(false);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove' as any, (e: any) => {
      if (isLeavingRef.current) return;
      e.preventDefault();
    });
    return () => unsubscribe();
  }, [navigation]);

  useEffect(() => {
    if (state === 'success') {
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 60,
        friction: 6,
        useNativeDriver: true,
      }).start();
    }
  }, [state]);

  const handlePlatformPress = async (platform: PlatformConfig) => {
    if (state === 'loading') return;
    setActivePlatform(platform.id);
    setState('loading');
    setErrorMsg('');
    try {
      await launchOAuth(platform.id);
    } catch (err) {
      // handled inside launchOAuth
    }
  };

  const launchOAuth = async (platform: Platform, isRetry = false) => {
    if (!isConfigured(platform)) {
      setState('error');
      setErrorMsg(tr('La vérification par ce réseau n’est pas encore disponible. Choisis-en un autre ou réessaie plus tard.'));
      return;
    }
    const redirectUri = makeRedirectUri({ scheme: 'collabify', path: 'auth/verify-identity' });
    const stateParam = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      `${Date.now()}-${Math.random()}`,
    );
    const url = buildAuthUrl(platform, redirectUri, stateParam);
    const result = await WebBrowser.openAuthSessionAsync(url, redirectUri);

    if (result.type === 'cancel' || result.type === 'dismiss') {
      setState('error');
      setErrorMsg(tr('Vérification annulée. Choisis un réseau pour continuer.'));
      return;
    }
    if (result.type === 'success' && result.url) {
      const cb = readCallback(result.url);
      if (cb.error || !cb.code) {
        setState('error');
        setErrorMsg(tr('Autorisation refusée par le réseau social.'));
        return;
      }
      if (cb.state !== stateParam) {
        // Response not issued for this request (CSRF protection)
        setState('error');
        setErrorMsg(tr('Réponse de connexion invalide. Réessaie.'));
        return;
      }
      await saveVerification(platform, cb.code, redirectUri);
      return;
    }
    if (!isRetry) {
      setRetrying(true);
      await launchOAuth(platform, true);
      setRetrying(false);
    } else {
      setState('error');
      setErrorMsg(tr('Problème de connexion. Réessaie dans quelques instants.'));
    }
  };

  // The edge function exchanges the code with the platform, reads the real
  // account and sets the verification fields (clients can no longer write them).
  const saveVerification = async (platform: Platform, code: string, redirectUri: string) => {
    if (!user) return;
    const { data, error } = await supabase.functions.invoke('verify-social', {
      body: { platform, code, redirect_uri: redirectUri },
    });
    if (error || !data?.username) {
      setState('error');
      setErrorMsg(data?.error ?? tr('Impossible de vérifier ce compte. Réessaie.'));
      return;
    }
    await refreshProfile();
    setVerifiedUsername(data.username);
    setState('success');
  };

  const handleContinue = () => { router.replace('/(tabs)'); };
  const handleRetry = () => { setState('idle'); setErrorMsg(''); setActivePlatform(null); };

  // ── SUCCESS SCREEN ──────────────────────────────────────────────────────────
  if (state === 'success' && activePlatform) {
    const pc = PLATFORMS.find(p => p.id === activePlatform)!;
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={styles.successWrap}>
          <Animated.View style={[styles.successCircle, { backgroundColor: theme.success + '20', transform: [{ scale: scaleAnim }] }]}>
            <Check size={36} color={theme.success} strokeWidth={3} />
          </Animated.View>
          <Text style={[styles.successTitle, { color: theme.textPrimary }]}>{tr('Identité vérifiée ✓')}</Text>
          <View style={[styles.usernameRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <PlatformIcon platform={activePlatform} size={20} color={pc.color} />
            <Text style={[styles.successUsername, { color: theme.textPrimary }]}>{verifiedUsername}</Text>
          </View>
          <Text style={[styles.successSub, { color: theme.textSecondary }]}>{tr('Ton compte est maintenant vérifié. Tu peux publier tes services et recevoir des commandes.')}</Text>

          <TouchableOpacity style={[styles.continueBtn, { backgroundColor: theme.accent, shadowColor: theme.accent }]} onPress={handleContinue} activeOpacity={0.85}>
            <Text style={styles.continueBtnText}>{tr('Continuer')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ── MAIN VERIFICATION SCREEN ────────────────────────────────────────────────
  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()} activeOpacity={0.7}>
        <ChevronLeft size={18} color={theme.textSecondary} strokeWidth={2} />
        <Text style={[styles.backBtnText, { color: theme.textSecondary }]}>{tr('Retour')}</Text>
      </TouchableOpacity>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

        <View style={styles.progressWrap}>
          <View style={[styles.progressTrack, { backgroundColor: theme.surface }]}>
            <View style={[styles.progressFill, { backgroundColor: theme.accent }]} />
          </View>
          <Text style={[styles.stepCount, { color: theme.textMuted }]}>3 / 4</Text>
        </View>

        <View style={[styles.iconWrap, { backgroundColor: theme.accentLight }]}>
          <Shield size={32} color={theme.accent} strokeWidth={1.8} />
        </View>

        <Text style={[styles.title, { color: theme.textPrimary }]}>{t('verify_identity')}</Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]}>{t('verify_subtitle')}</Text>

        {state === 'error' && (
          <View style={[styles.errorToast, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <AlertCircle size={16} color={theme.warning} strokeWidth={2} />
            <Text style={[styles.errorToastText, { color: theme.textPrimary }]}>{errorMsg}</Text>
            <TouchableOpacity onPress={handleRetry} style={styles.retryInline}>
              <Text style={[styles.retryInlineText, { color: theme.accent }]}>{tr('Réessayer')}</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.platformList}>
          {PLATFORMS.map((platform) => {
            const isLoading = state === 'loading' && activePlatform === platform.id;
            return (
              <TouchableOpacity
                key={platform.id}
                style={[styles.platformBtn, { backgroundColor: theme.surface, borderColor: theme.border }, isLoading && { opacity: 0.7 }]}
                onPress={() => handlePlatformPress(platform)}
                activeOpacity={0.7}
                disabled={state === 'loading'}
              >
                <View style={[styles.platformIconCircle, { backgroundColor: platform.bgColor }]}>
                  <PlatformIcon platform={platform.id} size={24} color={platform.color} />
                </View>
                <Text style={[styles.platformLabel, { color: theme.textPrimary }]}>{t('continue_with')} {platform.label}</Text>
                {isLoading
                  ? <ActivityIndicator size="small" color={theme.textSecondary} />
                  : <ChevronRight size={18} color={theme.textSecondary} strokeWidth={2} />
                }
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.privacyNote, { color: theme.textSecondary }]}>
          {tr('🔒 Nous accédons uniquement à ton nom d\'utilisateur public. Aucun post ne sera publié.')}</Text>

        <TouchableOpacity
          style={styles.skipBtn}
          onPress={() => { isLeavingRef.current = true; router.replace('/(tabs)'); }}
          activeOpacity={0.7}
        >
          <ChevronLeft size={18} color={theme.textSecondary} strokeWidth={2} />
          <Text style={[styles.backBtnText, { color: theme.textSecondary }]}>{tr('Ignorer pour le moment')}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
  backBtnText: { fontSize: 15, fontWeight: '500' },
  scroll: { flexGrow: 1, paddingHorizontal: 24, paddingBottom: 40 },

  progressWrap: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 16, paddingBottom: 8 },
  progressTrack: { flex: 1, height: 4, borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: '100%', width: '75%', borderRadius: 2 },
  stepCount: { fontSize: 12, fontWeight: '600', width: 32, textAlign: 'right' },

  iconWrap: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginTop: 28, marginBottom: 20 },

  title: { fontSize: 22, fontWeight: '700', textAlign: 'center', marginBottom: 8 },
  subtitle: { fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 28 },

  errorToast: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, padding: 14, marginBottom: 16, borderWidth: 1 },
  errorToastText: { flex: 1, fontSize: 13, lineHeight: 18 },
  retryInline: { paddingHorizontal: 10, paddingVertical: 4 },
  retryInlineText: { fontSize: 13, fontWeight: '600' },

  platformList: { gap: 12, marginBottom: 24 },
  platformBtn: {
    height: 56,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 14,
  },
  platformIconCircle: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  platformLabel: { flex: 1, fontSize: 15, fontWeight: '600' },

  privacyNote: { fontSize: 12, textAlign: 'center', lineHeight: 18 },
  skipBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, justifyContent: 'center', paddingVertical: 14, marginTop: 8 },

  successWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 16 },
  successCircle: { width: 100, height: 100, borderRadius: 50, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  successTitle: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  usernameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1 },
  successUsername: { fontSize: 15, fontWeight: '600' },
  successSub: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  continueBtn: {
    width: '100%',
    height: 54,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 7,
  },
  continueBtnText: { fontSize: 16, fontWeight: '700', color: '#fff' },
});
