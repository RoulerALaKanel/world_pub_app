import { useState, useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView, Alert } from 'react-native';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { Campaign, Profile, CATEGORY_LABELS, getRarity, RARITY_CONFIG } from '../../src/lib/database.types';
import { SellerAnnonce, adTypesOf, isPurchasable } from '../../src/lib/annonces';
import { adTypeInfo } from '../../src/lib/adTypes';
import { useCart } from '../../src/context/CartContext';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';

import { tr } from '../../src/i18n/tr';
import { shortEuros } from '../../src/lib/money';
interface MatchResult extends Profile { services: SellerAnnonce[]; matchScore: number; reasons: string[]; }

function computeScore(campaign: Campaign, inf: Profile): { score: number; reasons: string[] } {
  let score = 0; const reasons: string[] = [];
  if (campaign.niche_target && inf.niche?.toLowerCase().includes(campaign.niche_target.toLowerCase().split(' ')[0])) { score += 30; reasons.push('Niche correspondante'); }
  if (campaign.category_target !== 'any' && inf.influencer_category === campaign.category_target) { score += 20; reasons.push('Catégorie ciblée'); }
  if (inf.influencer_score) { score += Math.round((inf.influencer_score / 100) * 25); reasons.push(`Score ${inf.influencer_score}`); }
  if (inf.avg_engagement_rate) { score += Math.min(15, Math.round((inf.avg_engagement_rate / 5) * 15)); if (inf.avg_engagement_rate >= 3) reasons.push('Bon engagement'); }
  if (campaign.budget && inf.influencer_category) {
    const catBudget: Record<string, [number, number]> = { nano: [0, 50000], micro: [10000, 200000], macro: [50000, 1000000], mega: [200000, 9999999] };
    const [min, max] = catBudget[inf.influencer_category] || [0, 9999999];
    if (campaign.budget >= min && campaign.budget <= max) { score += 10; reasons.push('Budget adapté'); }
  }
  return { score: Math.min(100, score), reasons };
}

export default function MatchingScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { addToCart, isInCart } = useCart();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [selectedCamp, setSelectedCamp] = useState<Campaign | null>(null);
  const [results, setResults] = useState<MatchResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from('campaigns').select('*').eq('merchant_id', user.id).then(({ data }) => setCampaigns(data || []));
  }, [user]);

  const runMatching = async (camp: Campaign) => {
    setSelectedCamp(camp);
    setLoading(true);
    let q = supabase.from('profiles').select('*').eq('role', 'influencer').eq('onboarding_completed', true);
    if (camp.niche_target) q = q.ilike('niche', `%${camp.niche_target.split(' ')[0]}%`);
    if (camp.category_target !== 'any') q = q.eq('influencer_category', camp.category_target);
    const { data: infs } = await q.limit(20);
    if (!infs?.length) { setResults([]); setLoading(false); return; }
    const ids = infs.map(i => i.id);
    const { data: svcs } = await supabase.from('annonces').select('id,user_id,title,category,price,price_type').in('user_id', ids).eq('status', 'active');
    const svcMap: Record<string, SellerAnnonce[]> = {};
    ((svcs || []) as (SellerAnnonce & { category: string })[]).forEach(s => { (svcMap[s.user_id] ??= []).push(s); });
    const scored: MatchResult[] = infs.map(inf => {
      const { score, reasons } = computeScore(camp, inf as Profile);
      return { ...inf as Profile, services: svcMap[inf.id] || [], matchScore: score, reasons };
    }).sort((a, b) => b.matchScore - a.matchScore);
    setResults(scored);
    setLoading(false);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Matching IA')} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.campPills}>
        {campaigns.map(c => (
          <TouchableOpacity key={c.id} style={[styles.campPill, { borderColor: theme.border, backgroundColor: theme.surface }, selectedCamp?.id === c.id && { backgroundColor: theme.accent, borderColor: theme.accent }]} onPress={() => runMatching(c)}>
            <Text style={[styles.campPillText, { color: theme.textSecondary }, selectedCamp?.id === c.id && styles.campPillTextActive]}>{c.title}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} /> : (
        <FlatList
          data={results}
          keyExtractor={r => r.id}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 100 }}
          renderItem={({ item: inf }) => {
            const rarity = getRarity(inf.influencer_score || 0);
            const rc = RARITY_CONFIG[rarity];
            const cat = inf.influencer_category ? CATEGORY_LABELS[inf.influencer_category] : null;
            const scoreColor = inf.matchScore >= 70 ? theme.success : inf.matchScore >= 40 ? theme.warning : theme.danger;
            const scoreBg = inf.matchScore >= 70 ? theme.success + '22' : inf.matchScore >= 40 ? theme.warning + '22' : theme.danger + '22';
            return (
              <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border, shadowColor: theme.accent }]}>
                <View style={styles.cardTop}>
                  <View style={[styles.avatar, { backgroundColor: rc.color + '22' }]}>
                    <Text style={[styles.avatarInit, { color: rc.color }]}>{(inf.display_name || '?')[0]}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.infName, { color: theme.textPrimary }]}>{inf.display_name}</Text>
                    <Text style={[styles.infNiche, { color: theme.textSecondary }]}>{inf.niche}</Text>
                    {cat && <View style={[styles.badge, { backgroundColor: cat.bg }]}><Text style={[styles.badgeText, { color: cat.color }]}>{cat.label}</Text></View>}
                  </View>
                  <View style={[styles.matchScore, { backgroundColor: scoreBg }]}>
                    <Text style={[styles.matchScoreNum, { color: scoreColor }]}>{inf.matchScore}%</Text>
                    <Text style={[styles.matchScoreLbl, { color: theme.textMuted }]}>{tr('match')}</Text>
                  </View>
                </View>
                <View style={styles.reasons}>
                  {inf.reasons.map((r, i) => <View key={i} style={[styles.reasonPill, { backgroundColor: theme.success + '22' }]}><Text style={[styles.reasonText, { color: theme.success }]}>✓ {r}</Text></View>)}
                </View>
                {inf.services.slice(0, 2).map(svc => {
                  const st = adTypeInfo(adTypesOf((svc as SellerAnnonce & { category: string }).category)[0]);
                  const inCart = isInCart(svc.id);
                  return (
                    <View key={svc.id} style={[styles.svcRow, { borderTopColor: theme.border }]}>
                      <Text>{st.icon}</Text>
                      <Text style={[styles.svcTitle, { color: theme.textSecondary }]} numberOfLines={1}>{svc.title}</Text>
                      <Text style={[styles.svcPrice, { color: theme.textPrimary }]}>
                        {svc.price_type === 'sur_devis' || svc.price <= 0 ? tr('Sur devis') : shortEuros(svc.price)}
                      </Text>
                      {isPurchasable(svc) && (
                        <TouchableOpacity
                          style={[styles.addBtn, { backgroundColor: theme.accent + '22', borderColor: theme.accent + '44' }, inCart && { backgroundColor: theme.success + '22', borderColor: theme.success + '44' }]}
                          onPress={async () => {
                            if (inCart) { router.push('/screens/cart'); return; }
                            if (!(await addToCart(svc.id, inf.id))) Alert.alert(tr('Erreur'), tr('Impossible d’ajouter ce service au panier.'));
                          }}
                        >
                          <Text style={[styles.addBtnText, { color: inCart ? theme.success : theme.accent }]}>{inCart ? '✓' : '+'}</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  );
                })}
              </View>
            );
          }}
          ListEmptyComponent={selectedCamp ? (
            <View style={styles.empty}><Text style={{ fontSize: 40 }}>🔍</Text><Text style={[styles.emptyText, { color: theme.textSecondary }]}>{tr('Aucun influenceur trouvé pour cette campagne')}</Text></View>
          ) : (
            <View style={styles.empty}><Text style={{ fontSize: 40 }}>🎯</Text><Text style={[styles.emptyText, { color: theme.textSecondary }]}>{tr('Sélectionnez une campagne pour lancer le matching')}</Text></View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  campPills: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  campPill: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderWidth: 1, minHeight: 48, justifyContent: 'center' },
  campPillText: { fontSize: 13, fontWeight: '600' },
  campPillTextActive: { color: '#fff' },
  card: { borderRadius: Radius.md, padding: 14, borderWidth: 1, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 2 },
  cardTop: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  avatarInit: { fontSize: 20, fontWeight: '800' },
  infName: { fontSize: 15, fontWeight: '700' },
  infNiche: { fontSize: 12, marginBottom: 4 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, alignSelf: 'flex-start' },
  badgeText: { fontSize: 11, fontWeight: '600' },
  matchScore: { alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 },
  matchScoreNum: { fontSize: 18, fontWeight: '900' },
  matchScoreLbl: { fontSize: 9 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 },
  reasonPill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  reasonText: { fontSize: 11, fontWeight: '600' },
  svcRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: 1 },
  svcTitle: { flex: 1, fontSize: 13 },
  svcPrice: { fontSize: 14, fontWeight: '700' },
  addBtn: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  addBtnText: { fontSize: 16, fontWeight: '700' },
  empty: { alignItems: 'center', paddingTop: 60, gap: 12, paddingHorizontal: 40 },
  emptyText: { fontSize: 15, textAlign: 'center' },
});
