import { Text, TextStyle, StyleProp, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { Lock } from 'lucide-react-native';
import { maskBrandName } from '../lib/masking';
import { useTheme } from '../theme/ThemeContext';

import { tr } from '../i18n/tr';
interface BrandNameProps {
  name: string;
  role: 'influencer' | 'merchant';
  currentUserRole: 'influencer' | 'merchant';
  hasTransaction: boolean;
  style?: StyleProp<TextStyle>;
  showLockIcon?: boolean;
}

export function BrandName({
  name,
  role,
  currentUserRole,
  hasTransaction,
  style,
  showLockIcon = true,
}: BrandNameProps) {
  const { theme } = useTheme();
  const shouldMask =
    currentUserRole === 'influencer' &&
    role === 'merchant' &&
    !hasTransaction;

  const displayName = shouldMask ? maskBrandName(name) : name;

  if (!shouldMask) {
    return <Text style={style}>{displayName}</Text>;
  }

  return (
    <TouchableOpacity
      style={styles.maskedRow}
      onPress={() =>
        Alert.alert(
          tr('Nom masqué'),
          tr('Effectuez une transaction avec cette marque pour voir son nom complet.'),
          [{ text: tr('Compris') }]
        )
      }
      activeOpacity={0.7}
    >
      <Text style={[style, { color: theme.textMuted }]}>{displayName}</Text>
      {showLockIcon && (
        <Lock size={12} color={theme.textMuted} strokeWidth={2} />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  maskedRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
