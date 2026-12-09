import { useState, useEffect } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, TextInput, Modal, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { logger } from '../../src/lib/logger';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';
import { Tag } from 'lucide-react-native';

import { tr } from '../../src/i18n/tr';
import { shortEuros } from '../../src/lib/money';
interface Annonce {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: string;
  price: number;
  price_type: string;
  status: string;
  created_at: string;
}

const CATEGORIES: { key: string; label: string; icon: string }[] = [
  { key: 'collaboration', label: tr('Collaboration'), icon: '🤝' },
  { key: 'sponsoring',    label: tr('Sponsoring'),    icon: '💰' },
  { key: 'contenu',       label: tr('Contenu'),       icon: '🎬' },
  { key: 'evenement',     label: tr('Événement'),     icon: '📍' },
  { key: 'autre',         label: tr('Autre'),         icon: '✨' },
];

const PRICE_TYPES: { key: string; label: string }[] = [
  { key: 'fixe',         label: tr('Prix fixe') },
  { key: 'a_partir_de',  label: tr('À partir de') },
  { key: 'sur_devis',    label: tr('Sur devis') },
];

const EMPTY_FORM = { title: '', description: '', category: 'collaboration', price: 0, price_type: 'fixe' };

export default function AnnoncesScreen() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const [annonces, setAnnonces] = useState<Annonce[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<typeof EMPTY_FORM & { id?: string }>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('annonces')
      .select('*')
      .eq('user_id', user.id)
      .neq('status', 'deleted')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) logger.captureError('annonces_load', error);
        setAnnonces((data as Annonce[]) || []);
        setLoading(false);
      });
  }, [user]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setModal(true);
  };

  const openEdit = (a: Annonce) => {
    setForm({ id: a.id, title: a.title, description: a.description, category: a.category, price: a.price / 100, price_type: a.price_type });
    setModal(true);
  };

  const save = async () => {
    if (!form.title.trim()) {
      Alert.alert(tr('Titre requis'), tr('Donne un titre à ton annonce.'));
      return;
    }
    setSaving(true);
    try {
      const payload = {
        user_id: user!.id,
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        price: form.price_type === 'sur_devis' ? 0 : Math.round((form.price || 0) * 100),
        price_type: form.price_type,
        status: 'active',
      };
      if (form.id) {
        const { data, error } = await supabase.from('annonces').update(payload).eq('id', form.id).select().maybeSingle();
        if (error) throw error;
        if (data) setAnnonces(prev => prev.map(a => a.id === data.id ? data as Annonce : a));
      } else {
        const { data, error } = await supabase.from('annonces').insert(payload).select().maybeSingle();
        if (error) throw error;
        if (data) setAnnonces(prev => [data as Annonce, ...prev]);
      }
      setModal(false);
    } catch (err) {
      logger.captureError('annonces_save', err);
      Alert.alert(tr('Erreur'), tr('Impossible de sauvegarder l\'annonce.'));
    } finally {
      setSaving(false);
    }
  };

  const remove = (a: Annonce) => {
    Alert.alert(tr('Supprimer'), tr('Supprimer cette annonce ?'), [
      { text: tr('Annuler'), style: 'cancel' },
      {
        text: tr('Supprimer'), style: 'destructive', onPress: async () => {
          const { error } = await supabase.from('annonces').update({ status: 'deleted' }).eq('id', a.id);
          if (error) logger.captureError('annonces_delete', error);
          else setAnnonces(prev => prev.filter(x => x.id !== a.id));
        },
      },
    ]);
  };

  const catConfig = (key: string) => CATEGORIES.find(c => c.key === key) || CATEGORIES[4];
  const priceLabel = (a: Annonce) => {
    if (a.price_type === 'sur_devis') return tr('Sur devis');
    const prefix = a.price_type === 'a_partir_de' ? tr('À partir de ') : '';
    return `${prefix}${shortEuros(a.price)}`;
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader
        title={tr('Annonces')}
        rightElement={
          <TouchableOpacity style={[styles.addBtn, { backgroundColor: theme.accent }]} onPress={openCreate} activeOpacity={0.8}>
            <Text style={[styles.addBtnText, { color: theme.buttonText }]}>{tr('+ Créer')}</Text>
          </TouchableOpacity>
        }
      />

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={theme.accent} />
      ) : (
        <FlatList
          data={annonces}
          keyExtractor={a => a.id}
          contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 100 }}
          renderItem={({ item: a }) => {
            const cat = catConfig(a.category);
            return (
              <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.cardTop}>
                  <View style={[styles.catDot, { backgroundColor: theme.accent + '22' }]}>
                    <Text style={{ fontSize: 20 }}>{cat.icon}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>{a.title}</Text>
                    <Text style={[styles.cardCat, { color: theme.textSecondary }]}>{cat.label}</Text>
                  </View>
                  <Text style={[styles.cardPrice, { color: theme.accent }]}>{priceLabel(a)}</Text>
                </View>
                {a.description ? (
                  <Text style={[styles.cardDesc, { color: theme.textSecondary }]} numberOfLines={2}>{a.description}</Text>
                ) : null}
                <View style={styles.cardActions}>
                  <TouchableOpacity style={[styles.actionBtn, { borderColor: theme.border }]} onPress={() => openEdit(a)}>
                    <Text style={[styles.actionBtnText, { color: theme.textSecondary }]}>{tr('Modifier')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.actionBtn, { borderColor: theme.danger + '44' }]} onPress={() => remove(a)}>
                    <Text style={[styles.actionBtnText, { color: theme.danger }]}>{tr('Supprimer')}</Text>
                  </TouchableOpacity>
                  <View style={[styles.statusPill, { backgroundColor: theme.success + '22' }]}>
                    <Text style={[styles.statusPillText, { color: theme.success }]}>{tr('Actif')}</Text>
                  </View>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.empty}>
              <View style={[styles.emptyIcon, { backgroundColor: theme.accent + '20' }]}>
                <Tag size={32} color={theme.accent} strokeWidth={1.5} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>{tr('Aucune annonce')}</Text>
              <Text style={[styles.emptySub, { color: theme.textSecondary }]}>{tr('Crée ta première annonce pour apparaître sur la marketplace')}</Text>
              <TouchableOpacity style={[styles.emptyBtn, { backgroundColor: theme.accent }]} onPress={openCreate} activeOpacity={0.85}>
                <Text style={[styles.emptyBtnText, { color: theme.buttonText }]}>{tr('Créer une annonce')}</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}

      <Modal visible={modal} animationType="slide" presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: theme.surfaceSecondary }}>
          <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
            <TouchableOpacity onPress={() => setModal(false)}>
              <Text style={[styles.cancelText, { color: theme.textSecondary }]}>{tr('Annuler')}</Text>
            </TouchableOpacity>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>{form.id ? tr('Modifier') : tr('Nouvelle annonce')}</Text>
            <TouchableOpacity onPress={save} disabled={saving}>
              <Text style={[styles.saveText, { color: theme.accent }, saving && { opacity: 0.5 }]}>{saving ? '...' : tr('Enregistrer')}</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ padding: 20, gap: 16 }}>
            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Catégorie')}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {CATEGORIES.map(cat => (
                  <TouchableOpacity
                    key={cat.key}
                    style={[styles.pill, { borderColor: theme.border, backgroundColor: theme.surface }, form.category === cat.key && { borderColor: theme.accent, backgroundColor: theme.accent + '22' }]}
                    onPress={() => setForm(p => ({ ...p, category: cat.key }))}
                  >
                    <Text style={{ fontSize: 18 }}>{cat.icon}</Text>
                    <Text style={[styles.pillText, { color: theme.textSecondary }, form.category === cat.key && { color: theme.accent, fontWeight: '700' }]}>{cat.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Titre *')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
                value={form.title}
                onChangeText={v => setForm(p => ({ ...p, title: v }))}
                placeholder={tr('Ex: Recherche influenceur beauté')}
                placeholderTextColor={theme.textMuted}
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Description')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary, height: 80, textAlignVertical: 'top' }]}
                value={form.description}
                onChangeText={v => setForm(p => ({ ...p, description: v }))}
                placeholder={tr('Décris ta demande ou ton offre...')}
                placeholderTextColor={theme.textMuted}
                multiline
              />
            </View>

            <View style={styles.field}>
              <Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Type de prix')}</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {PRICE_TYPES.map(pt => (
                  <TouchableOpacity
                    key={pt.key}
                    style={[styles.pill, { borderColor: theme.border, backgroundColor: theme.surface, flex: 1, justifyContent: 'center' }, form.price_type === pt.key && { borderColor: theme.accent, backgroundColor: theme.accent + '22' }]}
                    onPress={() => setForm(p => ({ ...p, price_type: pt.key }))}
                  >
                    <Text style={[styles.pillText, { color: theme.textSecondary, textAlign: 'center' }, form.price_type === pt.key && { color: theme.accent, fontWeight: '700' }]}>{pt.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {form.price_type !== 'sur_devis' && (
              <View style={styles.field}>
                <Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Montant (€)')}</Text>
                <TextInput
                  style={[styles.input, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
                  value={form.price ? String(form.price) : ''}
                  onChangeText={v => setForm(p => ({ ...p, price: parseFloat(v) || 0 }))}
                  placeholder="150"
                  placeholderTextColor={theme.textMuted}
                  keyboardType="decimal-pad"
                />
              </View>
            )}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  addBtn: { borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7, justifyContent: 'center' },
  addBtnText: { fontWeight: '700', fontSize: 13 },

  card: { borderRadius: Radius.md, padding: 16, borderWidth: 1 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  catDot: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  cardCat: { fontSize: 12, marginTop: 1 },
  cardPrice: { fontSize: 15, fontWeight: '800' },
  cardDesc: { fontSize: 13, lineHeight: 18, marginBottom: 10 },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  actionBtn: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, minHeight: 36, justifyContent: 'center' },
  actionBtnText: { fontSize: 12, fontWeight: '600' },
  statusPill: { marginLeft: 'auto' as any, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  statusPillText: { fontSize: 11, fontWeight: '700' },

  empty: { alignItems: 'center', paddingTop: 60, gap: 12, paddingHorizontal: 32 },
  emptyIcon: { width: 72, height: 72, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptySub: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  emptyBtn: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 28, marginTop: 4 },
  emptyBtnText: { fontWeight: '700', fontSize: 14 },

  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1 },
  cancelText: { fontSize: 16 },
  modalTitle: { fontSize: 17, fontWeight: '700' },
  saveText: { fontSize: 16, fontWeight: '700' },

  field: { gap: 8 },
  label: { fontSize: 14, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  pill: { alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 14, borderWidth: 1.5, gap: 3, minHeight: 48, justifyContent: 'center' },
  pillText: { fontSize: 11, fontWeight: '500' },
});
