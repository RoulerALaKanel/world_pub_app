import { useState, useEffect, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, TextInput, Alert, Modal, ScrollView,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/theme/ThemeContext';
import { supabase } from '../../src/lib/supabase';
import { logger } from '../../src/lib/logger';
import { Radius } from '../../src/lib/theme';
import { BackHeader } from '../../src/components/BackHeader';
import {
  Campaign, CampaignObjective, CampaignStatus, CAMPAIGN_OBJECTIVES, CATEGORY_LABELS, InfluencerCategory, NICHES_INFLUENCER,
} from '../../src/lib/database.types';

import { tr, locale } from '../../src/i18n/tr';
const STATUS_LABELS: Record<CampaignStatus, string> = {
  draft: tr('Brouillon'), active: tr('Active'), paused: tr('En pause'), completed: tr('Terminée'),
};

interface Form {
  id?: string;
  title: string;
  description: string;
  objective: CampaignObjective;
  budget: string;          // euros, as typed
  niche_target: string;
  category_target: InfluencerCategory | 'any';
  status: CampaignStatus;
  deadline: string;        // YYYY-MM-DD
}

const EMPTY: Form = {
  title: '', description: '', objective: 'awareness', budget: '', niche_target: '',
  category_target: 'any', status: 'active', deadline: '',
};

const euros = (cents: number) => (cents / 100).toLocaleString(locale(), { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

// Defined at module level: a component declared inside the screen is a new type on every render,
// so React remounts its inputs on each keystroke and the keyboard closes.
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text style={[styles.label, { color: theme.textSecondary }]}>{label}</Text>
      {children}
    </View>
  );
}

export default function CampaignsScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.from('campaigns').select('*').eq('merchant_id', user.id)
      .order('created_at', { ascending: false });
    if (error) logger.captureError('campaigns_load', error);
    setCampaigns((data ?? []) as Campaign[]);
    setLoading(false);
  }, [user]);
  useEffect(() => { load(); }, [load]);

  const edit = (c: Campaign) => setForm({
    id: c.id, title: c.title, description: c.description, objective: c.objective,
    budget: String(Math.round(c.budget / 100)), niche_target: c.niche_target ?? '',
    category_target: (c.category_target || 'any') as Form['category_target'], status: c.status,
    deadline: c.deadline ? c.deadline.slice(0, 10) : '',
  });

  const save = async () => {
    if (!user || !form) return;
    const budget = Math.round(parseFloat(form.budget.replace(',', '.')) * 100);
    if (!form.title.trim()) { Alert.alert(tr('Titre requis'), tr('Donnez un nom à votre campagne.')); return; }
    if (!Number.isFinite(budget) || budget < 100) { Alert.alert(tr('Budget invalide'), tr('Indiquez un budget d’au moins 1 €.')); return; }
    if (form.deadline && !/^\d{4}-\d{2}-\d{2}$/.test(form.deadline)) {
      Alert.alert(tr('Date invalide'), tr('Utilisez le format AAAA-MM-JJ, par exemple 2026-12-31.')); return;
    }
    const row = {
      merchant_id: user.id,
      title: form.title.trim(),
      description: form.description.trim(),
      objective: form.objective,
      budget,
      niche_target: form.niche_target,
      category_target: form.category_target,
      status: form.status,
      deadline: form.deadline ? new Date(`${form.deadline}T23:59:59`).toISOString() : null,
    };
    setSaving(true);
    const { error } = form.id
      ? await supabase.from('campaigns').update(row).eq('id', form.id)
      : await supabase.from('campaigns').insert(row);
    setSaving(false);
    if (error) {
      logger.captureError('campaigns_save', error);
      Alert.alert(tr('Erreur'), tr('Impossible d’enregistrer la campagne. Réessayez.'));
      return;
    }
    setForm(null);
    load();
  };

  const Pill = ({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) => (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.pill, { borderColor: theme.border, backgroundColor: theme.surface }, active && { borderColor: theme.accent, backgroundColor: theme.accent + '22' }]}
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.pillText, { color: active ? theme.accent : theme.textSecondary }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader
        title={tr('Mes campagnes')}
        rightElement={
          <TouchableOpacity onPress={() => setForm(EMPTY)} style={[styles.addBtn, { backgroundColor: theme.accent }]}>
            <Text style={[styles.addBtnText, { color: theme.buttonText }]}>{tr('+ Nouvelle')}</Text>
          </TouchableOpacity>
        }
      />

      {loading ? <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} /> : (
        <FlatList
          data={campaigns}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 100 }}
          renderItem={({ item: c }) => {
            const obj = CAMPAIGN_OBJECTIVES[c.objective];
            return (
              <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.cardHead}>
                  <Text style={[styles.cardTitle, { color: theme.textPrimary }]} numberOfLines={1}>{c.title}</Text>
                  <Text style={[styles.status, { color: theme.textSecondary }]}>{STATUS_LABELS[c.status]}</Text>
                </View>
                <Text style={[styles.meta, { color: theme.textSecondary }]}>
                  {obj?.label ?? c.objective} {tr(' · Budget ')}{euros(c.budget)}
                  {c.deadline ? tr(' · avant le {0}', { 0: new Date(c.deadline).toLocaleDateString(locale()) }) : ''}
                </Text>
                <View style={styles.actions}>
                  <TouchableOpacity onPress={() => edit(c)} style={[styles.actionBtn, { borderColor: theme.border }]}>
                    <Text style={[styles.actionText, { color: theme.textPrimary }]}>{tr('Modifier')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => router.push('/matching')} style={[styles.actionBtn, { borderColor: theme.border }]}>
                    <Text style={[styles.actionText, { color: theme.textPrimary }]}>{tr('Trouver des influenceurs')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => router.push('/predictions')} style={[styles.actionBtn, { borderColor: theme.border }]}>
                    <Text style={[styles.actionText, { color: theme.textPrimary }]}>{tr('Prédiction')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => router.push('/roi')} style={[styles.actionBtn, { borderColor: theme.border }]}>
                    <Text style={[styles.actionText, { color: theme.textPrimary }]}>{tr('Résultats')}</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>{tr('Aucune campagne')}</Text>
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                {tr('Créez une campagne pour trouver des influenceurs adaptés, estimer ses résultats et suivre son ROI.')}</Text>
              <TouchableOpacity onPress={() => setForm(EMPTY)} style={[styles.actionBtn, { backgroundColor: theme.accent, borderColor: theme.accent }]}>
                <Text style={[styles.actionText, { color: theme.buttonText }]}>{tr('Créer une campagne')}</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      <Modal visible={!!form} animationType="slide" onRequestClose={() => setForm(null)}>
        {form && (
          <View style={[styles.container, { backgroundColor: theme.background }]}>
            <View style={[styles.modalHead, { borderBottomColor: theme.border, paddingTop: 16 + insets.top }]}>
              <TouchableOpacity onPress={() => setForm(null)}><Text style={{ color: theme.textSecondary }}>{tr('Annuler')}</Text></TouchableOpacity>
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>{form.id ? tr('Modifier la campagne') : tr('Nouvelle campagne')}</Text>
              <TouchableOpacity onPress={save} disabled={saving}>
                <Text style={{ color: theme.accent, fontWeight: '700', opacity: saving ? 0.5 : 1 }}>{saving ? '…' : tr('Enregistrer')}</Text>
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 60 }}>
              <Field label={tr('Titre *')}>
                <TextInput value={form.title} onChangeText={(v) => setForm({ ...form, title: v })} placeholder={tr('Lancement collection été')}
                  placeholderTextColor={theme.textMuted} style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]} />
              </Field>
              <Field label={tr('Description')}>
                <TextInput value={form.description} onChangeText={(v) => setForm({ ...form, description: v })} multiline
                  placeholder={tr('Ce que vous attendez des créateurs')} placeholderTextColor={theme.textMuted}
                  style={[styles.input, { minHeight: 80, textAlignVertical: 'top', color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]} />
              </Field>
              <Field label={tr('Objectif')}>
                <View style={styles.pills}>
                  {(Object.keys(CAMPAIGN_OBJECTIVES) as CampaignObjective[]).map((k) => (
                    <Pill key={k} label={CAMPAIGN_OBJECTIVES[k].label} active={form.objective === k} onPress={() => setForm({ ...form, objective: k })} />
                  ))}
                </View>
              </Field>
              <Field label={tr('Budget (€) *')}>
                <TextInput value={form.budget} onChangeText={(v) => setForm({ ...form, budget: v })} keyboardType="decimal-pad" placeholder="1500"
                  placeholderTextColor={theme.textMuted} style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]} />
              </Field>
              <Field label={tr('Niche visée')}>
                <View style={styles.pills}>
                  {NICHES_INFLUENCER.map((n) => (
                    <Pill key={n} label={tr(n)} active={form.niche_target === n} onPress={() => setForm({ ...form, niche_target: form.niche_target === n ? '' : n })} />
                  ))}
                </View>
              </Field>
              <Field label={tr('Taille d’audience visée')}>
                <View style={styles.pills}>
                  <Pill label={tr('Toutes')} active={form.category_target === 'any'} onPress={() => setForm({ ...form, category_target: 'any' })} />
                  {(Object.keys(CATEGORY_LABELS) as InfluencerCategory[]).map((k) => (
                    <Pill key={k} label={`${CATEGORY_LABELS[k].label} (${CATEGORY_LABELS[k].range})`} active={form.category_target === k}
                      onPress={() => setForm({ ...form, category_target: k })} />
                  ))}
                </View>
              </Field>
              <Field label={tr('Statut')}>
                <View style={styles.pills}>
                  {(Object.keys(STATUS_LABELS) as CampaignStatus[]).map((k) => (
                    <Pill key={k} label={STATUS_LABELS[k]} active={form.status === k} onPress={() => setForm({ ...form, status: k })} />
                  ))}
                </View>
              </Field>
              <Field label={tr('Date limite (AAAA-MM-JJ)')}>
                <TextInput value={form.deadline} onChangeText={(v) => setForm({ ...form, deadline: v })} placeholder="2026-12-31"
                  placeholderTextColor={theme.textMuted} style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surface }]} />
              </Field>
            </ScrollView>
          </View>
        )}
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  addBtn: { borderRadius: Radius.full, paddingHorizontal: 12, paddingVertical: 6 },
  addBtnText: { fontSize: 13, fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: Radius.md, padding: 14, gap: 6 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '700', flex: 1 },
  status: { fontSize: 12, fontWeight: '600' },
  meta: { fontSize: 13 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  actionBtn: { borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: 12, paddingVertical: 8, alignItems: 'center' },
  actionText: { fontSize: 13, fontWeight: '600' },
  empty: { alignItems: 'center', padding: 40, gap: 10 },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  emptyText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderBottomWidth: 1 },
  modalTitle: { fontSize: 16, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { borderWidth: 1, borderRadius: Radius.sm, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { borderWidth: 1, borderRadius: Radius.full, paddingHorizontal: 12, paddingVertical: 6 },
  pillText: { fontSize: 13, fontWeight: '600' },
});
