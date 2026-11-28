// Web replacement for @stripe/stripe-react-native (native-only).
// metro.config.js resolves the package to this file when platform === 'web'.
import type { ReactNode } from 'react';

import { tr } from '../i18n/tr';
const WEB_UNAVAILABLE = {
  code: 'Failed',
  message: tr('Le paiement Stripe n\'est pas encore disponible sur la version web.'),
};

export function StripeProvider({ children }: { children: ReactNode; [key: string]: unknown }) {
  return <>{children}</>;
}

export function useStripe() {
  return {
    initPaymentSheet: async (_params?: unknown) => ({ error: WEB_UNAVAILABLE }),
    presentPaymentSheet: async (_params?: unknown) => ({ error: WEB_UNAVAILABLE }),
  };
}
