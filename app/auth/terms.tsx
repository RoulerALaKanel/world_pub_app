import { useRef } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useTheme } from '../../src/theme/ThemeContext';
import { Radius, Space, FontSize } from '../../src/lib/theme';
import { BackHeader } from '../../src/components/BackHeader';

import { tr } from '../../src/i18n/tr';
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{title}</Text>
      {children}
    </View>
  );
}

function Para({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return <Text style={[styles.para, { color: theme.textSecondary }]}>{children}</Text>;
}

function Bullet({ children }: { children: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.bulletRow}>
      <Text style={[styles.bulletDot, { color: theme.accent }]}>•</Text>
      <Text style={[styles.bulletText, { color: theme.textSecondary }]}>{children}</Text>
    </View>
  );
}

export default function TermsScreen() {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Conditions d\'utilisation')} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        <Text style={[styles.intro, { color: theme.textMuted }]}>
          {tr('Dernière mise à jour : novembre 2026 — Ces conditions régissent l\'utilisation de World Pub. Veuillez les lire attentivement avant de créer votre compte.')}</Text>

        {/* 1 */}
        <Section title={tr('1. Objet et acceptation')}>
          <Para>
            {tr('World Pub est une plateforme de mise en relation entre influenceurs et marques à des fins de collaborations commerciales légitimes. Elle permet aux créateurs de contenu de proposer leurs services et aux annonceurs de lancer des campagnes de communication.')}</Para>
          <Para>
            {tr('L\'inscription et l\'utilisation de World Pub impliquent l\'acceptation pleine, entière et sans réserve des présentes Conditions Générales d\'Utilisation (CGU). Si vous n\'acceptez pas ces conditions, vous ne pouvez pas utiliser la plateforme.')}</Para>
        </Section>

        {/* 2 */}
        <Section title={tr('2. Inscription et compte utilisateur')}>
          <Para>{tr('Pour accéder à World Pub, vous devez :')}</Para>
          <Bullet>{tr('Avoir au minimum 18 ans révolus au moment de l\'inscription')}</Bullet>
          <Bullet>{tr('Fournir des informations exactes, complètes et à jour lors de votre inscription')}</Bullet>
          <Bullet>{tr('Assurer la confidentialité de vos identifiants de connexion et de votre mot de passe')}</Bullet>
          <Bullet>{tr('Ne créer qu\'un seul compte personnel — les comptes multiples sont strictement interdits')}</Bullet>
          <Bullet>{tr('Notifier World Pub immédiatement en cas d\'accès non autorisé à votre compte')}</Bullet>
          <Para>
            {tr('World Pub se réserve le droit de suspendre, restreindre ou supprimer tout compte en cas de violation des présentes CGU, de fourniture d\'informations inexactes, ou de comportement contraire aux intérêts de la communauté et de la plateforme, sans obligation de préavis.')}</Para>
        </Section>

        {/* 3 — CRITICAL */}
        <View style={[styles.prohibitedBox, { backgroundColor: theme.danger + '15', borderColor: theme.danger + '60' }]}>
          <Text style={[styles.prohibitedTitle, { color: theme.danger }]}>{tr('3. Contenus strictement interdits')}</Text>
          <Text style={[styles.prohibitedIntro, { color: theme.textSecondary }]}>
            {tr('Il est formellement et absolument interdit de publier, partager, promouvoir, proposer ou faciliter sur World Pub :')}</Text>
          {[
            tr('Tout contenu à caractère sexuel explicite ou implicite, qu\'il soit visuel, textuel ou audio'),
            tr('Toute forme de nudité, même partielle, dès lors qu\'elle revêt un caractère sexuel'),
            tr('Tout contenu pornographique sous quelque forme que ce soit'),
            tr('Tout contenu impliquant des mineurs de quelque façon que ce soit — tolérance zéro absolue'),
            tr('Tout contenu faisant la promotion de la violence, de la haine, du racisme ou de toute forme de discrimination'),
            tr('Tout contenu illégal ou portant atteinte aux droits de tiers (droits d\'auteur, droits à l\'image, etc.)'),
            tr('Toute forme de harcèlement, cyberharcèlement, intimidation ou prise de contact non sollicitée'),
            tr('Tout contenu trompeur, frauduleux ou constituant de la publicité mensongère au sens de la loi'),
            tr('Toute offre de services à connotation sexuelle dissimulée sous l\'apparence d\'une "collaboration commerciale"'),
            tr('Toute promotion de substances illicites, d\'armes ou d\'activités illégales'),
          ].map((item, i) => (
            <View key={i} style={styles.prohibitedBulletRow}>
              <Text style={[styles.prohibitedBulletDot, { color: theme.danger }]}>✕</Text>
              <Text style={[styles.prohibitedBulletText, { color: theme.textSecondary }]}>{item}</Text>
            </View>
          ))}
          <View style={[styles.prohibitedConsequence, { backgroundColor: theme.danger + '25', borderColor: theme.danger }]}>
            <Text style={[styles.prohibitedConsequenceText, { color: theme.danger }]}>
              {tr('La violation de ces règles entraîne la suspension immédiate et définitive du compte, sans remboursement d\'aucun solde ou commission, et peut faire l\'objet de poursuites judiciaires civiles et pénales.')}</Text>
          </View>
        </View>

        {/* 4 */}
        <Section title={tr('4. Règles spécifiques aux Influenceurs')}>
          <Para>{tr('En tant qu\'influenceur sur World Pub, vous vous engagez à :')}</Para>
          <Bullet>{tr('Ne proposer que des services strictement conformes aux présentes CGU et à la législation en vigueur')}</Bullet>
          <Bullet>{tr('Fournir les prestations promises dans les délais et conditions convenus avec la marque')}</Bullet>
          <Bullet>{tr('Refuser et signaler toute commande visant à produire des contenus interdits')}</Bullet>
          <Bullet>{tr('Maintenir des statistiques de profil (abonnés, engagement) exactes et vérifiables')}</Bullet>
          <Bullet>{tr('Respecter la législation française et européenne sur la publicité et les partenariats commerciaux (obligation de mention #ad ou #partenariat commercial)')}</Bullet>
          <Bullet>{tr('Ne pas acheter de faux abonnés, faux engagements ou recourir à des pratiques trompeuses')}</Bullet>
        </Section>

        {/* 5 */}
        <Section title={tr('5. Règles spécifiques aux Marques / Annonceurs')}>
          <Para>{tr('En tant qu\'annonceur sur World Pub, vous vous engagez à :')}</Para>
          <Bullet>{tr('Ne commander que des contenus conformes aux présentes CGU et à la réglementation publicitaire')}</Bullet>
          <Bullet>{tr('Ne pas utiliser la plateforme pour promouvoir des produits ou services illégaux, réglementés sans mentions légales, ou contraires à l\'ordre public')}</Bullet>
          <Bullet>{tr('Respecter les droits à l\'image et les contrats conclus avec les influenceurs partenaires')}</Bullet>
          <Bullet>{tr('Ne pas tenter de contourner la plateforme pour éviter le paiement des commissions dues')}</Bullet>
          <Bullet>{tr('Fournir des briefs clairs, complets et conformes aux règles de la plateforme')}</Bullet>
        </Section>

        {/* 6 */}
        <Section title={tr('6. Transactions et commissions')}>
          <Para>
            {tr('Toutes les transactions financières entre influenceurs et marques transitent obligatoirement par la plateforme World Pub. Le contournement de ce système est une violation grave des présentes CGU.')}</Para>
          <Bullet>{tr('Commission prestataire : 10 % du montant de chaque transaction, retenue sur le paiement versé au prestataire. Frais de service client : 10 % du prix, ajoutés au montant payé par l\'acheteur.')}</Bullet>
          <Bullet>{tr('Statut exclusif : commission prestataire réduite à 5 %')}</Bullet>
          <Bullet>{tr('Packs optionnels sur abonnement mensuel (250 € à 1 500 € par mois) réduisant la commission prestataire de 1,5 à 8,5 points, résiliables à tout moment')}</Bullet>
          <Bullet>{tr('Le paiement d\'une commande est conservé en séquestre jusqu\'à ce que l\'acheteur valide la livraison ; il est alors versé au prestataire')}</Bullet>
          <Bullet>{tr('Une commande annulée avant son acceptation est remboursée sur le portefeuille de l\'acheteur : le prix et la moitié des frais de service client')}</Bullet>
          <Bullet>{tr('Les gains disponibles peuvent être retirés vers un compte bancaire (minimum 10 €, IBAN renseigné dans les données personnelles)')}</Bullet>
          <Bullet>{tr('Les paiements sont sécurisés et traités conformément aux CGV financières de la plateforme')}</Bullet>
          <Bullet>{tr('Les demandes de remboursement sont examinées au cas par cas selon les conditions en vigueur')}</Bullet>
          <Bullet>{tr('Tout solde obtenu par fraude ou violation des CGU est annulé sans remboursement')}</Bullet>
        </Section>

        {/* 7 */}
        <Section title={tr('7. Propriété intellectuelle')}>
          <Para>
            {tr('Les créateurs de contenu conservent l\'intégralité de leurs droits de propriété intellectuelle sur les contenus qu\'ils produisent dans le cadre des collaborations initiées sur World Pub.')}</Para>
          <Para>
            {tr('Les marques obtiennent une licence d\'utilisation du contenu selon les termes expressément convenus lors de la commande. Cette licence est limitée aux usages définis dans le brief et n\'inclut aucune cession de droits au-delà de ce périmètre.')}</Para>
          <Para>
            {tr('World Pub ne revendique aucun droit de propriété sur les contenus créés par ses utilisateurs. La plateforme dispose uniquement d\'une licence technique nécessaire au fonctionnement du service (affichage, hébergement, transmission).')}</Para>
        </Section>

        {/* 8 */}
        <Section title={tr('8. Modération et signalement')}>
          <Para>
            {tr('World Pub se réserve le droit de supprimer, masquer ou modifier tout contenu qui violerait les présentes CGU, sans préavis ni obligation de justification.')}</Para>
          <Para>
            {tr('Tout utilisateur peut signaler un contenu inapproprié via les outils de signalement intégrés à la plateforme. Chaque signalement est examiné par notre équipe de modération dans les meilleurs délais.')}</Para>
          <Para>
            {tr('Les décisions de modération prises par World Pub sont définitives. En cas de désaccord, l\'utilisateur peut adresser un recours écrit à l\'adresse support@worldpub.app. World Pub se réserve le droit de bannir définitivement tout utilisateur récidiviste.')}</Para>
        </Section>

        {/* 9 */}
        <Section title={tr('9. Limitation de responsabilité')}>
          <Para>
            {tr('World Pub agit en qualité d\'intermédiaire technique et de mise en relation. À ce titre, la plateforme ne peut être tenue responsable :')}</Para>
          <Bullet>{tr('Des contenus publiés, partagés ou diffusés par les utilisateurs')}</Bullet>
          <Bullet>{tr('Des litiges survenant entre influenceurs et marques dans le cadre de leurs collaborations')}</Bullet>
          <Bullet>{tr('De la qualité, de la conformité ou des résultats des prestations fournies par les influenceurs')}</Bullet>
          <Bullet>{tr('Des pertes commerciales ou d\'image résultant d\'une collaboration')}</Bullet>
          <Para>
            {tr('World Pub met tout en œuvre pour assurer la disponibilité et la sécurité de la plateforme, mais ne garantit pas un accès ininterrompu au service.')}</Para>
        </Section>

        {/* 10 */}
        <Section title={tr('10. Modification des CGU et loi applicable')}>
          <Para>
            {tr('World Pub se réserve le droit de modifier les présentes CGU à tout moment. Les utilisateurs seront informés de toute modification substantielle par notification dans l\'application ou par email. La poursuite de l\'utilisation de la plateforme après notification vaut acceptation des nouvelles conditions.')}</Para>
          <Para>
            {tr('Les présentes CGU sont soumises au droit français. En cas de litige, les parties s\'engagent à rechercher une solution amiable avant tout recours judiciaire. À défaut d\'accord amiable, les tribunaux français compétents seront seuls habilités à trancher.')}</Para>
          <Para>
            {tr('Pour toute question relative aux présentes CGU : legal@worldpub.app')}</Para>
        </Section>

      </ScrollView>

      <SafeAreaView edges={['bottom']} style={[styles.stickyFooter, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.acceptBtn, { backgroundColor: theme.accent, shadowColor: theme.accent }]}
          onPress={() => router.back()}
          activeOpacity={0.85}
        >
          <Text style={[styles.acceptBtnText, { color: theme.buttonText }]}>{tr('J\'accepte')}</Text>
        </TouchableOpacity>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  scroll: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40 },

  intro: { fontSize: 13, lineHeight: 20, marginBottom: 24, fontStyle: 'italic' },

  section: { marginBottom: 28 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12, letterSpacing: -0.2 },
  para: { fontSize: 14, lineHeight: 22, marginBottom: 10 },
  bulletRow: { flexDirection: 'row', gap: 10, marginBottom: 8, paddingRight: 4 },
  bulletDot: { fontSize: 16, lineHeight: 22, marginTop: 1, width: 12 },
  bulletText: { flex: 1, fontSize: 14, lineHeight: 22 },

  prohibitedBox: {
    borderRadius: 14,
    borderWidth: 1,
    borderLeftWidth: 4,
    padding: 18,
    marginBottom: 28,
  },
  prohibitedTitle: { fontSize: 16, fontWeight: '800', marginBottom: 12 },
  prohibitedIntro: { fontSize: 14, lineHeight: 20, marginBottom: 12 },
  prohibitedBulletRow: { flexDirection: 'row', gap: 10, marginBottom: 8, paddingRight: 4 },
  prohibitedBulletDot: { fontSize: 12, lineHeight: 22, fontWeight: '700', width: 14, marginTop: 1 },
  prohibitedBulletText: { flex: 1, fontSize: 14, lineHeight: 22 },
  prohibitedConsequence: {
    borderRadius: 10, borderWidth: 1, padding: 14, marginTop: 14,
  },
  prohibitedConsequenceText: { fontSize: 13, lineHeight: 20, fontWeight: '600' },

  stickyFooter: {
    paddingHorizontal: 20, paddingTop: 12, borderTopWidth: 1,
  },
  acceptBtn: {
    borderRadius: 14, paddingVertical: 16, alignItems: 'center',
    shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.45, shadowRadius: 14, elevation: 7,
    marginBottom: 4,
  },
  acceptBtnText: { fontSize: 16, fontWeight: '700' },
});
