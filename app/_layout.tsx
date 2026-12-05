import '../src/lib/webAlert'; // must stay first: makes Alert.alert work on the web
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
// AUTH: Required to complete OAuth redirects when the app resumes from a browser session
import * as WebBrowser from 'expo-web-browser';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StripeProvider } from '@stripe/stripe-react-native';
import { AuthProvider } from '../src/context/AuthContext';
import { CartProvider } from '../src/context/CartContext';
import { AppModeProvider } from '../src/context/AppModeContext';
import { ThemeProvider, useTheme } from '../src/theme/ThemeContext';
import { ErrorBoundary } from '../src/lib/errorBoundary';
import { useFrameworkReady } from '@/hooks/useFrameworkReady';
import '../src/i18n';
WebBrowser.maybeCompleteAuthSession();

SplashScreen.preventAutoHideAsync();

const STRIPE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? '';

function AppShell() {
  const { isDark } = useTheme();
  useEffect(() => {
    SplashScreen.hideAsync();
  }, []);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="auth" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="screens/wallet" />
        <Stack.Screen name="screens/security" />
        <Stack.Screen name="screens/personal-data" />
        <Stack.Screen name="screens/notifications" />
        <Stack.Screen name="screens/cart" />
        <Stack.Screen name="screens/finance" />
        <Stack.Screen name="screens/transactions" />
        <Stack.Screen name="screens/invoices" />
        <Stack.Screen name="screens/history" />
        <Stack.Screen name="screens/matching" />
        <Stack.Screen name="screens/ai-assistant" />
        <Stack.Screen name="screens/benchmark" />
        <Stack.Screen name="screens/predictions" />
        <Stack.Screen name="screens/roi" />
        <Stack.Screen name="screens/flash" />
        <Stack.Screen name="screens/ranking" />
        <Stack.Screen name="screens/edit-profile" />
        <Stack.Screen name="screens/public-profile" />
        <Stack.Screen name="screens/packs" />
        <Stack.Screen name="screens/referral" />
        <Stack.Screen name="screens/terms" />
        <Stack.Screen name="screens/privacy" />
        <Stack.Screen name="screens/delete-account" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  useFrameworkReady();
  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
          <ThemeProvider>
            <AuthProvider>
              <AppModeProvider>
                <CartProvider>
                  <StripeProvider
                    publishableKey={STRIPE_PUBLISHABLE_KEY}
                    merchantIdentifier="merchant.app.worldpub"
                    urlScheme="worldpub"
                  >
                    <AppShell />
                  </StripeProvider>
                </CartProvider>
              </AppModeProvider>
            </AuthProvider>
          </ThemeProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}

