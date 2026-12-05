// A user's photo, or their initial. Never a stock photo: it would pass for a real person.
import { Image, ImageStyle, StyleProp, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';

export function Avatar({ uri, name, style }: { uri?: string | null; name?: string | null; style: StyleProp<ImageStyle> }) {
  const { theme } = useTheme();
  if (uri) return <Image source={{ uri }} style={style} />;
  return (
    <View style={[style as object, { alignItems: 'center', justifyContent: 'center', backgroundColor: theme.accent + '33' }]}>
      <Text style={{ color: theme.accent, fontWeight: '700' }}>{(name || '?')[0].toUpperCase()}</Text>
    </View>
  );
}
