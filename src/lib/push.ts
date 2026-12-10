// Push notifications (Android and iOS). The web has no push: see push.web.ts.
// A phone registers its Expo push token on sign-in; the server sends one push per row
// added to `notifications` (supabase/functions/send-push).
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { callAction } from './rpc';
import { logger } from './logger';

let currentToken: string | null = null;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

function projectId(): string | undefined {
  return Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

async function readToken(): Promise<string | null> {
  const id = projectId();
  if (!id) return null;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId: id });
  return data;
}

/** Asks for the permission once, then registers this phone for the signed-in user. Never throws. */
export async function registerForPush(): Promise<void> {
  try {
    if (!Device.isDevice) return;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'World Pub',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') {
      const asked = await Notifications.requestPermissionsAsync();
      status = asked.status;
    }
    if (status !== 'granted') return;

    // Fails (and is logged) while Firebase / FCM is not set up for the build: the app keeps working
    const token = await readToken();
    if (!token) return;
    const result = await callAction('register_push_token', { p_token: token, p_platform: Platform.OS });
    if (result.ok) currentToken = token;
  } catch (err) {
    logger.captureError('push_register', err);
  }
}

/** Forgets this phone for the current user. Call it before signing out. Never throws. */
export async function unregisterPush(): Promise<void> {
  try {
    const token = currentToken ?? (await readToken().catch(() => null));
    currentToken = null;
    if (token) await callAction('unregister_push_token', { p_token: token });
  } catch (err) {
    logger.captureError('push_unregister', err);
  }
}
