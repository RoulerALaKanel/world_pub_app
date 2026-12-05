import { tr } from '../i18n/tr';
export type UserRole = 'influencer' | 'merchant';
export type VerificationStatus = 'pending' | 'approved' | 'rejected';
export type InfluencerCategory = 'nano' | 'micro' | 'macro' | 'mega';

export interface PlatformStats {
  followers: number;
  avg_views: number;
  avg_likes: number;
  engagement_rate: number;
}

export type SocialStats = Partial<Record<string, PlatformStats>>;

export interface Profile {
  id: string;
  role: UserRole;
  display_name: string;
  bio: string;
  avatar_url: string;
  location: string;
  niche: string;
  objectives: string[];
  social_links: Record<string, string>;
  social_stats: SocialStats;
  onboarding_completed: boolean;
  verified_badge: boolean;
  is_identity_verified?: boolean;
  /** Set server-side only (SQL editor / service role) */
  is_admin?: boolean;
  followers_count: number;
  total_followers: number;
  total_avg_views: number;
  avg_engagement_rate: number;
  influencer_score: number;
  influencer_category: InfluencerCategory | null;
  platforms_connected: string[];
  stats_last_updated: string | null;
  created_at: string;
  updated_at: string;
}

// ─── Offers & Marketplace ────────────────────────────────────────────────────
export type ServiceType = 'story' | 'post' | 'reel' | 'video' | 'live' | 'mention' | 'visit' | 'review' | 'podcast' | 'collab';
export type CampaignObjective = 'awareness' | 'engagement' | 'sales' | 'followers' | 'ugc';
export type CampaignStatus = 'draft' | 'active' | 'paused' | 'completed';
export type OrderStatus = 'pending' | 'accepted' | 'in_progress' | 'delivered' | 'completed' | 'cancelled';
export type NegotiationType = 'offer' | 'counter_offer' | 'message' | 'accept' | 'decline';

export interface InfluencerService {
  id: string;
  influencer_id: string;
  type: ServiceType;
  title: string;
  description: string;
  price: number;
  delivery_days: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ServicePack {
  id: string;
  influencer_id: string;
  title: string;
  description: string;
  original_price: number;
  pack_price: number;
  service_ids: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Campaign {
  id: string;
  merchant_id: string;
  title: string;
  description: string;
  objective: CampaignObjective;
  budget: number;
  niche_target: string;
  category_target: string;
  status: CampaignStatus;
  deadline: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  service_id?: string;
  pack_id?: string;
  /** Set by checkout_cart / purchase_flash_offer */
  annonce_id?: string;
  flash_offer_id?: string;
  unit_price?: number;
  quantity?: number;
  title: string;
  /** Legacy fields (orders created before 2026-11) */
  price?: number;
  qty?: number;
  type?: string;
  influencer_name?: string;
  influencer_id?: string;
}

/** merchant_id is the buyer, influencer_id the seller (see src/lib/orders.ts) */
export interface Order {
  id: string;
  merchant_id: string;
  influencer_id: string;
  campaign_id: string | null;
  items: OrderItem[];
  total_price: number;
  status: OrderStatus;
  message: string;
  commission_rate: number;
  commission_amount: number;
  /** Buyer service fee, added on top of total_price (0 on orders before 2026-11-27) */
  buyer_fee_rate: number;
  buyer_fee_amount: number;
  source: 'cart' | 'flash' | 'direct';
  flash_offer_id: string | null;
  delivered_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Negotiation {
  id: string;
  order_id: string;
  sender_id: string;
  type: NegotiationType;
  proposed_price: number | null;
  message: string;
  is_read: boolean;
  created_at: string;
}

export const SERVICE_TYPES: Record<ServiceType, { label: string; icon: string; desc: string }> = {
  story: { label: tr('Story'), icon: '📸', desc: tr('Story éphémère 24h') },
  post: { label: tr('Post'), icon: '🖼️', desc: tr('Post permanent au feed') },
  reel: { label: tr('Reel / Short'), icon: '🎬', desc: tr('Vidéo courte format reel') },
  video: { label: tr('Vidéo longue'), icon: '📹', desc: tr('Vidéo YouTube / dédiée') },
  live: { label: tr('Live'), icon: '🔴', desc: tr('Diffusion en direct') },
  mention: { label: tr('Mention'), icon: '📢', desc: tr('Mention dans une publication') },
  visit: { label: tr('Visite lieu'), icon: '📍', desc: tr('Visite et reportage d\'un lieu') },
  review: { label: tr('Review produit'), icon: '⭐', desc: tr('Avis détaillé sur un produit') },
  podcast: { label: tr('Podcast'), icon: '🎙️', desc: tr('Présence en podcast') },
  collab: { label: tr('Collab créative'), icon: '🤝', desc: tr('Collaboration créative sur mesure') },
};

export const CAMPAIGN_OBJECTIVES: Record<CampaignObjective, { label: string; desc: string; color: string; bg: string }> = {
  awareness: { label: tr('Notoriété'), desc: tr('Faire connaître votre marque'), color: '#0284c7', bg: '#e0f2fe' },
  engagement: { label: tr('Engagement'), desc: tr('Générer des interactions'), color: '#7c3aed', bg: '#ede9fe' },
  sales: { label: tr('Ventes'), desc: tr('Augmenter vos conversions'), color: '#16a34a', bg: '#dcfce7' },
  followers: { label: tr('Abonnés'), desc: tr('Gagner de nouveaux abonnés'), color: '#d97706', bg: '#fef3c7' },
  ugc: { label: tr('Contenu UGC'), desc: tr('Obtenir du contenu utilisateur'), color: '#e11d48', bg: '#ffe4e6' },
};

export const ORDER_STATUS_CONFIG: Record<OrderStatus, { label: string; color: string; bg: string }> = {
  pending: { label: tr('En attente'), color: '#d97706', bg: '#fef3c7' },
  accepted: { label: tr('Acceptée'), color: '#0284c7', bg: '#e0f2fe' },
  in_progress: { label: tr('En cours'), color: '#2563eb', bg: '#dbeafe' },
  delivered: { label: tr('Livrée'), color: '#0d9488', bg: '#ccfbf1' },
  completed: { label: tr('Terminée'), color: '#16a34a', bg: '#dcfce7' },
  cancelled: { label: tr('Annulée'), color: '#dc2626', bg: '#fee2e2' },
};

// ─── Messaging & Notifications ───────────────────────────────────────────────
export type NotificationType = 'message' | 'order' | 'offer' | 'accepted' | 'declined' | 'recommendation';

export interface Conversation {
  id: string;
  participant_a: string;
  participant_b: string;
  last_message_at: string;
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string;
  is_read: boolean;
  created_at: string;
}

export interface CollaborationHistory {
  id: string;
  order_id: string | null;
  merchant_id: string;
  influencer_id: string;
  influencer_name: string;
  merchant_name: string;
  total_price: number;
  status: OrderStatus;
  services_summary: string[];
  campaign_id: string | null;
  completed_at: string;
  created_at: string;
}

// ─── Financial ───────────────────────────────────────────────────────────────
export type TransactionType = 'payment' | 'deposit' | 'commission' | 'referral_bonus' | 'withdrawal' | 'refund' | 'escrow_in' | 'escrow_out';
export type TransactionDirection = 'credit' | 'debit';
export type TransactionStatus = 'pending' | 'completed' | 'failed' | 'cancelled';
export type InvoiceStatus = 'draft' | 'issued' | 'paid';

// Kept for backward-compat — use src/lib/commission.ts for all new logic
export const STANDARD_COMMISSION = 0.10;
export const EXCLUSIVE_COMMISSION = 0.05;
export const REFERRAL_BONUS_RATE = 0.05;

export interface Wallet {
  id: string;
  user_id: string;
  balance: number;
  pending_balance: number;
  total_earned: number;
  total_spent: number;
  is_exclusive: boolean;
  active_pack_id: number | null;
  pack_expires_at: string | null;
  pack_auto_renew: boolean;
  referral_code: string;
  referred_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface Transaction {
  id: string;
  user_id: string;
  type: TransactionType;
  direction: TransactionDirection;
  amount: number;
  status: TransactionStatus;
  order_id: string | null;
  invoice_id: string | null;
  description: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  order_id: string | null;
  merchant_id: string;
  influencer_id: string;
  subtotal: number;
  commission_rate: number;
  commission_amount: number;
  buyer_fee_amount: number;
  total: number;
  status: InvoiceStatus;
  /** Parties as they were, frozen when one of them deletes the account */
  merchant_snapshot?: { display_name: string; location: string | null } | null;
  influencer_snapshot?: { display_name: string; location: string | null } | null;
  items: { title: string; price: number; qty: number }[];
  pdf_url: string | null;
  issued_at: string;
  created_at: string;
}

export interface Referral {
  id: string;
  referrer_id: string;
  referred_id: string;
  bonus_rate: number;
  total_bonus_earned: number;
  created_at: string;
}

export const TRANSACTION_CONFIG: Record<TransactionType, { label: string; color: string; icon: string }> = {
  payment: { label: tr('Paiement'), color: '#0284c7', icon: '💳' },
  deposit: { label: tr('Crédit par carte'), color: '#16a34a', icon: '➕' },
  commission: { label: tr('Frais de service'), color: '#ea580c', icon: '🏛️' },
  referral_bonus: { label: tr('Bonus parrainage'), color: '#0d9488', icon: '🎁' },
  withdrawal: { label: tr('Retrait'), color: '#6b7280', icon: '🏦' },
  refund: { label: tr('Remboursement'), color: '#16a34a', icon: '↩️' },
  escrow_in: { label: tr('Séquestre'), color: '#d97706', icon: '🔒' },
  escrow_out: { label: tr('Fin de séquestre'), color: '#65a30d', icon: '🔓' },
};

/** Unknown or legacy transaction types fall back to a neutral entry */
export const transactionConfig = (type: string) =>
  TRANSACTION_CONFIG[type as TransactionType] ?? { label: type, color: '#6b7280', icon: '•' };

// ─── AI & Business ───────────────────────────────────────────────────────────
export type AIContextType = 'pricing' | 'matching' | 'prediction' | 'roi';
export type FlashOfferType = 'pack' | 'service' | 'collaboration';
export type FlashOfferStatus = 'active' | 'sold' | 'expired';

export interface AISession {
  id: string;
  user_id: string;
  context_type: AIContextType;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  created_at: string;
}

export interface CampaignPrediction {
  id: string;
  campaign_id: string;
  merchant_id: string;
  estimated_reach: number;
  estimated_impressions: number;
  estimated_engagement_rate: number;
  estimated_conversions: number;
  estimated_roi_percent: number;
  confidence_score: number;
  assumptions: Record<string, unknown>;
  created_at: string;
}

export interface CampaignROI {
  id: string;
  campaign_id: string;
  merchant_id: string;
  actual_reach: number;
  actual_impressions: number;
  actual_engagement_rate: number;
  actual_conversions: number;
  actual_revenue: number;
  actual_spend: number;
  roi_percent: number;
  performance_vs_prediction: Record<string, unknown>;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface FlashOffer {
  id: string;
  seller_id: string;
  type: FlashOfferType;
  title: string;
  description: string;
  original_price: number;
  flash_price: number;
  valid_until: string;
  status: FlashOfferStatus;
  niche: string;
  tags: string[];
  delivery_days: number;
  views_count: number;
  saves_count: number;
  created_at: string;
}

export const FLASH_OFFER_TYPES: Record<FlashOfferType, { label: string; icon: string; color: string; bg: string }> = {
  pack: { label: tr('Pack'), icon: '📦', color: '#0284c7', bg: '#e0f2fe' },
  service: { label: tr('Service'), icon: '⚡', color: '#d97706', bg: '#fef3c7' },
  collaboration: { label: tr('Collab'), icon: '🤝', color: '#0d9488', bg: '#ccfbf1' },
};

export const NICHES_INFLUENCER = [
  'Mode & Beauté', 'Fitness & Sport', 'Voyage & Aventure', 'Food & Cuisine',
  'Tech & Gaming', 'Art & Créativité', 'Lifestyle', 'Parentalité',
  'Business & Finance', 'Développement personnel', 'Musique', 'Santé & Bien-être',
];

export const NICHES_MERCHANT = [
  'Mode & Accessoires', 'Beauté & Cosmétiques', 'Sport & Outdoor',
  'Alimentation & Boissons', 'Technologie & Électronique', 'Maison & Décoration',
  'Voyages & Tourisme', 'Santé & Pharmacie', 'Livres & Culture',
  'Services B2B', 'Automobile', 'Jeux & Loisirs',
];

export const OBJECTIVES_INFLUENCER = [
  'Monétiser mon audience', 'Développer ma notoriété', 'Obtenir des produits gratuits',
  'Collaborer avec des marques locales', 'Construire un partenariat long terme', 'Diversifier mes revenus',
];

export const OBJECTIVES_MERCHANT = [
  'Augmenter mes ventes', 'Gagner en visibilité', 'Toucher de nouveaux publics',
  'Lancer un nouveau produit', 'Construire ma notoriété de marque', 'Fidéliser mes clients',
];

export const SOCIAL_PLATFORMS = [
  { key: 'instagram', label: tr('Instagram'), placeholder: '@username' },
  { key: 'tiktok', label: tr('TikTok'), placeholder: '@username' },
  { key: 'youtube', label: tr('YouTube'), placeholder: tr('URL de la chaîne') },
  { key: 'twitter', label: tr('X (Twitter)'), placeholder: '@username' },
  { key: 'facebook', label: tr('Facebook'), placeholder: tr('URL de la page') },
  { key: 'linkedin', label: tr('LinkedIn'), placeholder: tr('URL du profil') },
  { key: 'website', label: tr('Site web'), placeholder: 'https://...' },
];

export const STAT_PLATFORMS = [
  { key: 'instagram', label: tr('Instagram'), color: '#E1306C' },
  { key: 'tiktok', label: tr('TikTok'), color: '#010101' },
  { key: 'youtube', label: tr('YouTube'), color: '#FF0000' },
  { key: 'snapchat', label: tr('Snapchat'), color: '#FFFC00' },
  { key: 'twitch', label: tr('Twitch'), color: '#9146FF' },
  { key: 'twitter', label: tr('X (Twitter)'), color: '#000000' },
];

export const CATEGORY_LABELS: Record<InfluencerCategory, { label: string; range: string; color: string; bg: string }> = {
  nano: { label: tr('Nano'), range: '< 10K', color: '#6b7280', bg: '#f3f4f6' },
  micro: { label: tr('Micro'), range: '10K–100K', color: '#0284c7', bg: '#e0f2fe' },
  macro: { label: tr('Macro'), range: '100K–1M', color: '#1d4ed8', bg: '#dbeafe' },
  mega: { label: tr('Méga'), range: '> 1M', color: '#d97706', bg: '#fef3c7' },
};

export type Rarity = 'bronze' | 'silver' | 'gold' | 'elite' | 'legend';

export const RARITY_CONFIG: Record<Rarity, { label: string; minScore: number; color: string; gradient: string[] }> = {
  bronze: { label: tr('Bronze'), minScore: 0, color: '#cd7f32', gradient: ['#3d1f0a', '#8b5a2b'] },
  silver: { label: tr('Argent'), minScore: 25, color: '#a8b8d8', gradient: ['#1a1a2e', '#5a5a7a'] },
  gold: { label: tr('Or'), minScore: 45, color: '#ffd700', gradient: ['#2d1b00', '#c87800'] },
  elite: { label: tr('Élite'), minScore: 65, color: '#b060ff', gradient: ['#0a0a20', '#2a0550'] },
  legend: { label: tr('Légende'), minScore: 82, color: '#ff6020', gradient: ['#1a0505', '#ff2020'] },
};

export function getRarity(score: number): Rarity {
  if (score >= 82) return 'legend';
  if (score >= 65) return 'elite';
  if (score >= 45) return 'gold';
  if (score >= 25) return 'silver';
  return 'bronze';
}

export function computeInfluencerStats(stats: SocialStats) {
  const entries = Object.entries(stats).filter(([, v]) => v && v.followers > 0);
  if (entries.length === 0) return { total_followers: 0, total_avg_views: 0, avg_engagement_rate: 0, influencer_score: 0, influencer_category: null as InfluencerCategory | null, platforms_connected: [] };

  const total_followers = entries.reduce((s, [, v]) => s + (v!.followers || 0), 0);
  const total_avg_views = entries.reduce((s, [, v]) => s + (v!.avg_views || 0), 0);
  const avg_engagement_rate = parseFloat((entries.reduce((s, [, v]) => s + (v!.engagement_rate || 0), 0) / entries.length).toFixed(2));

  const followerScore = Math.min(40, Math.max(0, ((Math.log10(Math.max(total_followers, 1)) - 3) / 4) * 40));
  const engagementScore = Math.min(35, (avg_engagement_rate / 3) * 35);
  const reachRatio = total_followers > 0 ? total_avg_views / total_followers : 0;
  const reachScore = Math.min(25, (reachRatio / 0.5) * 25);
  const influencer_score = Math.round(followerScore + engagementScore + reachScore);

  const influencer_category: InfluencerCategory = total_followers < 10_000 ? 'nano' : total_followers < 100_000 ? 'micro' : total_followers < 1_000_000 ? 'macro' : 'mega';

  return { total_followers, total_avg_views, avg_engagement_rate, influencer_score, influencer_category, platforms_connected: entries.map(([k]) => k) };
}
