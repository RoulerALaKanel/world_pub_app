// Public OAuth client ids of the social networks used for identity verification.
// A network without its id is hidden; with none, the verification step is skipped.
export type SocialPlatform = 'instagram' | 'tiktok' | 'youtube' | 'twitch' | 'snapchat';

export const SOCIAL_CLIENT_IDS: Record<SocialPlatform, string | undefined> = {
  instagram: process.env.EXPO_PUBLIC_INSTAGRAM_CLIENT_ID,
  tiktok:    process.env.EXPO_PUBLIC_TIKTOK_CLIENT_ID,
  youtube:   process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID,
  twitch:    process.env.EXPO_PUBLIC_TWITCH_CLIENT_ID,
  snapchat:  process.env.EXPO_PUBLIC_SNAPCHAT_CLIENT_ID,
};

export const isPlatformConfigured = (platform: SocialPlatform) => {
  const id = SOCIAL_CLIENT_IDS[platform];
  return !!id && !id.startsWith('your_') && id !== '__placeholder__';
};

export const HAS_SOCIAL_VERIFICATION =
  (Object.keys(SOCIAL_CLIENT_IDS) as SocialPlatform[]).some(isPlatformConfigured);
