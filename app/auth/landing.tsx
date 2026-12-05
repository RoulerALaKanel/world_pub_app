import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius } from '../../src/lib/theme';
import { Globe, Zap, TrendingUp, Users } from 'lucide-react-native';

import { tr } from '../../src/i18n/tr';

export default function LandingScreen() {
  const { theme, isDark } = useTheme();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <View style={[styles.orb1, { backgroundColor: theme.accent }]} />
      <View style={[styles.orb2, { backgroundColor: theme.accentEnd }]} />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}>
        <View style={[styles.logoRing, { borderColor: theme.accent + '60', backgroundColor: theme.accent + '28', shadowColor: theme.accent }]}>
          <Globe size={34} color="#fff" strokeWidth={1.8} />
        </View>
        <Text style={[styles.brand, { color: theme.textPrimary }]}>{tr('World Pub')}</Text>
        <Text style={[styles.tagline, { color: theme.textSecondary }]}>{tr('La plateforme premium')}{'\n'}{tr('des collaborations influenceurs')}</Text>
        <View style={styles.pillRow}>
          <View style={[styles.pill, { borderColor: theme.border }]}><Text style={[styles.pillText, { color: theme.textSecondary }]}>{tr('Paiement sous séquestre')}</Text></View>
          <View style={[styles.pill, { borderColor: theme.border }]}><Text style={[styles.pillText, { color: theme.textSecondary }]}>{tr('Matching par campagne')}</Text></View>
        </View>
      </View>

      <View style={styles.features}>
        {([
          { Icon: Zap,        color: theme.accent,   title: tr('Matching Instantané'), desc: tr('Les créateurs classés selon votre campagne') },
          { Icon: TrendingUp, color: theme.gold,     title: tr('ROI mesuré'),         desc: tr('Prédictions et suivi des résultats de vos campagnes') },
          { Icon: Users,      color: theme.accent,   title: tr('Réseau Premium'),     desc: tr('Accès exclusif aux créateurs vérifiés') },
        ] as const).map(({ Icon, color, title, desc }, i) => (
          <View key={i} style={[styles.featureCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.featureIconBox, { backgroundColor: color + '22' }]}>
              <Icon size={18} color={color} strokeWidth={2} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.featureTitle, { color: theme.textPrimary }]}>{title}</Text>
              <Text style={[styles.featureDesc, { color: theme.textSecondary }]}>{desc}</Text>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.actions}>
        <TouchableOpacity style={[styles.btnPrimary, { backgroundColor: theme.accent, shadowColor: theme.accent }]} onPress={() => router.push('/auth/register')} activeOpacity={0.85}>
          <Text style={[styles.btnPrimaryText, { color: theme.buttonText }]}>{tr('Commencer maintenant')}</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.btnSecondary, { borderColor: theme.border }]} onPress={() => router.push('/auth/login')} activeOpacity={0.75}>
          <Text style={[styles.btnSecondaryText, { color: theme.textSecondary }]}>{tr('J\'ai déjà un compte')}</Text>
        </TouchableOpacity>
      </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: 'hidden' },
  scroll: { flexGrow: 1 },
  orb1: { position: 'absolute', top: -80, left: -80, width: 280, height: 280, borderRadius: 140, opacity: 0.15 },
  orb2: { position: 'absolute', top: 140, right: -100, width: 200, height: 200, borderRadius: 100, opacity: 0.10 },

  hero: { flexGrow: 1, paddingVertical: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 16 },
  logoRing: {
    width: 82, height: 82, borderRadius: 26,
    borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
    shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.6, shadowRadius: 24, elevation: 12,
  },
  brand: { fontSize: 42, fontWeight: '800', letterSpacing: -1.5 },
  tagline: { fontSize: 17, textAlign: 'center', lineHeight: 26 },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 4 },
  pill: { backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 },
  pillText: { fontSize: 12, fontWeight: '600' },

  features: { paddingHorizontal: 24, paddingBottom: 8, gap: 10 },
  featureCard: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: Radius.md, borderWidth: 1, padding: 14 },
  featureIconBox: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  featureTitle: { fontSize: 14, fontWeight: '700', marginBottom: 2 },
  featureDesc: { fontSize: 12, lineHeight: 17 },

  actions: { padding: 24, gap: 12 },
  btnPrimary: { borderRadius: Radius.md, paddingVertical: 17, alignItems: 'center', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.5, shadowRadius: 16, elevation: 8 },
  btnPrimaryText: { fontSize: 17, fontWeight: '700', letterSpacing: 0.3 },
  btnSecondary: { borderRadius: Radius.md, paddingVertical: 17, alignItems: 'center', borderWidth: 1, backgroundColor: 'rgba(255,255,255,0.04)' },
  btnSecondaryText: { fontSize: 17, fontWeight: '600' },
});
