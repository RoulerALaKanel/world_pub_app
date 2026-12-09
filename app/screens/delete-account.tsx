import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, ActivityIndicator } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../src/context/AuthContext';
import { useCart } from '../../src/context/CartContext';
import { deleteAccount } from '../../src/lib/account';
import { useTheme } from '../../src/theme/ThemeContext';
import { FontSize, Radius, Space } from '../../src/lib/theme';
import { BackHeader } from '../../src/components/BackHeader';
import { tr } from '../../src/i18n/tr';
import { decimalAmount } from '../../src/lib/money';

export default function DeleteAccountScreen() {
  const { theme } = useTheme();
  const { signOut } = useAuth();
  const { clearCart } = useCart();
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const run = async (forfeitBalance: boolean) => {
    setLoading(true);
    const result = await deleteAccount(password.trim(), forfeitBalance);
    setLoading(false);

    if (result.status === 'deleted') {
      clearCart();
      await signOut();
      router.replace('/auth/landing');
      Alert.alert(tr('Compte supprimé'), tr('Votre compte a été supprimé.'));
    } else if (result.status === 'forfeit') {
      Alert.alert(
        tr('Solde restant'),
        tr('Il reste {0} € sur votre portefeuille, sous le minimum de retrait de 10 €. En supprimant votre compte, vous renoncez définitivement à ce montant.', { 0: decimalAmount(result.amount) }),
        [
          { text: tr('Annuler'), style: 'cancel' },
          { text: tr('Renoncer et supprimer'), style: 'destructive', onPress: () => run(true) },
        ],
      );
    } else {
      Alert.alert(tr('Suppression impossible'), result.message);
    }
  };

  const confirm = () => {
    if (!password.trim()) {
      Alert.alert(tr('Champs requis'), tr('Veuillez saisir votre mot de passe.'));
      return;
    }
    Alert.alert(
      tr('Supprimer mon compte'),
      tr('Cette action est irréversible. Voulez-vous vraiment supprimer votre compte ?'),
      [
        { text: tr('Annuler'), style: 'cancel' },
        { text: tr('Supprimer'), style: 'destructive', onPress: () => run(false) },
      ],
    );
  };

  const text = [styles.text, { color: theme.textSecondary }];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <BackHeader title={tr('Supprimer mon compte')} />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={text}>{tr('Votre profil, vos coordonnées bancaires, vos offres, vos campagnes et vos notifications seront effacés. Cette action est irréversible.')}</Text>
        <Text style={text}>{tr('Les commandes, transactions et factures sont conservées pour la durée imposée par la loi. Vos messages et avis restent visibles par vos interlocuteurs, sans votre nom.')}</Text>
        <Text style={text}>{tr('Vos commandes en cours et vos retraits doivent être terminés, et votre portefeuille vidé.')}</Text>

        <Text style={[styles.label, { color: theme.textSecondary }]}>{tr('Mot de passe')}</Text>
        <TextInput
          style={[styles.input, { color: theme.textPrimary, backgroundColor: theme.surface, borderColor: theme.border }]}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
          placeholder="••••••••"
          placeholderTextColor={theme.textMuted}
        />

        <TouchableOpacity
          style={[styles.button, { backgroundColor: theme.danger }, loading && styles.disabled]}
          onPress={confirm}
          disabled={loading}
        >
          {loading
            ? <ActivityIndicator color={theme.buttonText} />
            : <Text style={[styles.buttonText, { color: theme.buttonText }]}>{tr('Supprimer définitivement')}</Text>}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: Space.lg, gap: Space.md, width: '100%', maxWidth: 560, alignSelf: 'center' },
  text: { fontSize: FontSize.md },
  label: { fontSize: FontSize.sm, fontWeight: '600', marginTop: Space.sm },
  input: { borderWidth: 1, borderRadius: Radius.md, padding: Space.md, fontSize: FontSize.md },
  button: { borderRadius: Radius.md, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: FontSize.md, fontWeight: '700' },
  disabled: { opacity: 0.6 },
});
