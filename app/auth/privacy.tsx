import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useTheme } from '../../src/theme/ThemeContext';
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

function InfoBox({ children }: { children: React.ReactNode }) {
  const { theme } = useTheme();
  return (
    <View style={[styles.infoBox, { backgroundColor: theme.accent + '12', borderColor: theme.accent + '40' }]}>
      {children}
    </View>
  );
}

export default function PrivacyScreen() {
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style="light" />
      <BackHeader title={tr('Politique de confidentialité')} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

        <Text style={[styles.intro, { color: theme.textMuted }]}>
          {tr('Dernière mise à jour : mai 2026 — World Pub s\'engage à protéger vos données personnelles conformément au Règlement Général sur la Protection des Données (RGPD) et à la loi Informatique et Libertés.')}</Text>

        {/* 1 */}
        <Section title={tr('1. Responsable du traitement')}>
          <InfoBox>
            <Para>
              <Text style={{ fontWeight: '700' }}>{tr('World Pub')}</Text> {tr(' est le responsable du traitement de vos données personnelles.')}{'\n\n'}
              {tr('Pour toute question relative à la protection de vos données :')}{'\n'}
              {tr('Contact DPO : ')}<Text style={{ color: theme.accent }}>{tr('privacy@worldpub.app')}</Text>
            </Para>
          </InfoBox>
        </Section>

        {/* 2 */}
        <Section title={tr('2. Données collectées')}>
          <Para>{tr('Dans le cadre de l\'utilisation de World Pub, nous collectons les catégories de données suivantes :')}</Para>

          <Text style={[styles.subTitle, { color: theme.textPrimary }]}>{tr('Données obligatoires')}</Text>
          <Bullet>{tr('Données d\'identification : adresse email, mot de passe (chiffré), identifiant unique')}</Bullet>
          <Bullet>{tr('Données de profil : nom d\'affichage, biographie, photo de profil, niche ou secteur d\'activité')}</Bullet>
          <Bullet>{tr('Données de transaction : montants, commissions, historique des paiements, coordonnées de facturation')}</Bullet>

          <Text style={[styles.subTitle, { color: theme.textPrimary }]}>{tr('Données optionnelles (avec consentement explicite)')}</Text>
          <Bullet>{tr('Statistiques de réseaux sociaux : nombre d\'abonnés, taux d\'engagement, portée moyenne des publications')}</Bullet>
          <Bullet>{tr('Données de vérification d\'identité : plateforme sociale vérifiée, nom d\'utilisateur public associé')}</Bullet>
          <Bullet>{tr('Objectifs commerciaux et niches de contenu (pour améliorer le matching)')}</Bullet>

          <Text style={[styles.subTitle, { color: theme.textPrimary }]}>{tr('Données techniques')}</Text>
          <Bullet>{tr('Logs d\'utilisation anonymisés : pages consultées, fonctionnalités utilisées, temps de session')}</Bullet>
          <Bullet>{tr('Données de connexion : adresse IP (pseudonymisée), type d\'appareil, système d\'exploitation')}</Bullet>
        </Section>

        {/* 3 */}
        <Section title={tr('3. Finalités du traitement')}>
          <Para>{tr('Vos données sont traitées aux fins suivantes :')}</Para>
          <Bullet>{tr('Fourniture du service de mise en relation entre influenceurs et marques')}</Bullet>
          <Bullet>{tr('Gestion des comptes utilisateurs, authentification et sécurité')}</Bullet>
          <Bullet>{tr('Traitement des paiements, gestion des commissions et édition des factures')}</Bullet>
          <Bullet>{tr('Amélioration de l\'algorithme de matching entre influenceurs et marques')}</Bullet>
          <Bullet>{tr('Personnalisation de l\'expérience utilisateur et recommandations')}</Bullet>
          <Bullet>{tr('Communication sur les nouvelles fonctionnalités et mises à jour importantes')}</Bullet>
          <Bullet>{tr('Modération des contenus et prévention des abus et fraudes')}</Bullet>
          <Bullet>{tr('Respect de nos obligations légales et réglementaires (TVA, obligations comptables)')}</Bullet>
          <Bullet>{tr('Amélioration continue de la qualité et des performances de la plateforme')}</Bullet>
        </Section>

        {/* 4 */}
        <Section title={tr('4. Base légale du traitement')}>
          <Para>{tr('Nous traitons vos données personnelles sur les bases légales suivantes :')}</Para>
          <Bullet>
            {tr('Exécution du contrat : traitement nécessaire à la fourniture du service de mise en relation et à la gestion des transactions')}</Bullet>
          <Bullet>
            {tr('Consentement explicite : pour les données optionnelles telles que les statistiques de réseaux sociaux et les communications marketing')}</Bullet>
          <Bullet>
            {tr('Intérêt légitime : amélioration du service, prévention de la fraude, sécurité de la plateforme')}</Bullet>
          <Bullet>
            {tr('Obligation légale : conservation des données de facturation et de transaction conformément aux obligations comptables françaises')}</Bullet>
          <Para>
            {tr('Vous pouvez retirer votre consentement à tout moment pour les traitements reposant sur cette base, sans que cela n\'affecte la licéité du traitement effectué avant le retrait.')}</Para>
        </Section>

        {/* 5 */}
        <Section title={tr('5. Durée de conservation')}>
          <Para>{tr('Vos données sont conservées pendant les durées suivantes :')}</Para>
          <Bullet>{tr('Données de compte actif : pendant toute la durée d\'utilisation du service')}</Bullet>
          <Bullet>{tr('Données de compte inactif ou supprimé : 3 ans à compter de la dernière connexion ou suppression')}</Bullet>
          <Bullet>{tr('Données de transaction et de facturation : 10 ans conformément aux obligations légales de conservation comptable')}</Bullet>
          <Bullet>{tr('Logs d\'utilisation : 90 jours glissants, puis suppression définitive')}</Bullet>
          <Bullet>{tr('Données de vérification d\'identité : durée du compte + 1 an')}</Bullet>
          <Para>
            {tr('À l\'expiration de ces délais, vos données sont supprimées de façon sécurisée ou anonymisées de manière irréversible.')}</Para>
        </Section>

        {/* 6 */}
        <Section title={tr('6. Vos droits (RGPD)')}>
          <Para>
            {tr('Conformément au Règlement Général sur la Protection des Données (RGPD) et à la loi Informatique et Libertés, vous disposez des droits suivants :')}</Para>
          <Bullet>{tr('Droit d\'accès : obtenir une copie de vos données personnelles traitées par World Pub')}</Bullet>
          <Bullet>{tr('Droit de rectification : corriger des données inexactes ou incomplètes vous concernant')}</Bullet>
          <Bullet>{tr('Droit à l\'effacement : demander la suppression de vos données dans les cas prévus par la réglementation')}</Bullet>
          <Bullet>{tr('Droit à la portabilité : recevoir vos données dans un format structuré et lisible par machine')}</Bullet>
          <Bullet>{tr('Droit d\'opposition : vous opposer au traitement de vos données pour des raisons tenant à votre situation particulière')}</Bullet>
          <Bullet>{tr('Droit à la limitation : demander la suspension temporaire du traitement de vos données')}</Bullet>
          <InfoBox>
            <Para>
              {tr('Pour exercer l\'un de ces droits, adressez votre demande à :')}{'\n'}
              <Text style={{ color: theme.accent }}>{tr('privacy@worldpub.app')}</Text>{'\n\n'}
              {tr('Nous nous engageons à répondre à toute demande dans un délai maximum d\'un mois. En cas de réponse insatisfaisante, vous avez le droit d\'introduire une réclamation auprès de la CNIL (www.cnil.fr).')}</Para>
          </InfoBox>
        </Section>

        {/* 7 */}
        <Section title={tr('7. Cookies et traceurs')}>
          <Para>
            {tr('World Pub utilise uniquement les cookies et traceurs techniques strictement nécessaires au fonctionnement de la plateforme. Ces traceurs sont utilisés pour :')}</Para>
          <Bullet>{tr('Maintenir votre session de connexion sécurisée')}</Bullet>
          <Bullet>{tr('Mémoriser vos préférences d\'utilisation (thème, langue)')}</Bullet>
          <Bullet>{tr('Assurer la sécurité des formulaires et prévenir les attaques CSRF')}</Bullet>
          <Para>
            {tr('Nous n\'utilisons aucun cookie publicitaire, aucun traceur tiers à des fins de profilage commercial, et aucun outil d\'analyse comportementale invasif. Votre navigation sur World Pub n\'est pas partagée avec des tiers à des fins publicitaires.')}</Para>
        </Section>

        {/* 8 */}
        <Section title={tr('8. Sécurité des données')}>
          <Para>
            {tr('World Pub met en œuvre des mesures techniques et organisationnelles appropriées pour protéger vos données personnelles contre tout accès non autorisé, perte, destruction ou divulgation :')}</Para>
          <Bullet>{tr('Chiffrement de toutes les données en transit (TLS 1.3) et au repos (AES-256)')}</Bullet>
          <Bullet>{tr('Accès aux données restreint aux seuls collaborateurs habilitésselon le principe du moindre privilège')}</Bullet>
          <Bullet>{tr('Audits de sécurité réguliers de l\'infrastructure et des accès')}</Bullet>
          <Bullet>{tr('Mots de passe stockés sous forme de hachage cryptographique irréversible (bcrypt)')}</Bullet>
          <Bullet>{tr('Surveillance en temps réel des accès suspects et tentatives d\'intrusion')}</Bullet>
          <Para>
            {tr('En cas de violation de données susceptible d\'engendrer un risque élevé pour vos droits et libertés, vous en serez notifié dans les meilleurs délais conformément à l\'article 34 du RGPD.')}</Para>
        </Section>

        {/* 9 */}
        <Section title={tr('9. Partage des données')}>
          <Para>
            {tr('World Pub ne vend jamais vos données personnelles à des tiers. Vos données peuvent être partagées uniquement dans les cas suivants :')}</Para>
          <Bullet>{tr('Prestataires techniques nécessaires au fonctionnement du service (hébergement, paiement) — liés par des clauses contractuelles strictes')}</Bullet>
          <Bullet>{tr('Autorités judiciaires ou administratives en cas d\'obligation légale')}</Bullet>
          <Bullet>{tr('Dans le cadre d\'une collaboration acceptée : les informations de profil public sont visibles par l\'autre partie')}</Bullet>
          <Para>
            {tr('Tout transfert de données hors de l\'Union Européenne est encadré par les mécanismes appropriés (clauses contractuelles types, décisions d\'adéquation).')}</Para>
        </Section>

        {/* 10 */}
        <Section title={tr('10. Modifications de la politique')}>
          <Para>
            {tr('World Pub se réserve le droit de mettre à jour la présente politique de confidentialité à tout moment, notamment pour refléter des évolutions légales ou des améliorations de nos pratiques.')}</Para>
          <Para>
            {tr('Toute modification substantielle vous sera notifiée par email ou via une notification dans l\'application au moins 15 jours avant son entrée en vigueur. La poursuite de l\'utilisation de la plateforme après cette date vaut acceptation de la politique mise à jour.')}</Para>
          <Para>
            {tr('Pour toute question : ')}<Text style={{ color: theme.accent }}>{tr('privacy@worldpub.app')}</Text>
          </Para>
        </Section>

      </ScrollView>

      <SafeAreaView edges={['bottom']} style={[styles.stickyFooter, { backgroundColor: theme.background, borderTopColor: theme.border }]}>
        <TouchableOpacity
          style={[styles.acceptBtn, { backgroundColor: theme.accent, shadowColor: theme.accent }]}
          onPress={() => router.back()}
          activeOpacity={0.85}
        >
          <Text style={[styles.acceptBtnText, { color: theme.buttonText }]}>{tr('J\'ai compris')}</Text>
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
  subTitle: { fontSize: 13, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 12, marginBottom: 8 },
  para: { fontSize: 14, lineHeight: 22, marginBottom: 10 },
  bulletRow: { flexDirection: 'row', gap: 10, marginBottom: 8, paddingRight: 4 },
  bulletDot: { fontSize: 16, lineHeight: 22, marginTop: 1, width: 12 },
  bulletText: { flex: 1, fontSize: 14, lineHeight: 22 },

  infoBox: {
    borderRadius: 12, borderWidth: 1, padding: 16, marginTop: 8,
  },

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
