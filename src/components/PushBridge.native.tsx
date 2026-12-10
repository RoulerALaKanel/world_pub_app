// Registers the phone for push once a user is signed in, and opens the right screen
// when a notification is tapped (also when it is the tap that launched the app).
import { useEffect, useRef } from 'react';
import { router } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useAuth } from '../context/AuthContext';
import { registerForPush } from '../lib/push';
import { pushLinkToRoute } from '../lib/pushLinks';

export function PushBridge() {
  const { user } = useAuth();
  const last = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (user?.id) registerForPush();
  }, [user?.id]);

  useEffect(() => {
    if (!user || !last) return;
    const id = last.notification.request.identifier;
    if (handled.current === id) return;
    handled.current = id;
    const route = pushLinkToRoute(last.notification.request.content.data?.link);
    if (route) router.push(route as never);
  }, [user, last]);

  return null;
}
