// CLIENT_BYPASS: Hook entièrement supprimable sans impact sur le reste de l'app.
// Contient 100% de la logique de bypass client. Ne rien mettre ailleurs.

import { FEATURE_FLAGS } from '../config/featureFlags';

interface User {
  role: 'influencer' | 'merchant' | 'client';
}

export const useSkipVerificationForRole = (user: User | null) => {
  if (!FEATURE_FLAGS.CLIENT_SKIP_SOCIAL_VERIFICATION) {
    return { shouldSkipVerification: false };
  }

  if (!user) {
    return { shouldSkipVerification: false };
  }

  // Bypass pour les marques/annonceurs (merchant) et clients
  const shouldSkipVerification = user.role === 'merchant' || user.role === 'client'; // CLIENT_BYPASS

  return { shouldSkipVerification };
};
