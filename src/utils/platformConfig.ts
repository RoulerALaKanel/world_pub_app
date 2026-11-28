export const PLATFORM_CONFIG = {
  instagram: { label: 'Instagram', color: '#E1306C', bgColor: '#E1306C18', borderColor: '#E1306C40' },
  tiktok:    { label: 'TikTok',    color: '#AAAAAA', bgColor: '#33333318', borderColor: '#55555540' },
  youtube:   { label: 'YouTube',   color: '#FF0000', bgColor: '#FF000018', borderColor: '#FF000040' },
  twitch:    { label: 'Twitch',    color: '#9146FF', bgColor: '#9146FF18', borderColor: '#9146FF40' },
  snapchat:  { label: 'Snapchat',  color: '#CCB800', bgColor: '#FFFC0018', borderColor: '#FFFC0040' },
  kick:      { label: 'Kick',      color: '#53FC18', bgColor: '#53FC1818', borderColor: '#53FC1840' },
} as const;

export type Platform = keyof typeof PLATFORM_CONFIG;

export const formatFollowers = (n: number): string => {
  if (n >= 1_000_000) {
    const val = n / 1_000_000;
    return (val % 1 === 0 ? val : val.toFixed(1)) + 'M';
  }
  if (n >= 1_000) {
    const val = n / 1_000;
    return (val % 1 === 0 ? val : val.toFixed(1)) + 'K';
  }
  return n.toString();
};

/**
 * Calcule le total des abonnés sur tous les réseaux liés.
 * Ignore les plateformes non renseignées (null / undefined / 0).
 */
export const computeTotalFollowers = (
  social_accounts: { platform: string; followers: number }[]
): number => {
  if (!social_accounts || social_accounts.length === 0) return 0;
  return social_accounts.reduce((total, account) => {
    return total + (account.followers ?? 0);
  }, 0);
};
