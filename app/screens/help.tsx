import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, KeyboardAvoidingView, Platform, Linking,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { ChevronDown, ChevronUp, Mail, Send, CircleCheck } from 'lucide-react-native';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';
import { Radius, Space, FontSize } from '../../src/lib/theme';

import { tr } from '../../src/i18n/tr';
const SUPPORT_EMAIL = 'support@worldpub.app';

const FAQ: { question: string; answer: string }[] = [
  {
    question: tr('C\'est quoi World Pub ?'),
    answer:
      tr('World Pub est une marketplace qui connecte les influenceurs et les marques. Les influenceurs proposent leurs services, les marques les achètent directement via l\'application.'),
  },
  {
    question: tr('Comment créer une annonce ?'),
    answer:
      tr('Rendez-vous sur votre Profil, scrollez jusqu\'à la section "Mes annonces" et appuyez sur "+ Ajouter". Renseignez le titre, la description, la catégorie et le tarif puis appuyez sur "Publier".'),
  },
  {
    question: tr('Comment fonctionne le paiement ?'),
    answer:
      tr('Rechargez votre portefeuille World Pub par carte, puis achetez les services depuis la marketplace. Le montant est débité de votre portefeuille et conservé en séquestre : le prestataire n\'est payé qu\'une fois que vous avez validé la livraison.'),
  },
  {
    question: tr('Comment se déroule une commande ?'),
    answer:
      tr('Le prestataire accepte (ou refuse) la commande, la réalise, puis la marque comme livrée. Vous vérifiez la livraison : la valider libère le paiement, ou vous pouvez demander une retouche. Tant que la commande est en attente, vous pouvez l\'annuler et être remboursé, ou négocier le prix. Suivez tout dans Paramètres > Mes commandes.'),
  },
  {
    question: tr('Comment retirer mes gains ?'),
    answer:
      tr('Renseignez votre IBAN dans Paramètres > Données personnelles, puis dans votre Portefeuille, appuyez sur « Retirer vers mon compte bancaire ». Le retrait minimum est de 10 € ; le virement arrive sous 3 à 5 jours ouvrés.'),
  },
  {
    question: tr('Pourquoi je ne peux pas envoyer de message ?'),
    answer:
      tr('La messagerie se débloque uniquement après une transaction complétée entre deux utilisateurs. Achetez un service pour ouvrir la conversation avec ce prestataire.'),
  },
  {
    question: tr('Quelle est la commission de World Pub ?'),
    answer:
      tr('World Pub prend 10 % de chaque côté : 10 % de commission retenus sur le paiement du prestataire (5 % en statut exclusif) et 10 % de frais de service ajoutés au prix payé par l\'acheteur. Le prestataire peut réduire sa commission avec un pack (abonnement mensuel).'),
  },
  {
    question: tr('Comment réduire ma commission ?'),
    answer:
      tr('Dans Paramètres > Packs et mise en avant, abonnez-vous à un pack. Le Pack Starter (250 €/mois) réduit la commission à 8,5 %, jusqu\'au Pack Premium (1 500 €/mois) à 1,5 %.'),
  },
  {
    question: tr('Comment mettre mon profil en avant ?'),
    answer:
      tr('Dans votre Portefeuille, section « Mise en avant 24h », choisissez votre enchère (à partir de 1 €). Votre profil ou votre campagne apparaît dans les mises en avant pendant 24 heures ; plus l\'enchère est élevée, plus vous êtes haut.'),
  },
  {
    question: tr('Comment vérifier mon compte ?'),
    answer:
      tr('Allez dans Paramètres > Vérification d\'identité et connectez un réseau social (TikTok, Instagram, YouTube, Twitch ou Snapchat). Cela ajoute un badge vérifié à votre profil.'),
  },
  {
    question: tr('Pourquoi le nom des marques est masqué ?'),
    answer:
      tr('Pour protéger l\'écosystème de la plateforme, les noms des marques sont partiellement cachés tant qu\'aucune transaction n\'a eu lieu. Une fois un achat effectué, le nom complet est visible.'),
  },
  {
    question: tr('Comment changer le thème de l\'application ?'),
    answer:
      tr('Dans Paramètres > Thème, choisissez entre "Sombre" (violet foncé) et "Noir & Blanc" (thème clair). Le changement s\'applique immédiatement sur toute l\'application.'),
  },
];

function FaqItem({
  item,
  open,
  onToggle,
}: {
  item: { question: string; answer: string };
  open: boolean;
  onToggle: () => void;
}) {
  const { theme } = useTheme();
  return (
    <View style={[styles.faqItem, { borderColor: theme.border, backgroundColor: theme.surface }]}>
      <TouchableOpacity
        style={styles.faqQuestion}
        onPress={onToggle}
        activeOpacity={0.75}
      >
        <Text style={[styles.faqQuestionText, { color: theme.textPrimary, flex: 1 }]}>
          {item.question}
        </Text>
        {open
          ? <ChevronUp size={18} color={theme.accent} strokeWidth={2} />
          : <ChevronDown size={18} color={theme.textMuted} strokeWidth={2} />
        }
      </TouchableOpacity>
      {open && (
        <View style={[styles.faqAnswer, { borderTopColor: theme.border }]}>
          <Text style={[styles.faqAnswerText, { color: theme.textSecondary }]}>
            {item.answer}
          </Text>
        </View>
      )}
    </View>
  );
}

export default function HelpScreen() {
  const { theme } = useTheme();
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const toggle = (i: number) => setOpenIndex(prev => (prev === i ? null : i));

  const handleSend = () => {
    const encodedSubject = encodeURIComponent(subject.trim() || tr('Aide & Support – World Pub'));
    const encodedBody = encodeURIComponent(message.trim());
    Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${encodedSubject}&body=${encodedBody}`).then(() => {
      setSent(true);
    }).catch(() => {
      setSent(true);
    });
  };

  const canSend = message.trim().length > 0;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="auto" />
      <BackHeader title={tr('Aide & Support')} />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* ── FAQ ─────────────────────────────────────────────────────── */}
          <Text style={[styles.sectionTitle, { color: theme.textSecondary }]}>
            {tr('FOIRE AUX QUESTIONS')}</Text>

          <View style={styles.faqList}>
            {FAQ.map((item, i) => (
              <FaqItem
                key={i}
                item={item}
                open={openIndex === i}
                onToggle={() => toggle(i)}
              />
            ))}
          </View>

          {/* ── Formulaire de contact ────────────────────────────────────── */}
          <Text style={[styles.sectionTitle, { color: theme.textSecondary, marginTop: Space.xl }]}>
            {tr('NOUS CONTACTER')}</Text>

          <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.cardHeader, { borderBottomColor: theme.border }]}>
              <Mail size={16} color={theme.accent} strokeWidth={2} />
              <Text style={[styles.cardHeaderText, { color: theme.textPrimary }]}>
                {tr('Formulaire de contact')}</Text>
            </View>

            <View style={styles.cardBody}>
              <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Sujet')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: theme.background, borderColor: theme.border, color: theme.textPrimary }]}
                placeholder={tr('Ex : Problème de paiement')}
                placeholderTextColor={theme.textMuted}
                value={subject}
                onChangeText={setSubject}
                returnKeyType="next"
                maxLength={120}
              />

              <Text style={[styles.fieldLabel, { color: theme.textSecondary, marginTop: Space.md }]}>
                {tr('Message')}</Text>
              <TextInput
                style={[styles.textarea, { backgroundColor: theme.background, borderColor: theme.border, color: theme.textPrimary }]}
                placeholder={tr('Décrivez votre problème ou votre question...')}
                placeholderTextColor={theme.textMuted}
                value={message}
                onChangeText={t => { setMessage(t); setSent(false); }}
                multiline
                numberOfLines={5}
                textAlignVertical="top"
                maxLength={2000}
              />

              <TouchableOpacity
                style={[
                  styles.sendBtn,
                  { backgroundColor: canSend ? theme.accent : theme.surface, borderColor: theme.border },
                ]}
                onPress={handleSend}
                disabled={!canSend}
                activeOpacity={0.8}
              >
                <Send size={15} color={canSend ? '#fff' : theme.textMuted} strokeWidth={2} />
                <Text style={[styles.sendBtnText, { color: canSend ? '#fff' : theme.textMuted }]}>
                  {tr('Envoyer par email')}</Text>
              </TouchableOpacity>

              {sent && (
                <View style={[styles.confirmation, { backgroundColor: theme.success + '18', borderColor: theme.success + '40' }]}>
                  <CircleCheck size={14} color={theme.success} strokeWidth={2} />
                  <Text style={[styles.confirmationText, { color: theme.success }]}>
                    {tr('Votre client mail a été ouvert. Envoyez le message depuis votre application mail.')}</Text>
                </View>
              )}
            </View>
          </View>

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { paddingHorizontal: Space.md, paddingTop: Space.md },

  sectionTitle: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: Space.sm,
  },

  faqList: { gap: 8 },

  faqItem: {
    borderRadius: Radius.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  faqQuestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: Space.md,
  },
  faqQuestionText: {
    fontSize: FontSize.sm,
    fontWeight: '600',
    lineHeight: 20,
  },
  faqAnswer: {
    borderTopWidth: 1,
    padding: Space.md,
  },
  faqAnswerText: {
    fontSize: FontSize.sm,
    lineHeight: 22,
  },

  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: Space.md,
    borderBottomWidth: 1,
  },
  cardHeaderText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
  },
  cardBody: {
    padding: Space.md,
    gap: 4,
  },

  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 4,
  },
  input: {
    borderRadius: Radius.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: FontSize.sm,
    height: 44,
  },
  textarea: {
    borderRadius: Radius.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: FontSize.sm,
    minHeight: 120,
  },

  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: Space.md,
    paddingVertical: 13,
    borderRadius: Radius.md,
    borderWidth: 1,
  },
  sendBtnText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
  },

  confirmation: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: Space.sm,
    padding: 12,
    borderRadius: Radius.sm,
    borderWidth: 1,
  },
  confirmationText: {
    fontSize: 12,
    flex: 1,
    lineHeight: 18,
  },
});
