import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { Campaign, CampaignPrediction, CAMPAIGN_OBJECTIVES } from '../../src/lib/database.types';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';

import { tr, locale } from '../../src/i18n/tr';
function fmt(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

export default function PredictionsScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [predictions, setPredictions] = useState<CampaignPrediction[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [prediction, setPrediction] = useState<CampaignPrediction | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  const confColor = (s: number) => s >= 75 ? theme.success : s >= 50 ? theme.warning : theme.danger;
  const confBg = (s: number) => s >= 75 ? theme.success + '22' : s >= 50 ? theme.warning + '22' : theme.danger + '22';

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from('campaigns').select('*').eq('merchant_id', user.id).order('created_at', { ascending: false }),
      supabase.from('campaign_predictions').select('*').eq('merchant_id', user.id).order('created_at', { ascending: false }),
    ]).then(([c, p]) => { setCampaigns(c.data || []); setPredictions(p.data || []); setLoading(false); });
  }, [user]);

  const generate = async () => {
    if (!selectedId) return Alert.alert(tr('Sélectionnez une campagne'));
    const campaign = campaigns.find(c => c.id === selectedId);
    if (!campaign) return;
    setGenerating(true);

    let q = supabase.from('profiles').select('total_followers,avg_engagement_rate').eq('role', 'influencer').gt('total_followers', 0);
    if (campaign.niche_target) q = q.ilike('niche', `%${campaign.niche_target.split(' ')[0]}%`);
    const { data: infs } = await q.limit(20);
    const list = infs || [];
    const avgFollowers = list.length ? list.reduce((s: number, i: any) => s + (i.total_followers || 0), 0) / list.length : 10000;
    const avgEngagement = list.length ? list.reduce((s: number, i: any) => s + (i.avg_engagement_rate || 0), 0) / list.length : 3;

    await new Promise(r => setTimeout(r, 800));
    const budget = campaign.budget / 100;
    const reach = Math.round(avgFollowers * (list.length || 3) * 0.65);
    const impressions = Math.round(reach * 1.8);
    const convRates: Record<string, number> = { awareness: 0.005, engagement: 0.02, sales: 0.04, followers: 0.015, ugc: 0.01 };
    const conversions = Math.round(impressions * (avgEngagement / 100) * (convRates[campaign.objective] || 0.01) * 100);
    const roi = budget > 0 ? parseFloat((((conversions * (campaign.objective === 'sales' ? 30 : 5) - budget) / budget) * 100).toFixed(1)) : 0;
    let confidence = 70;
    if (!list.length) confidence -= 25;
    if (!campaign.niche_target) confidence -= 10;
    if (!campaign.budget) confidence -= 15;
    confidence = Math.max(20, Math.min(95, confidence));

    const { data: saved } = await supabase.from('campaign_predictions').insert({
      campaign_id: campaign.id, merchant_id: user!.id,
      estimated_reach: reach, estimated_impressions: impressions,
      estimated_engagement_rate: parseFloat(avgEngagement.toFixed(2)),
      estimated_conversions: conversions, estimated_roi_percent: roi,
      confidence_score: confidence, assumptions: { influencer_count: list.length || 3, avg_followers: avgFollowers },
    }).select().single();

    if (saved) { setPrediction(saved); setPredictions(prev => [saved, ...prev]); }
    setGenerating(false);
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Prédictions')} />
      <ScrollView showsVerticalScrollIndicator={false}>

        {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} /> : (
          <>
            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>{tr('Sélectionner une campagne')}</Text>
              <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 160 }}>
                {campaigns.map(c => {
                  const obj = CAMPAIGN_OBJECTIVES[c.objective];
                  return (
                    <TouchableOpacity key={c.id} style={[styles.campaignRow, { backgroundColor: theme.surfaceSecondary }, selectedId === c.id && [styles.campaignRowActive, { backgroundColor: theme.accent + '22', borderColor: theme.accent + '44' }]]} onPress={() => { setSelectedId(c.id); setPrediction(null); }}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.campaignName, { color: theme.textPrimary }]}>{c.title}</Text>
                        <Text style={[styles.campaignObj, { color: obj.color }]}>{obj.label}</Text>
                      </View>
                      {selectedId === c.id && <Text style={{ color: theme.accent, fontSize: 18 }}>✓</Text>}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <TouchableOpacity style={[styles.generateBtn, { backgroundColor: theme.accent }, (!selectedId || generating) && { opacity: 0.5 }]} onPress={generate} disabled={!selectedId || generating}>
                <Text style={[styles.generateBtnText, { color: theme.buttonText }]}>{generating ? tr('⚡ Génération...') : tr('⚡ Générer la prédiction')}</Text>
              </TouchableOpacity>
            </View>

            {prediction && (
              <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.resultHeader}>
                  <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>{tr('Résultats estimés')}</Text>
                  <View style={[styles.confBadge, { backgroundColor: confBg(prediction.confidence_score) }]}>
                    <Text style={[styles.confText, { color: confColor(prediction.confidence_score) }]}>{tr('Confiance ')}{prediction.confidence_score}%</Text>
                  </View>
                </View>
                <View style={styles.metricsGrid}>
                  {[
                    { label: tr('Portée'), value: fmt(prediction.estimated_reach), emoji: '👁' },
                    { label: tr('Impressions'), value: fmt(prediction.estimated_impressions), emoji: '📊' },
                    { label: tr('Engagement'), value: `${prediction.estimated_engagement_rate.toFixed(1)}%`, emoji: '❤️' },
                    { label: tr('Conversions'), value: fmt(prediction.estimated_conversions), emoji: '🛒' },
                    { label: tr('ROI estimé'), value: `${prediction.estimated_roi_percent > 0 ? '+' : ''}${prediction.estimated_roi_percent.toFixed(0)}%`, emoji: '📈' },
                    { label: tr('Influenceurs'), value: String((prediction.assumptions as any).influencer_count || 0), emoji: '👥' },
                  ].map(m => (
                    <View key={m.label} style={[styles.metricBox, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
                      <Text style={styles.metricEmoji}>{m.emoji}</Text>
                      <Text style={[styles.metricValue, { color: theme.textPrimary }]}>{m.value}</Text>
                      <Text style={[styles.metricLabel, { color: theme.textMuted }]}>{m.label}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {predictions.length > 0 && (
              <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>{tr('Prédictions récentes')}</Text>
                {predictions.slice(0, 5).map(p => {
                  const camp = campaigns.find(c => c.id === p.campaign_id);
                  return (
                    <View key={p.id} style={[styles.predRow, { borderTopColor: theme.border }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.predName, { color: theme.textPrimary }]}>{camp?.title || tr('Campagne')}</Text>
                        <Text style={[styles.predDate, { color: theme.textMuted }]}>{new Date(p.created_at).toLocaleDateString(locale())}</Text>
                      </View>
                      <Text style={[styles.predRoi, { color: p.estimated_roi_percent >= 0 ? theme.success : theme.danger }]}>
                        ROI {p.estimated_roi_percent > 0 ? '+' : ''}{p.estimated_roi_percent.toFixed(0)}%
                      </Text>
                      <View style={[styles.confBadge, { backgroundColor: confBg(p.confidence_score) }]}>
                        <Text style={[styles.confText, { color: confColor(p.confidence_score) }]}>{p.confidence_score}%</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
        <View style={{ height: 24 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  card: { marginHorizontal: 16, marginBottom: 14, borderRadius: Radius.md, padding: 18, borderWidth: 1 },
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  campaignRow: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, marginBottom: 6, minHeight: 48 },
  campaignRowActive: { borderWidth: 1 },
  campaignName: { fontSize: 14, fontWeight: '600' },
  campaignObj: { fontSize: 12, marginTop: 2 },
  generateBtn: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', marginTop: 12, minHeight: 48 },
  generateBtnText: { fontWeight: '700', fontSize: 15 },
  resultHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  confBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10 },
  confText: { fontSize: 12, fontWeight: '700' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricBox: { width: '30%', borderRadius: 14, padding: 12, alignItems: 'center', gap: 4, borderWidth: 1 },
  metricEmoji: { fontSize: 20 },
  metricValue: { fontSize: 18, fontWeight: '800' },
  metricLabel: { fontSize: 10, textAlign: 'center' },
  predRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10, borderTopWidth: 1 },
  predName: { fontSize: 14, fontWeight: '600' },
  predDate: { fontSize: 11 },
  predRoi: { fontSize: 14, fontWeight: '700' },
});
