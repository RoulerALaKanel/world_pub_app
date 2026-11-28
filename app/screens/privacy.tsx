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

export default function PrivacyScreen() {
  const { theme, isDark } = useTheme();

  return (
    <View style={[styles.root, { backgroundColor: theme.background }]}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <BackHeader title={tr('Politique de confidentialité')} />
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

          <Text style={[styles.lastUpdate, { color: theme.textMuted }]}>
            {tr('Dernière mise à jour : Juin 2026 — Conforme RGPD')}</Text>

          <Section title={tr('1. Responsable du traitement')}>
            {tr('World Pub SAS est responsable du traitement de vos données personnelles collectées via l\'application World Pub.\n\nContact DPO : privacy@worldpub.app')}
          </Section>

          <Section title={tr('2. Données collectées')}>
            {tr('Nous collectons les données suivantes :\n\n• Données d\'identification : nom, prénom, adresse email, photo de profil\n• Données de connexion : date d\'inscription, dernière connexion, adresse IP\n• Données financières : historique des transactions, solde du portefeuille (les coordonnées bancaires sont traitées par nos prestataires de paiement certifiés)\n• Données de profil : biographie, catégories, réseaux sociaux liés, abonnés\n• Données de localisation : uniquement si vous activez la carte interactive (géolocalisation)\n• Données de communication : messages échangés entre utilisateurs ayant effectué une transaction')}
          </Section>

          <Section title={tr('3. Finalités du traitement')}>
            {tr('Vos données sont traitées pour les finalités suivantes :\n\n• Création et gestion de votre compte utilisateur\n• Mise en relation avec d\'autres utilisateurs\n• Traitement des paiements et gestion du portefeuille\n• Affichage dans la marketplace et la carte interactive\n• Envoi de notifications relatives à votre activité\n• Amélioration de la plateforme (données anonymisées)\n• Respect de nos obligations légales')}
          </Section>

          <Section title={tr('4. Base légale du traitement')}>
            {tr('Nos traitements reposent sur :\n\n• L\'exécution du contrat : données nécessaires au fonctionnement du service\n• Votre consentement : géolocalisation, notifications marketing\n• Notre intérêt légitime : sécurité de la plateforme, prévention de la fraude\n• Obligation légale : conservation des données financières (10 ans)')}
          </Section>

          <Section title={tr('5. Durée de conservation')}>
            {tr('• Données de compte : durée de vie du compte + 3 ans après suppression\n• Données financières : 10 ans (obligation légale)\n• Messages : 2 ans après la dernière transaction\n• Données de localisation : non conservées (traitement en temps réel uniquement)\n• Logs de connexion : 12 mois')}
          </Section>

          <Section title={tr('6. Partage des données')}>
            {tr('Vos données ne sont jamais vendues à des tiers. Elles peuvent être partagées avec :\n\n• Nos prestataires techniques (hébergement Supabase, paiement)\n• Les autorités compétentes sur demande légale\n• En cas de fusion/acquisition, les nouveaux propriétaires (vous en serez informé)\n\nLes noms des marques sont partiellement masqués auprès des influenceurs n\'ayant pas encore effectué de transaction avec elles.')}
          </Section>

          <Section title={tr('7. Vos droits (RGPD)')}>
            {tr('Conformément au RGPD, vous disposez des droits suivants :\n\n• Droit d\'accès : obtenir une copie de vos données\n• Droit de rectification : corriger des données inexactes\n• Droit à l\'effacement : supprimer votre compte et vos données\n• Droit à la portabilité : recevoir vos données dans un format lisible\n• Droit d\'opposition : vous opposer à certains traitements\n• Droit à la limitation : suspendre temporairement un traitement\n\nPour exercer vos droits : privacy@worldpub.app\nVous pouvez également déposer une réclamation auprès de la CNIL : www.cnil.fr')}
          </Section>

          <Section title={tr('8. Sécurité des données')}>
            {tr('World Pub met en œuvre les mesures techniques et organisationnelles suivantes :\n\n• Chiffrement des données en transit (HTTPS/TLS)\n• Authentification sécurisée via Supabase Auth\n• Accès aux données restreint par politiques RLS (Row Level Security)\n• Mots de passe hachés, jamais stockés en clair\n• Surveillance continue des accès anormaux')}
          </Section>

          <Section title={tr('9. Cookies et traceurs')}>
            {tr('L\'application mobile n\'utilise pas de cookies. Des identifiants techniques sont utilisés pour maintenir votre session et améliorer l\'expérience (stockage local chiffré). Aucun traceur publicitaire tiers n\'est intégré.')}
          </Section>

          <Section title={tr('10. Transferts hors UE')}>
            {tr('Certains de nos prestataires (Supabase, services cloud) peuvent traiter des données en dehors de l\'Union Européenne. Ces transferts sont encadrés par les clauses contractuelles types de la Commission Européenne ou des garanties équivalentes.')}
          </Section>

          <Section title={tr('11. Modifications')}>
            {tr('Cette politique peut être mise à jour. Vous serez informé par notification dans l\'application. La version en vigueur est toujours consultable dans Paramètres.\n\nContact : privacy@worldpub.app')}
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
});
