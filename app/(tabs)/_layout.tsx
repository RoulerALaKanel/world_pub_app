import { Tabs } from 'expo-router';
import { Platform, View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../src/theme/ThemeContext';
import { House as Home, Map, MessageCircle, User, Settings } from 'lucide-react-native';

import { tr } from '../../src/i18n/tr';
export const TAB_BAR_HEIGHT = Platform.OS === 'ios' ? 64 : 58;
export const TAB_BAR_BOTTOM_PADDING = Platform.OS === 'ios' ? 24 : 10;
export const TOTAL_TAB_BAR_HEIGHT = TAB_BAR_HEIGHT + TAB_BAR_BOTTOM_PADDING;

function TabIcon({
  Icon, focused, badge,
}: {
  Icon: React.ComponentType<{ size: number; color: string; strokeWidth: number }>;
  focused: boolean;
  badge?: number;
}) {
  const { theme } = useTheme();

  return (
    <View style={[
      styles.iconWrap,
      focused && { backgroundColor: theme.accent, shadowColor: theme.accent, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.6, shadowRadius: 10, elevation: 8 },
    ]}>
      <Icon size={26} color={focused ? '#fff' : theme.tabInactive} strokeWidth={focused ? 2.2 : 1.8} />
      {badge && badge > 0 ? (
        <View style={[styles.badge, { backgroundColor: theme.danger, borderColor: theme.tabBackground }]}>
          <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      ) : null}
    </View>
  );
}

export default function TabsLayout() {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();

  const tabBarHeight = TAB_BAR_HEIGHT + Math.max(insets.bottom, TAB_BAR_BOTTOM_PADDING);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: theme.tabBackground,
          borderTopWidth: 1,
          borderTopColor: theme.tabBorder,
          height: tabBarHeight,
          paddingTop: 8,
          paddingBottom: Math.max(insets.bottom, TAB_BAR_BOTTOM_PADDING),
          elevation: 20,
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.3,
          shadowRadius: 12,
        },
        tabBarActiveTintColor: theme.tabActive,
        tabBarInactiveTintColor: theme.tabInactive,
        tabBarShowLabel: false,
        tabBarIconStyle: { width: 26, height: 26, marginTop: 4 },
        tabBarItemStyle: { flex: 1, overflow: 'hidden' },
      }}
    >
      <Tabs.Screen name="map" options={{ title: tr('Carte'), tabBarIcon: ({ focused }) => <TabIcon Icon={Map} focused={focused} /> }} />
      <Tabs.Screen name="messages" options={{ title: tr('Messages'), tabBarIcon: ({ focused }) => <TabIcon Icon={MessageCircle} focused={focused} /> }} />
      <Tabs.Screen name="index" options={{ title: tr('Accueil'), tabBarIcon: ({ focused }) => <TabIcon Icon={Home} focused={focused} /> }} />
      <Tabs.Screen name="profile" options={{ title: tr('Profil'), tabBarIcon: ({ focused }) => <TabIcon Icon={User} focused={focused} /> }} />
      <Tabs.Screen name="settings" options={{ title: tr('Paramètres'), tabBarIcon: ({ focused }) => <TabIcon Icon={Settings} focused={focused} /> }} />
      <Tabs.Screen name="marketplace" options={{ href: null }} />
      <Tabs.Screen name="campaigns" options={{ href: null }} />
      <Tabs.Screen name="services" options={{ href: null }} />
      <Tabs.Screen name="wallet" options={{ href: null }} />
      <Tabs.Screen name="orders" options={{ href: null }} />
      <Tabs.Screen name="admin-withdrawals" options={{ href: null }} />
      <Tabs.Screen name="admin-reports" options={{ href: null }} />
      <Tabs.Screen name="security" options={{ href: null }} />
      <Tabs.Screen name="personal-data" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
      <Tabs.Screen name="cart" options={{ href: null }} />
      <Tabs.Screen name="finance" options={{ href: null }} />
      <Tabs.Screen name="transactions" options={{ href: null }} />
      <Tabs.Screen name="invoices" options={{ href: null }} />
      <Tabs.Screen name="history" options={{ href: null }} />
      <Tabs.Screen name="matching" options={{ href: null }} />
      <Tabs.Screen name="ai-assistant" options={{ href: null }} />
      <Tabs.Screen name="benchmark" options={{ href: null }} />
      <Tabs.Screen name="predictions" options={{ href: null }} />
      <Tabs.Screen name="roi" options={{ href: null }} />
      <Tabs.Screen name="flash" options={{ href: null }} />
      <Tabs.Screen name="ranking" options={{ href: null }} />
      <Tabs.Screen name="packs" options={{ href: null }} />
      <Tabs.Screen name="edit-profile" options={{ href: null }} />
      <Tabs.Screen name="public-profile" options={{ href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconWrap: { position: 'relative', width: 44, height: 32, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -3, right: -3, borderRadius: 8, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderWidth: 1.5 },
  badgeText: { color: '#fff', fontSize: 9, fontWeight: '700' },
});
