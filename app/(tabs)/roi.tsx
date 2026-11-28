import { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput, Alert, ActivityIndicator } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { Campaign, CampaignROI, CAMPAIGN_OBJECTIVES } from '../../src/lib/database.types';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';

import { tr, locale } from '../../src/i18n/tr';
const EMPTY = { actual_reach: '', actual_impressions: '', actual_engagement_rate: '', actual_conversions: '', actual_revenue: '', actual_spend: '', notes: '' };

export default function ROIScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [rois, setRois] = useState<CampaignROI[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from('campaigns').select('*').eq('merchant_id', user.id),
      supabase.from('campaign_roi').select('*').eq('merchant_id', user.id).order('created_at', { ascending: false }),
    ]).then(([c, r]) => { setCampaigns(c.data || []); setRois(r.data || []); setLoading(false); });
  }, [user]);

  const save = async () => {
    if (!selectedId) return;
    setSaving(true);
    const existing = rois.find(r => r.campaign_id === selectedId);
    const payload = {
      campaign_id: selectedId, merchant_id: user!.id,
      actual_reach: parseInt(form.actual_reach) || 0,
      actual_impressions: parseInt(form.actual_impressions) || 0,
      actual_engagement_rate: parseFloat(form.actual_engagement_rate) || 0,
      actual_conversions: parseInt(form.actual_conversions) || 0,
      actual_revenue: Math.round(parseFloat(form.actual_revenue) * 100) || 0,
      actual_spend: Math.round(parseFloat(form.actual_spend) * 100) || 0,
      notes: form.notes, performance_vs_prediction: {},
    };
    if (existing) {
      const { data } = await supabase.from('campaign_roi').update(payload).eq('id', existing.id).select().single();
      if (data) setRois(prev => prev.map(r => r.id === data.id ? data : r));
    } else {
      const { data } = await supabase.from('campaign_roi').insert(payload).select().single();
      if (data) setRois(prev => [data, ...prev]);
    }
    setSaving(false);
    setShowForm(false);
    setForm(EMPTY);
  };

  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const totalSpend = rois.reduce((s, r) => s + num(r.actual_spend), 0);
  const totalRevenue = rois.reduce((s, r) => s + num(r.actual_revenue), 0);
  const avgROI = rois.length ? rois.reduce((s, r) => s + num(r.roi_percent), 0) / rois.length : 0;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Analyse ROI')} />
      <ScrollView showsVerticalScrollIndicator={false}>

        {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} /> : (
          <>
            {rois.length > 0 && (
              <View style={styles.statsRow}>
                {[
                  { label: tr('Dépenses'), value: `${(totalSpend / 100).toFixed(0)}€`, color: theme.textPrimary, bg: theme.surface },
                  { label: tr('Revenus'), value: `${(totalRevenue / 100).toFixed(0)}€`, color: theme.success, bg: theme.success + '18' },
                  { label: tr('ROI moyen'), value: `${avgROI.toFixed(0)}%`, color: theme.accent, bg: theme.accent + '18' },
                ].map(s => (
                  <View key={s.label} style={[styles.statBox, { backgroundColor: s.bg, borderColor: theme.border }]}>
                    <Text style={[styles.statVal, { color: s.color }]}>{s.value}</Text>
                    <Text style={[styles.statLbl, { color: theme.textSecondary }]}>{s.label}</Text>
                  </View>
                ))}
              </View>
            )}

            <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>{tr('Saisir les résultats')}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                {campaigns.map(c => (
                  <TouchableOpacity key={c.id} style={[styles.campPill, { borderColor: theme.border, backgroundColor: theme.surfaceSecondary }, selectedId === c.id && { backgroundColor: theme.accent + '22', borderColor: theme.accent }]} onPress={() => setSelectedId(c.id)}>
                    <Text style={[styles.campPillText, { color: theme.textSecondary }, selectedId === c.id && { color: theme.accent, fontWeight: '700' }]}>{c.title}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              {!!selectedId && !showForm && (
                <TouchableOpacity style={[styles.openFormBtn, { backgroundColor: theme.accent + '22', borderColor: theme.accent + '44' }]} onPress={() => setShowForm(true)}>
                  <Text style={[styles.openFormBtnText, { color: theme.accent }]}>{tr('+ Saisir les résultats')}</Text>
                </TouchableOpacity>
              )}
              {showForm && (
                <View style={{ gap: 12 }}>
                  {[
                    { key: 'actual_reach', label: tr('Portée réelle'), placeholder: '15000' },
                    { key: 'actual_impressions', label: tr('Impressions'), placeholder: '30000' },
                    { key: 'actual_engagement_rate', label: tr('Taux engagement (%)'), placeholder: '4.2' },
                    { key: 'actual_conversions', label: tr('Conversions'), placeholder: '120' },
                    { key: 'actual_revenue', label: tr('Revenus (€)'), placeholder: '800' },
                    { key: 'actual_spend', label: tr('Dépenses (€)'), placeholder: '300' },
                  ].map(f => (
                    <View key={f.key} style={styles.field}>
                      <Text style={[styles.label, { color: theme.textSecondary }]}>{f.label}</Text>
                      <TextInput style={[styles.input, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border, color: theme.textPrimary }]} value={(form as any)[f.key]} onChangeText={v => setForm(p => ({ ...p, [f.key]: v }))} placeholder={f.placeholder} placeholderTextColor={theme.textMuted} keyboardType="decimal-pad" />
                    </View>
                  ))}
                  <View style={styles.field}>
                    <Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Notes')}</Text>
                    <TextInput style={[styles.input, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border, color: theme.textPrimary, height: 60, textAlignVertical: 'top' }]} value={form.notes} onChangeText={v => setForm(p => ({ ...p, notes: v }))} placeholder={tr('Observations...')} placeholderTextColor={theme.textMuted} multiline />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TouchableOpacity style={[styles.cancelBtn, { borderColor: theme.border, backgroundColor: theme.surfaceSecondary }]} onPress={() => setShowForm(false)}><Text style={[styles.cancelText, { color: theme.textSecondary }]}>{tr('Annuler')}</Text></TouchableOpacity>
                    <TouchableOpacity style={[styles.saveBtn, { backgroundColor: theme.success }, saving && { opacity: 0.5 }]} onPress={save} disabled={saving}><Text style={[styles.saveBtnText, { color: theme.buttonText }]}>{saving ? '...' : tr('Enregistrer')}</Text></TouchableOpacity>
                  </View>
                </View>
              )}
            </View>

            {rois.map(roi => {
              const camp = campaigns.find(c => c.id === roi.campaign_id);
              const roiNum = num(roi.roi_percent);
              return (
                <View key={roi.id} style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <View style={styles.roiHeader}>
                    <Text style={[styles.roiCamp, { color: theme.textPrimary }]}>{camp?.title || tr('Campagne')}</Text>
                    <Text style={[styles.roiPct, { color: roiNum >= 0 ? theme.success : theme.danger }]}>
                      {roiNum > 0 ? '+' : ''}{roiNum.toFixed(1)}{tr('% ROI')}</Text>
                  </View>
                  <View style={styles.metricsRow}>
                    {[
                      { label: tr('Portée'), value: num(roi.actual_reach).toLocaleString(locale()) },
                      { label: tr('Revenus'), value: `${(num(roi.actual_revenue) / 100).toFixed(0)}€` },
                      { label: tr('Dépenses'), value: `${(num(roi.actual_spend) / 100).toFixed(0)}€` },
                    ].map(m => (
                      <View key={m.label} style={[styles.metricItem, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>
                        <Text style={[styles.metricVal, { color: theme.textPrimary }]}>{m.value}</Text>
                        <Text style={[styles.metricLbl, { color: theme.textMuted }]}>{m.label}</Text>
                      </View>
                    ))}
                  </View>
                  {roi.notes ? <Text style={[styles.notes, { color: theme.textSecondary, backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}>{roi.notes}</Text> : null}
                </View>
              );
            })}
          </>
        )}
        <View style={{ height: 24 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  statsRow: { flexDirection: 'row', marginHorizontal: 16, gap: 10, marginBottom: 10 },
  statBox: { flex: 1, borderRadius: Radius.md, padding: 12, alignItems: 'center', borderWidth: 1 },
  statVal: { fontSize: 18, fontWeight: '800' },
  statLbl: { fontSize: 11, marginTop: 2 },
  card: { marginHorizontal: 16, marginBottom: 14, borderRadius: Radius.md, padding: 18, borderWidth: 1 },
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  campPill: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderWidth: 1, marginRight: 8, minHeight: 48, justifyContent: 'center' },
  campPillText: { fontSize: 13, fontWeight: '500' },
  openFormBtn: { borderRadius: 12, paddingVertical: 12, alignItems: 'center', minHeight: 48, justifyContent: 'center', borderWidth: 1 },
  openFormBtnText: { fontWeight: '700', fontSize: 14 },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14 },
  cancelBtn: { flex: 1, borderRadius: 12, paddingVertical: 12, alignItems: 'center', borderWidth: 1, minHeight: 48, justifyContent: 'center' },
  cancelText: { fontWeight: '600' },
  saveBtn: { flex: 2, borderRadius: 12, paddingVertical: 12, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  saveBtnText: { fontWeight: '700' },
  roiHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  roiCamp: { fontSize: 15, fontWeight: '700', flex: 1 },
  roiPct: { fontSize: 18, fontWeight: '900' },
  metricsRow: { flexDirection: 'row', gap: 12 },
  metricItem: { flex: 1, alignItems: 'center', borderRadius: 12, padding: 10, borderWidth: 1 },
  metricVal: { fontSize: 15, fontWeight: '700' },
  metricLbl: { fontSize: 10, marginTop: 2 },
  notes: { marginTop: 10, fontSize: 13, borderRadius: 10, padding: 10, borderWidth: 1 },
});
