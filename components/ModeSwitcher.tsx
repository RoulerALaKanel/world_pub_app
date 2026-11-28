import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useAppMode } from '../src/context/AppModeContext';
import { useTheme } from '../src/theme/ThemeContext';

import { tr } from '../src/i18n/tr';
export function ModeSwitcher() {
  const { mode, setMode } = useAppMode();
  const { theme } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: theme.surfaceSecondary, borderBottomColor: theme.border }]}>
      {(['influencers', 'brands'] as const).map(m => {
        const active = mode === m;
        return (
          <Pressable key={m} style={styles.tab} onPress={() => setMode(m)}>
            <View style={styles.tabContent}>
              <Text style={styles.tabIcon}>{m === 'influencers' ? '👤' : '🏢'}</Text>
              <Text style={[styles.label, { color: active ? theme.textPrimary : theme.textSecondary }]}>
                {m === 'influencers' ? tr('Influenceurs') : tr('Marques')}
              </Text>
            </View>
            {active && <View style={[styles.underline, { backgroundColor: theme.switchUnderline }]} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderBottomWidth: 0.5,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    position: 'relative',
  },
  tabContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tabIcon: { fontSize: 14 },
  label: { fontSize: 15, fontWeight: '600' },
  underline: {
    position: 'absolute',
    bottom: 0,
    left: '15%',
    right: '15%',
    height: 2.5,
    borderRadius: 2,
  },
});
