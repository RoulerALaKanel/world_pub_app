import { ScrollView, View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useTheme } from '../../src/theme/ThemeContext';
import { BackHeader } from '../../src/components/BackHeader';

import { tr } from '../../src/i18n/tr';
function Section({ title, children }: { title: string; children: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{title}</Text>
      <Text style={[styles.sectionBody, { color: theme.textSecondary }]}>{children}</Text>
    </View>
  );
}

export default function TermsScreen() {
  const { theme, isDark } = useTheme();

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <BackHeader title={tr('Conditions d\'utilisation')} />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

          <Text style={[styles.lastUpdate, { color: theme.textMuted }]}>
            {tr('Dernière mise à jour : novembre 2026')}</Text>

          <Section title={tr('1. Présentation de World Pub')}>
            {tr('World Pub est une marketplace mobile mettant en relation des influenceurs et des marques/annonceurs. L\'application est éditée et exploitée par World Pub SAS.\n\nEn utilisant l\'application, vous acceptez sans réserve les présentes Conditions Générales d\'Utilisation (CGU). Si vous n\'acceptez pas ces conditions, vous devez cesser d\'utiliser l\'application.')}
          </Section>

          <Section title={tr('2. Accès et inscription')}>
            {tr('L\'utilisation de World Pub est réservée aux personnes majeures (18 ans ou plus). Lors de l\'inscription, vous vous engagez à fournir des informations exactes, complètes et à jour.\n\nVous êtes responsable de la confidentialité de vos identifiants de connexion. Toute activité réalisée depuis votre compte est réputée effectuée par vous.')}
          </Section>

          <Section title={tr('3. Fonctionnement de la marketplace')}>
            {tr('World Pub met en relation des influenceurs proposant des services de communication et des marques souhaitant y recourir. World Pub n\'est pas partie aux contrats conclus entre influenceurs et marques, mais agit en qualité d\'intermédiaire.\n\nLes prix affichés sont en euros TTC. Sur chaque transaction réalisée via la plateforme, World Pub prélève une commission de 10 % sur le prestataire (réductible via les packs) et des frais de service de 10 % sur l\'acheteur.')}
          </Section>

          <Section title={tr('4. Obligations des utilisateurs')}>
            {tr('En utilisant World Pub, vous vous engagez à :\n\n• Ne pas publier de contenu illicite, trompeur, diffamatoire ou portant atteinte aux droits de tiers\n• Ne pas contourner le système de paiement de la plateforme pour réaliser des transactions hors application\n• Ne pas créer plusieurs comptes ou usurper l\'identité d\'une autre personne\n• Ne pas utiliser l\'application à des fins de spam, harcèlement ou fraude\n• Respecter les droits de propriété intellectuelle des autres utilisateurs')}
          </Section>

          <View style={[styles.warningBox, { backgroundColor: '#EF444420', borderColor: '#EF4444' }]}>
            <Text style={[styles.warningTitle, { color: '#EF4444' }]}>{tr('⚠️ Contenus strictement interdits')}</Text>
            <Text style={[styles.warningBody, { color: theme.textSecondary }]}>
              {tr('Sont formellement interdits sur World Pub :\n• Contenus à caractère pornographique ou sexuellement explicite\n• Contenus mettant en scène des mineurs de façon inappropriée\n• Contenus incitant à la haine, à la discrimination ou à la violence\n• Contenus faisant la promotion de produits ou services illicites\n• Toute violation de ces règles entraîne la suspension immédiate du compte.')}
            </Text>
          </View>

          <Section title={tr('5. Système de messagerie')}>
            {tr('La messagerie intégrée à World Pub est réservée aux échanges entre utilisateurs ayant effectué une transaction ensemble. Ce système vise à maintenir la qualité des échanges et à protéger les utilisateurs contre les sollicitations non désirées.')}
          </Section>

          <Section title={tr('6. Portefeuille et paiements')}>
            {tr('Les paiements sont effectués via le portefeuille World Pub, crédité par carte bancaire. Les fonds crédités sur votre portefeuille sont conservés par World Pub jusqu\'à leur utilisation ou retrait.\n\nL\'acheteur paie le prix de la prestation majoré de frais de service de 10 %. Le paiement est conservé en séquestre jusqu\'à ce que l\'acheteur valide la livraison, puis versé au prestataire, déduction faite de la commission de 10 % (5 % en statut exclusif). Une commande annulée avant son acceptation est remboursée du prix et de la moitié des frais de service.\n\nLes packs de réduction de commission sont des abonnements mensuels débités du portefeuille, renouvelés automatiquement et résiliables à tout moment ; la réduction reste active jusqu\'à la fin du mois payé.\n\nLa mise en avant par enchère dure 24 heures ; elle est débitée immédiatement et non remboursable.\n\nLes gains disponibles peuvent être retirés vers votre compte bancaire (minimum 10 €).')}
          </Section>

          <Section title={tr('7. Parrainage')}>
            {tr('Le programme de parrainage permet à chaque utilisateur de percevoir 10% des commissions générées par ses filleuls. Ce bonus est crédité automatiquement sur le portefeuille du parrain à chaque transaction complétée par le filleul. World Pub se réserve le droit de modifier ou d\'arrêter ce programme à tout moment.')}
          </Section>

          <Section title={tr('8. Responsabilité')}>
            {tr('World Pub met tout en œuvre pour assurer la disponibilité et la sécurité de la plateforme, mais ne peut garantir une disponibilité ininterrompue.\n\nWorld Pub n\'est pas responsable des contenus publiés par les utilisateurs ni des transactions réalisées entre eux. En cas de litige entre utilisateurs, World Pub peut intervenir en qualité de médiateur mais n\'est pas tenu de le faire.')}
          </Section>

          <Section title={tr('9. Propriété intellectuelle')}>
            {tr('L\'ensemble des éléments de l\'application (logo, design, textes, fonctionnalités) est la propriété exclusive de World Pub SAS et est protégé par les lois sur la propriété intellectuelle.\n\nEn publiant du contenu sur World Pub, vous accordez à la plateforme une licence non exclusive d\'utilisation de ce contenu à des fins de fonctionnement du service.')}
          </Section>

          <Section title={tr('10. Suspension et suppression de compte')}>
            {tr('World Pub se réserve le droit de suspendre ou supprimer tout compte ne respectant pas les présentes CGU, sans préavis ni remboursement des sommes en portefeuille en cas de violation grave.\n\nVous pouvez supprimer votre compte à tout moment depuis Paramètres > Zone sensible > Supprimer mon compte.')}
          </Section>

          <Section title={tr('11. Modification des CGU')}>
            {tr('World Pub peut modifier les présentes CGU à tout moment. Les utilisateurs seront informés des modifications par notification dans l\'application. L\'utilisation continue de l\'application après modification vaut acceptation des nouvelles conditions.')}
          </Section>

          <Section title={tr('12. Droit applicable')}>
            {tr('Les présentes CGU sont soumises au droit français. En cas de litige, les tribunaux français seront seuls compétents.\n\nPour toute question : support@worldpub.app')}
          </Section>

        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: 20, paddingBottom: 60 },
  lastUpdate: { fontSize: 12, marginBottom: 24, fontStyle: 'italic' },
  section: { marginBottom: 20 },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 8 },
  sectionBody: { fontSize: 13, lineHeight: 21 },
  warningBox: { borderRadius: 14, padding: 16, borderWidth: 1.5, marginBottom: 20 },
  warningTitle: { fontSize: 14, fontWeight: '800', marginBottom: 8 },
  warningBody: { fontSize: 13, lineHeight: 20 },
});
