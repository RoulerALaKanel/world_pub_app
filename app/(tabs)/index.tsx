import { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Alert, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput,
  FlatList, ActivityIndicator, Image, RefreshControl,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { supabase } from '../../src/lib/supabase';
import { useCart } from '../../src/context/CartContext';
import { isPurchasable } from '../../src/lib/annonces';
import { useAppMode } from '../../src/context/AppModeContext';
import { useTheme } from '../../src/theme/ThemeContext';
import { useAuth } from '../../src/context/AuthContext';
import { useTransactionsWith } from '../../src/hooks/useTransactionsWith';
import { BrandName } from '../../src/components/BrandName';
import { cachedQuery, debounce } from '../../src/lib/apiClient';
import { cache, CacheTTL } from '../../src/lib/cache';
import { logger } from '../../src/lib/logger';
import { Radius } from '../../src/lib/theme';
import { maskContactInfo } from '../../src/lib/masking';
import {
  Profile, InfluencerService,
  SERVICE_TYPES, ServiceType,
} from '../../src/lib/database.types';
import { Search, ShoppingCart, Bell, Check, Plus, Star, Zap, TrendingUp } from 'lucide-react-native';
import { SEED_INFLUENCERS, SEED_SERVICES } from '../../src/data/seedData';
import { SHOW_DEMO_DATA, demo } from '../../src/lib/demoData';
import { useAllBrands } from '../../src/hooks/useAllBrands';
import { ModeSwitcher } from '../../components/ModeSwitcher';

import { Avatar } from '../../src/components/Avatar';
import { useBlockedIds } from '../../src/lib/safety';
import { tr } from '../../src/i18n/tr';
interface BrandWithAnnonces extends Profile { annonces: Annonce[] }

interface InfluencerCard extends Profile { services: InfluencerService[]; annonces: Annonce[] }

interface Annonce {
  id: string;
  user_id: string;
  title: string;
  category: string;
  price: number;
  price_type: string;
}

const PAGE_SIZE = 20;

const PROFILE_CATEGORIES = [
  { key: 'restauration', label: tr('Restauration'),    emoji: '🍽️' },
  { key: 'beaute',       label: tr('Soins & Beauté'),  emoji: '💄' },
  { key: 'fitness',      label: tr('Fitness & Sports'), emoji: '💪' },
  { key: 'technologie',  label: tr('Technologie'),     emoji: '💻' },
  { key: 'createur',     label: tr('Créateur'),        emoji: '🎨' },
];

const SEED_FEATURED = [
  { id: 'f1', display_name: tr('Sophie M.'), avatar_url: 'https://images.pexels.com/photos/1239291/pexels-photo-1239291.jpeg?w=200', verified_badge: true, average_rating: 4.9, review_count: 312, total_followers: 890000, bio: tr('Lifestyle & Mode') },
  { id: 'f2', display_name: tr('Lucas B.'), avatar_url: 'https://images.pexels.com/photos/2379004/pexels-photo-2379004.jpeg?w=200', verified_badge: true, average_rating: 4.8, review_count: 198, total_followers: 1200000, bio: tr('Tech & Gaming') },
  { id: 'f3', display_name: tr('Emma R.'), avatar_url: 'https://images.pexels.com/photos/1181686/pexels-photo-1181686.jpeg?w=200', verified_badge: true, average_rating: 4.7, review_count: 254, total_followers: 560000, bio: tr('Fitness & Nutrition') },
  { id: 'f4', display_name: tr('Hugo T.'), avatar_url: 'https://images.pexels.com/photos/3769021/pexels-photo-3769021.jpeg?w=200', verified_badge: false, average_rating: 4.6, review_count: 87, total_followers: 340000, bio: tr('Food & Voyages') },
  { id: 'f5', display_name: tr('Léa C.'), avatar_url: 'https://images.pexels.com/photos/1587009/pexels-photo-1587009.jpeg?w=200', verified_badge: true, average_rating: 4.9, review_count: 421, total_followers: 2100000, bio: tr('Beauté & Skincare') },
];

const SEED_CATEGORIES: Record<string, any[]> = {
  restauration: [
    { id: 'r1', display_name: tr('Chef Marco'), avatar_url: 'https://images.pexels.com/photos/3814446/pexels-photo-3814446.jpeg?w=200', verified_badge: true, average_rating: 4.8, review_count: 142, total_followers: 320000, bio: tr('Chef étoilé & food lover'), category: 'instagram,tiktok' },
    { id: 'r2', display_name: tr('Julie Gourmande'), avatar_url: 'https://images.pexels.com/photos/3756879/pexels-photo-3756879.jpeg?w=200', verified_badge: false, average_rating: 4.6, review_count: 89, total_followers: 180000, bio: tr('Recettes & restaurants Paris'), category: 'instagram,youtube' },
    { id: 'r3', display_name: tr('Antoine Food'), avatar_url: 'https://images.pexels.com/photos/2182970/pexels-photo-2182970.jpeg?w=200', verified_badge: true, average_rating: 4.7, review_count: 203, total_followers: 510000, bio: tr('Street food & gastronomie'), category: 'tiktok,instagram' },
    { id: 'r4', display_name: tr('Marie Pâtissière'), avatar_url: 'https://images.pexels.com/photos/3992656/pexels-photo-3992656.jpeg?w=200', verified_badge: false, average_rating: 4.5, review_count: 67, total_followers: 95000, bio: tr('Pâtisserie & desserts'), category: 'instagram' },
  ],
  beaute: [
    { id: 'b1', display_name: tr('Clara Beauty'), avatar_url: 'https://images.pexels.com/photos/3762800/pexels-photo-3762800.jpeg?w=200', verified_badge: true, average_rating: 4.9, review_count: 387, total_followers: 780000, bio: tr('Skincare routines & makeup'), category: 'instagram,youtube,tiktok' },
    { id: 'b2', display_name: tr('Nina Glam'), avatar_url: 'https://images.pexels.com/photos/2613260/pexels-photo-2613260.jpeg?w=200', verified_badge: true, average_rating: 4.7, review_count: 215, total_followers: 450000, bio: tr('Maquillage & tutoriels'), category: 'tiktok,instagram' },
    { id: 'b3', display_name: tr('Sara Skin'), avatar_url: 'https://images.pexels.com/photos/1520760/pexels-photo-1520760.jpeg?w=200', verified_badge: false, average_rating: 4.6, review_count: 132, total_followers: 220000, bio: tr('Soins naturels & bio'), category: 'instagram,youtube' },
    { id: 'b4', display_name: tr('Yasmine Make'), avatar_url: 'https://images.pexels.com/photos/1181519/pexels-photo-1181519.jpeg?w=200', verified_badge: true, average_rating: 4.8, review_count: 298, total_followers: 620000, bio: tr('Beauté inclusive & conseil'), category: 'instagram,tiktok' },
  ],
  fitness: [
    { id: 'fi1', display_name: tr('Coach Alex'), avatar_url: 'https://images.pexels.com/photos/1552242/pexels-photo-1552242.jpeg?w=200', verified_badge: true, average_rating: 4.9, review_count: 456, total_followers: 1400000, bio: tr('Coach sportif certifié'), category: 'instagram,youtube,tiktok' },
    { id: 'fi2', display_name: tr('Lucie Run'), avatar_url: 'https://images.pexels.com/photos/3768916/pexels-photo-3768916.jpeg?w=200', verified_badge: false, average_rating: 4.6, review_count: 98, total_followers: 230000, bio: tr('Running & nutrition sport'), category: 'instagram,tiktok' },
    { id: 'fi3', display_name: tr('Maxime Fit'), avatar_url: 'https://images.pexels.com/photos/1681010/pexels-photo-1681010.jpeg?w=200', verified_badge: true, average_rating: 4.7, review_count: 187, total_followers: 580000, bio: tr('Musculation & bien-être'), category: 'instagram,youtube' },
    { id: 'fi4', display_name: tr('Yoga with Léa'), avatar_url: 'https://images.pexels.com/photos/3822356/pexels-photo-3822356.jpeg?w=200', verified_badge: false, average_rating: 4.8, review_count: 321, total_followers: 870000, bio: tr('Yoga & méditation'), category: 'instagram,youtube,tiktok' },
  ],
  technologie: [
    { id: 't1', display_name: tr('TechByKev'), avatar_url: 'https://images.pexels.com/photos/2379004/pexels-photo-2379004.jpeg?w=200', verified_badge: true, average_rating: 4.8, review_count: 543, total_followers: 2300000, bio: tr('Tests & reviews high-tech'), category: 'youtube,tiktok,instagram' },
    { id: 't2', display_name: tr('Pierre Dev'), avatar_url: 'https://images.pexels.com/photos/3778876/pexels-photo-3778876.jpeg?w=200', verified_badge: false, average_rating: 4.5, review_count: 76, total_followers: 145000, bio: tr('Dev & startups'), category: 'twitter,youtube' },
    { id: 't3', display_name: tr('IA & Demain'), avatar_url: 'https://images.pexels.com/photos/4050315/pexels-photo-4050315.jpeg?w=200', verified_badge: true, average_rating: 4.7, review_count: 234, total_followers: 690000, bio: tr('Intelligence artificielle'), category: 'youtube,instagram' },
    { id: 't4', display_name: tr('Gaming Seb'), avatar_url: 'https://images.pexels.com/photos/3945683/pexels-photo-3945683.jpeg?w=200', verified_badge: true, average_rating: 4.9, review_count: 891, total_followers: 3100000, bio: tr('Gaming & esport'), category: 'twitch,youtube,tiktok' },
  ],
  createur: [
    { id: 'c1', display_name: tr('Camille Art'), avatar_url: 'https://images.pexels.com/photos/1181690/pexels-photo-1181690.jpeg?w=200', verified_badge: false, average_rating: 4.7, review_count: 112, total_followers: 310000, bio: tr('Art digital & illustrations'), category: 'instagram,tiktok' },
    { id: 'c2', display_name: tr('Tristan Vlogs'), avatar_url: 'https://images.pexels.com/photos/3184611/pexels-photo-3184611.jpeg?w=200', verified_badge: true, average_rating: 4.8, review_count: 267, total_followers: 960000, bio: tr('Vlogs & lifestyle créatif'), category: 'youtube,instagram,tiktok' },
    { id: 'c3', display_name: tr('Manon Photo'), avatar_url: 'https://images.pexels.com/photos/3756679/pexels-photo-3756679.jpeg?w=200', verified_badge: false, average_rating: 4.6, review_count: 88, total_followers: 195000, bio: tr('Photographie & voyage'), category: 'instagram' },
    { id: 'c4', display_name: tr('Robin Music'), avatar_url: 'https://images.pexels.com/photos/3756869/pexels-photo-3756869.jpeg?w=200', verified_badge: true, average_rating: 4.9, review_count: 432, total_followers: 1700000, bio: tr('Musique & production'), category: 'youtube,instagram,tiktok' },
  ],
};

const SEED_FEATURED_BRANDS = [
  { id: 'mf1', display_name: tr('Maison Dorée'), avatar_url: 'https://images.pexels.com/photos/1055691/pexels-photo-1055691.jpeg?w=200', verified_badge: true, average_rating: 4.8, review_count: 38, bio: tr('Enseigne premium — restauration haut de gamme'), category: 'instagram,facebook' },
  { id: 'mf2', display_name: tr('BioGlow Lab'), avatar_url: 'https://images.pexels.com/photos/3685530/pexels-photo-3685530.jpeg?w=200', verified_badge: true, average_rating: 4.7, review_count: 62, bio: tr('Cosmétiques bio & naturels'), category: 'instagram,tiktok' },
  { id: 'mf3', display_name: tr('SportZone'), avatar_url: 'https://images.pexels.com/photos/3761089/pexels-photo-3761089.jpeg?w=200', verified_badge: false, average_rating: 4.6, review_count: 29, bio: tr('Équipements sport & fitness'), category: 'instagram,youtube' },
  { id: 'mf4', display_name: tr('TechVision FR'), avatar_url: 'https://images.pexels.com/photos/3861969/pexels-photo-3861969.jpeg?w=200', verified_badge: true, average_rating: 4.9, review_count: 71, bio: tr('Innovation tech & gadgets'), category: 'youtube,instagram,tiktok' },
  { id: 'mf5', display_name: tr('Lumière Paris'), avatar_url: 'https://images.pexels.com/photos/3762800/pexels-photo-3762800.jpeg?w=200', verified_badge: true, average_rating: 4.8, review_count: 54, bio: tr('Cosmétiques premium & luxe'), category: 'instagram,youtube,tiktok' },
];

const SEED_BRAND_CATEGORIES: Record<string, any[]> = {
  restauration: [
    { id: 'mr1', display_name: tr('Le Bistrot Moderne'), avatar_url: 'https://images.pexels.com/photos/1640777/pexels-photo-1640777.jpeg?w=200', verified_badge: true, average_rating: 4.7, review_count: 24, bio: tr('Restaurant & traiteur Paris'), category: 'instagram,facebook' },
    { id: 'mr2', display_name: tr('FoodFactory'), avatar_url: 'https://images.pexels.com/photos/1640772/pexels-photo-1640772.jpeg?w=200', verified_badge: false, average_rating: 4.5, review_count: 18, bio: tr('Livraison meals healthy'), category: 'instagram,tiktok' },
    { id: 'mr3', display_name: tr('Saveurs du Monde'), avatar_url: 'https://images.pexels.com/photos/958545/pexels-photo-958545.jpeg?w=200', verified_badge: true, average_rating: 4.8, review_count: 41, bio: tr('Épicerie fine & produits locaux'), category: 'instagram,facebook' },
    { id: 'mr4', display_name: tr('Café Origines'), avatar_url: 'https://images.pexels.com/photos/302899/pexels-photo-302899.jpeg?w=200', verified_badge: false, average_rating: 4.6, review_count: 33, bio: tr('Torréfacteur artisanal'), category: 'instagram' },
  ],
  beaute: [
    { id: 'mb1', display_name: tr('Lumière Cosmetics'), avatar_url: 'https://images.pexels.com/photos/3685530/pexels-photo-3685530.jpeg?w=200', verified_badge: true, average_rating: 4.8, review_count: 56, bio: tr('Maquillage premium inclusif'), category: 'instagram,tiktok,youtube' },
    { id: 'mb2', display_name: tr('Pure Nature Lab'), avatar_url: 'https://images.pexels.com/photos/3762879/pexels-photo-3762879.jpeg?w=200', verified_badge: false, average_rating: 4.6, review_count: 29, bio: tr('Soins bio certifiés COSMOS'), category: 'instagram,facebook' },
    { id: 'mb3', display_name: tr('Salon Éclat'), avatar_url: 'https://images.pexels.com/photos/3993449/pexels-photo-3993449.jpeg?w=200', verified_badge: true, average_rating: 4.7, review_count: 48, bio: tr('Réseau de salons de beauté'), category: 'instagram,tiktok' },
    { id: 'mb4', display_name: tr('DermaBoost'), avatar_url: 'https://images.pexels.com/photos/3762800/pexels-photo-3762800.jpeg?w=200', verified_badge: true, average_rating: 4.9, review_count: 72, bio: tr('Soins dermatologiques innovants'), category: 'instagram,youtube' },
  ],
  fitness: [
    { id: 'mfi1', display_name: tr('IronGym France'), avatar_url: 'https://images.pexels.com/photos/3761089/pexels-photo-3761089.jpeg?w=200', verified_badge: true, average_rating: 4.7, review_count: 31, bio: tr('Chaîne de salles de sport'), category: 'instagram,youtube,tiktok' },
    { id: 'mfi2', display_name: tr('NutriLab Pro'), avatar_url: 'https://images.pexels.com/photos/3621104/pexels-photo-3621104.jpeg?w=200', verified_badge: false, average_rating: 4.5, review_count: 22, bio: tr('Compléments alimentaires sportifs'), category: 'instagram,facebook' },
    { id: 'mfi3', display_name: tr('ActiveWear Paris'), avatar_url: 'https://images.pexels.com/photos/3622614/pexels-photo-3622614.jpeg?w=200', verified_badge: true, average_rating: 4.8, review_count: 44, bio: tr('Vêtements sport & lifestyle'), category: 'instagram,tiktok' },
    { id: 'mfi4', display_name: tr('WellBeing Studio'), avatar_url: 'https://images.pexels.com/photos/3822356/pexels-photo-3822356.jpeg?w=200', verified_badge: false, average_rating: 4.6, review_count: 19, bio: tr('Studio yoga & méditation'), category: 'instagram,facebook' },
  ],
  technologie: [
    { id: 'mt1', display_name: tr('TechVision FR'), avatar_url: 'https://images.pexels.com/photos/3861969/pexels-photo-3861969.jpeg?w=200', verified_badge: true, average_rating: 4.9, review_count: 68, bio: tr('Smartphones & accessoires'), category: 'youtube,instagram,tiktok' },
    { id: 'mt2', display_name: tr('StartupLab'), avatar_url: 'https://images.pexels.com/photos/3183150/pexels-photo-3183150.jpeg?w=200', verified_badge: false, average_rating: 4.5, review_count: 15, bio: tr('Solutions SaaS pour entreprises'), category: 'instagram,youtube' },
    { id: 'mt3', display_name: tr('GadgetZone'), avatar_url: 'https://images.pexels.com/photos/1029757/pexels-photo-1029757.jpeg?w=200', verified_badge: true, average_rating: 4.7, review_count: 52, bio: tr('Gadgets high-tech & gaming'), category: 'youtube,tiktok,instagram' },
    { id: 'mt4', display_name: tr('SmartHome Pro'), avatar_url: 'https://images.pexels.com/photos/3761089/pexels-photo-3761089.jpeg?w=200', verified_badge: false, average_rating: 4.6, review_count: 28, bio: tr('Domotique & maison connectée'), category: 'youtube,instagram' },
  ],
  createur: [
    { id: 'mc1', display_name: tr('Studio Créatif'), avatar_url: 'https://images.pexels.com/photos/3184291/pexels-photo-3184291.jpeg?w=200', verified_badge: true, average_rating: 4.8, review_count: 37, bio: tr('Agence de production digitale'), category: 'instagram,youtube' },
    { id: 'mc2', display_name: tr('PrintArt Studio'), avatar_url: 'https://images.pexels.com/photos/3782235/pexels-photo-3782235.jpeg?w=200', verified_badge: false, average_rating: 4.6, review_count: 21, bio: tr('Impression & design graphique'), category: 'instagram,facebook' },
    { id: 'mc3', display_name: tr('Melody Records'), avatar_url: 'https://images.pexels.com/photos/1626481/pexels-photo-1626481.jpeg?w=200', verified_badge: true, average_rating: 4.7, review_count: 45, bio: tr('Label musical indépendant'), category: 'instagram,youtube,tiktok' },
    { id: 'mc4', display_name: tr('Visual Agency'), avatar_url: 'https://images.pexels.com/photos/3184338/pexels-photo-3184338.jpeg?w=200', verified_badge: false, average_rating: 4.5, review_count: 16, bio: tr('Branding & identité visuelle'), category: 'instagram,facebook' },
  ],
};

const SERVICE_THUMBNAILS: Record<ServiceType, string> = {
  story:   'https://images.pexels.com/photos/6804604/pexels-photo-6804604.jpeg?w=400',
  post:    'https://images.pexels.com/photos/3178818/pexels-photo-3178818.jpeg?w=400',
  reel:    'https://images.pexels.com/photos/7262387/pexels-photo-7262387.jpeg?w=400',
  video:   'https://images.pexels.com/photos/3379934/pexels-photo-3379934.jpeg?w=400',
  live:    'https://images.pexels.com/photos/4350116/pexels-photo-4350116.jpeg?w=400',
  mention: 'https://images.pexels.com/photos/6804078/pexels-photo-6804078.jpeg?w=400',
  visit:   'https://images.pexels.com/photos/5632390/pexels-photo-5632390.jpeg?w=400',
  review:  'https://images.pexels.com/photos/7413894/pexels-photo-7413894.jpeg?w=400',
  podcast: 'https://images.pexels.com/photos/3756766/pexels-photo-3756766.jpeg?w=400',
  collab:  'https://images.pexels.com/photos/3184436/pexels-photo-3184436.jpeg?w=400',
};

function seedToInfluencerCards(niche: string): InfluencerCard[] {
  if (!SHOW_DEMO_DATA) return [];
  const infs = niche
    ? SEED_INFLUENCERS.filter(i => i.niche.toLowerCase().includes(niche.toLowerCase()))
    : SEED_INFLUENCERS;
  return infs.map(inf => ({
    id: inf.id,
    role: 'influencer' as const,
    display_name: inf.name,
    bio: inf.bio,
    avatar_url: inf.avatar,
    location: inf.location,
    niche: inf.niche,
    objectives: [],
    social_links: {},
    social_stats: {},
    onboarding_completed: true,
    verified_badge: inf.is_verified,
    followers_count: inf.followers_raw,
    total_followers: inf.followers_raw,
    total_avg_views: 0,
    avg_engagement_rate: 0,
    influencer_score: Math.round(inf.rating * 20),
    influencer_category: null,
    platforms_connected: [inf.verified_platform],
    stats_last_updated: null,
    created_at: inf.joined_at,
    updated_at: inf.joined_at,
    is_identity_verified: inf.is_verified,
    verified_platform: inf.verified_platform,
    services: SEED_SERVICES
      .filter(s => s.influencer_id === inf.id)
      .map(s => ({
        id: s.id,
        influencer_id: inf.id,
        type: s.type as ServiceType,
        title: s.title,
        description: s.description,
        price: s.price * 100,
        delivery_days: s.delivery_days,
        is_active: true,
        created_at: inf.joined_at,
        updated_at: inf.joined_at,
      })),
    annonces: [],
  } as unknown as InfluencerCard));
}

async function loadPage(page: number, niche: string): Promise<InfluencerCard[]> {
  return cachedQuery(async () => {
    let q = supabase
      .from('profiles')
      .select('*')
      .eq('role', 'influencer')
      .eq('onboarding_completed', true)
      .order('influencer_score', { ascending: false })
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
    if (niche) q = q.ilike('niche', `%${niche}%`);
    const { data: profiles, error } = await q;
    if (error) throw error;
    if (!profiles?.length) return page === 0 ? seedToInfluencerCards(niche) : [];
    const ids = profiles.map(p => p.id);
    const { data: services, error: svcErr } = await supabase
      .from('influencer_services')
      .select('*')
      .in('influencer_id', ids)
      .eq('is_active', true);
    if (svcErr) throw svcErr;
    const { data: annoncesData } = await supabase
      .from('annonces')
      .select('id, user_id, title, category, price, price_type, image_url')
      .in('user_id', ids)
      .eq('status', 'active');
    const svcMap: Record<string, InfluencerService[]> = {};
    (services || []).forEach(s => { (svcMap[s.influencer_id] ??= []).push(s); });
    const annonceMap: Record<string, Annonce[]> = {};
    (annoncesData || []).forEach((a: any) => { (annonceMap[a.user_id] ??= []).push(a); });
    return profiles.map(p => ({ ...p, services: svcMap[p.id] || [], annonces: annonceMap[p.id] || [] }));
  }, { cacheKey: `home:page:${page}:niche:${niche}`, cacheTTL: CacheTTL.LONG });
}

const NETWORK_COLORS: Record<string, string> = {
  instagram: '#E1306C',
  tiktok:    '#010101',
  youtube:   '#FF0000',
  twitch:    '#9146FF',
  snapchat:  '#FFFC00',
  twitter:   '#1DA1F2',
  facebook:  '#1877F2',
};
const NETWORK_KEYS = Object.keys(NETWORK_COLORS);

function formatFollowerCount(n: number): string | null {
  if (!n) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}

function ProfileCard({ profile, colors, onPress }: {
  profile: any;
  colors: any;
  onPress: () => void;
}) {
  const isBlocked = useBlockedIds().has(profile.id);
  const initials = (profile.display_name ?? 'WP').slice(0, 2).toUpperCase();

  const networks: string[] = profile.networks
    ? profile.networks.split(',').filter(Boolean)
    : profile.category
      ? profile.category.split(',').filter((c: string) => NETWORK_KEYS.includes(c))
      : Array.isArray(profile.platforms_connected)
        ? profile.platforms_connected.filter((c: string) => NETWORK_KEYS.includes(c))
        : [];

  const avgRating: number = profile.average_rating ?? 0;
  const reviewCount: number = profile.review_count ?? 0;
  const totalFollowers: number = profile.total_followers ?? profile.followers_count ?? 0;
  const formattedFollowers = formatFollowerCount(totalFollowers);

  if (isBlocked) return null;

  return (
    <TouchableOpacity
      style={[styles.profileCard, {
        backgroundColor: colors.bgCard,
        borderColor: colors.border,
        shadowColor: colors.primary,
      }]}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <View style={styles.profileCardHeader}>
        <View style={[styles.profileAvatarWrap, { borderColor: colors.primary + '40' }]}>
          {profile.avatar_url ? (
            <Image source={{ uri: profile.avatar_url }} style={styles.profileAvatarImg} resizeMode="cover" />
          ) : (
            <View style={[styles.profileAvatarFallback, { backgroundColor: colors.primaryLight }]}>
              <Text style={[styles.profileAvatarInitials, { color: colors.primary }]}>{initials}</Text>
            </View>
          )}
          {profile.verified_badge && (
            <View style={[styles.profileVerifiedBadge, { backgroundColor: colors.primary, borderColor: colors.bgCard }]}>
              <Text style={styles.profileVerifiedIcon}>✓</Text>
            </View>
          )}
        </View>
        {avgRating > 0 && (
          <View style={[styles.profileRatingBadge, { backgroundColor: colors.bgElevated, borderColor: colors.border }]}>
            <Text style={styles.profileRatingStar}>★</Text>
            <Text style={[styles.profileRatingValue, { color: colors.textPrimary }]}>{avgRating.toFixed(1)}</Text>
            {reviewCount > 0 && (
              <Text style={[styles.profileRatingCount, { color: colors.textMuted }]}>({reviewCount})</Text>
            )}
          </View>
        )}
      </View>

      <Text style={[styles.profileCardName, { color: colors.textPrimary }]} numberOfLines={1}>
        {profile.display_name}
      </Text>
      {(profile.bio || profile.niche) ? (
        <Text style={[styles.profileCardBio, { color: colors.textSecondary }]} numberOfLines={1}>
          {profile.bio || profile.niche}
        </Text>
      ) : null}

      {networks.length > 0 && (
        <View style={styles.profileNetworksRow}>
          {networks.slice(0, 3).map(net => (
            <View
              key={net}
              style={[styles.profileNetworkPill, {
                backgroundColor: (NETWORK_COLORS[net] ?? colors.primary) + '18',
                borderColor: (NETWORK_COLORS[net] ?? colors.primary) + '40',
              }]}
            >
              <View style={[styles.profileNetworkDot, { backgroundColor: NETWORK_COLORS[net] ?? colors.primary }]} />
              <Text style={[styles.profileNetworkLabel, { color: NETWORK_COLORS[net] ?? colors.primary }]}>
                {net.charAt(0).toUpperCase() + net.slice(1)}
              </Text>
            </View>
          ))}
          {networks.length > 3 && (
            <Text style={[styles.profileNetworksMore, { color: colors.textMuted }]}>+{networks.length - 3}</Text>
          )}
        </View>
      )}

      <View style={[styles.profileCardDivider, { backgroundColor: colors.border }]} />

      <View style={styles.profileCardFooter}>
        {formattedFollowers ? (
          <View style={styles.profileFollowersWrap}>
            <Text style={[styles.profileFollowersCount, { color: colors.textPrimary }]}>{formattedFollowers}</Text>
            <Text style={[styles.profileFollowersLabel, { color: colors.textMuted }]}>{tr('abonnés')}</Text>
          </View>
        ) : (
          <View style={{ flex: 1 }} />
        )}
        <TouchableOpacity style={[styles.profileViewBtn, { backgroundColor: colors.primary }]} onPress={onPress}>
          <Text style={[styles.profileViewBtnText, { color: colors.bg }]}>{tr('Voir')}</Text>
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

export default function HomeScreen() {
  const blockedIds = useBlockedIds();
  const allBrands = useAllBrands();
  const { addItem, addToCart, isInCart, totalCount: count } = useCart();
  const { isInfluencerMode } = useAppMode();
  const { theme, isDark } = useTheme();
  const { profile } = useAuth();
  const { transactedWith } = useTransactionsWith();
  const currentUserRole = profile?.role ?? 'influencer';
  const colors = {
    bgCard: theme.surface,
    primary: theme.accent,
    primaryLight: theme.accentLight,
    bg: theme.background,
    bgElevated: theme.surfaceSecondary,
    border: theme.border,
    textPrimary: theme.textPrimary,
    textSecondary: theme.textSecondary,
    textMuted: theme.textMuted,
  };
  const [influencers, setInfluencers] = useState<InfluencerCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [search, setSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNiche, setSelectedNiche] = useState('');
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [featuredProfiles, setFeaturedProfiles] = useState<any[]>([]);
  const [categoryProfiles, setCategoryProfiles] = useState<Record<string, any[]>>({});
  const [featuredBrands, setFeaturedBrands] = useState<any[]>([]);
  const [categoryBrands, setCategoryBrands] = useState<Record<string, any[]>>({});
  const pageRef = useRef(0);

  const debouncedSearch = useCallback(debounce((v: string) => setSearchQuery(v), 350), []);

  const loadInfluencers = useCallback(async (page: number, niche: string, reset: boolean) => {
    try {
      if (reset && !refreshing) setLoading(true);
      else if (!reset) setLoadingMore(true);
      setError(null);
      const rows = await loadPage(page, niche);
      setHasMore(rows.length === PAGE_SIZE);
      setInfluencers(prev => (reset ? rows : [...prev, ...rows]));
      pageRef.current = page;
    } catch (err) {
      logger.captureError('home_load', err);
      if (reset) setInfluencers(seedToInfluencerCards(niche));
      setError(tr('Impossible de charger les services.'));
    } finally {
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    }
  }, [refreshing]);

  useEffect(() => {
    cache.invalidatePrefix('home:page:');
    loadInfluencers(0, selectedNiche, true);
  }, [selectedNiche]);

  useEffect(() => {
    let cancelled = false;
    async function loadFeatured() {
      try {
        const { data } = await supabase
          .from('featured_boosts')
          .select(`bid_amount, profile:profiles!featured_boosts_user_id_fkey(id, display_name, avatar_url, verified_badge, average_rating, review_count, total_followers, bio)`)
          .eq('is_active', true)
          .eq('type', 'profile')
          .gt('ends_at', new Date().toISOString())
          .order('bid_amount', { ascending: false })
          .limit(10);
        const profiles = (data ?? []).map((f: any) => f.profile).filter(Boolean);
        if (!cancelled) setFeaturedProfiles(profiles.length > 0 ? profiles : demo(SEED_FEATURED));
      } catch (err) {
        logger.captureError('home_featured', err);
        if (!cancelled) setFeaturedProfiles(demo(SEED_FEATURED));
      }
    }
    loadFeatured();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadCategories() {
      const results: Record<string, any[]> = {};
      for (const cat of PROFILE_CATEGORIES) {
        try {
          const { data } = await supabase
            .from('profiles')
            .select('id, display_name, avatar_url, verified_badge, average_rating, review_count, total_followers, category, bio')
            .eq('onboarding_completed', true)
            .ilike('category', `%${cat.key}%`)
            .order('average_rating', { ascending: false })
            .limit(8);
          results[cat.key] = (data && data.length > 0) ? data : demo(SEED_CATEGORIES[cat.key]);
        } catch (err) {
          logger.captureError(`home_category_${cat.key}`, err);
          results[cat.key] = demo(SEED_CATEGORIES[cat.key]);
        }
      }
      if (!cancelled) setCategoryProfiles(results);
    }
    loadCategories();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadBrandFeatured() {
      try {
        const { data } = await supabase
          .from('featured_boosts')
          .select(`bid_amount, profile:profiles!featured_boosts_user_id_fkey(id, display_name, avatar_url, verified_badge, average_rating, review_count, bio, category, role)`)
          .eq('is_active', true)
          .eq('type', 'campaign')
          .gt('ends_at', new Date().toISOString())
          .order('bid_amount', { ascending: false })
          .limit(10);
        const profiles = (data ?? []).map((f: any) => f.profile).filter((p: any) => p?.role === 'merchant');
        if (!cancelled) setFeaturedBrands(profiles.length > 0 ? profiles : demo(SEED_FEATURED_BRANDS));
      } catch (err) {
        logger.captureError('home_brand_featured', err);
        if (!cancelled) setFeaturedBrands(demo(SEED_FEATURED_BRANDS));
      }
    }
    loadBrandFeatured();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadBrandCategories() {
      const results: Record<string, any[]> = {};
      for (const cat of PROFILE_CATEGORIES) {
        try {
          const { data } = await supabase
            .from('profiles')
            .select('id, display_name, avatar_url, verified_badge, average_rating, review_count, bio, category, niche')
            .eq('role', 'merchant')
            .eq('onboarding_completed', true)
            .ilike('category', `%${cat.key}%`)
            .order('average_rating', { ascending: false })
            .limit(8);
          results[cat.key] = (data && data.length > 0) ? data : demo(SEED_BRAND_CATEGORIES[cat.key]);
        } catch (err) {
          logger.captureError(`home_brand_category_${cat.key}`, err);
          results[cat.key] = demo(SEED_BRAND_CATEGORIES[cat.key]);
        }
      }
      if (!cancelled) setCategoryBrands(results);
    }
    loadBrandCategories();
    return () => { cancelled = true; };
  }, []);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    cache.invalidatePrefix('home:page:');
    loadInfluencers(0, selectedNiche, true);
  }, [selectedNiche]);

  const maskBrandProfile = (b: any) => {
    const shouldMask = currentUserRole === 'influencer' && !transactedWith.has(b.id);
    return {
      ...b,
      display_name: shouldMask ? maskContactInfo(b.display_name ?? '') : b.display_name,
      bio: shouldMask ? maskContactInfo(b.bio ?? '') : b.bio,
    };
  };

  const shownBrands = allBrands
    .map(maskBrandProfile)
    .filter(b => !blockedIds.has(b.id) &&
      (!searchQuery || `${b.display_name ?? ''} ${b.niche ?? ''}`.toLowerCase().includes(searchQuery.toLowerCase())));

  const filtered = influencers.filter(inf => {
    if (blockedIds.has(inf.id)) return false;
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return inf.display_name?.toLowerCase().includes(q) || inf.niche?.toLowerCase().includes(q);
  });

  // `forSale`: an announcement with a fixed price, the only thing checkout can charge
  const allServices: (InfluencerService & { profile: InfluencerCard; isTop: boolean; forSale?: boolean; imageUrl?: string | null })[] = [];
  filtered.forEach((inf, idx) => {
    inf.services.forEach(svc => {
      allServices.push({ ...svc, profile: inf, isTop: idx < 3 });
    });
    inf.annonces.filter(isPurchasable).forEach(a => {
      allServices.push({
        id: a.id, influencer_id: inf.id, title: a.title, price: a.price, profile: inf, isTop: idx < 3,
        forSale: true, imageUrl: (a as { image_url?: string | null }).image_url,
      } as typeof allServices[0]);
    });
  });

  const renderServiceCard = ({ item: svc, index }: { item: typeof allServices[0]; index: number }) => {
    const st = SERVICE_TYPES[svc.type];
    const added = svc.forSale ? isInCart(svc.id) : addedIds.has(svc.id);
    const thumb = svc.forSale ? svc.imageUrl : SERVICE_THUMBNAILS[svc.type];
    const inf = svc.profile;
    const reviews: number = (inf as any).review_count ?? 0;
    const rating = reviews > 0 ? Number((inf as any).average_rating).toFixed(1) : tr('Nouveau');
    const isHot = svc.isTop && index % 3 === 0;
    const isStar = svc.isTop && index % 3 === 1;

    return (
      <View style={[styles.serviceCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <View style={[styles.thumbContainer, { backgroundColor: theme.surfaceSecondary }]}>
          {thumb ? <Image source={{ uri: thumb }} style={styles.thumb} resizeMode="cover" /> : null}
          <View style={[styles.catBadgeTopRight, { backgroundColor: theme.accent }]}>
            <Text style={styles.catBadgeTopRightText}>{svc.forSale ? tr('Service') : st?.label || svc.type}</Text>
          </View>
          {isHot && (
            <View style={[styles.trendBadge, { backgroundColor: theme.badgeTrendingBg }]}>
              <Text style={[styles.trendBadgeText, { color: theme.badgeTrendingText }]}>{tr('🔥 Tendance')}</Text>
            </View>
          )}
          {isStar && (
            <View style={[styles.trendBadge, { backgroundColor: theme.badgeNewBg }]}>
              <Text style={[styles.trendBadgeText, { color: theme.badgeNewText }]}>{tr('⭐ Top')}</Text>
            </View>
          )}
        </View>

        <View style={styles.serviceCardInfo}>
          <TouchableOpacity
            style={styles.sellerRow}
            activeOpacity={0.75}
            onPress={() => router.push({ pathname: '/screens/public-profile', params: { id: inf.id } } as any)}
          >
            <Avatar uri={inf.avatar_url} name={inf.display_name} style={styles.sellerAvatar} />
            <BrandName
              name={inf.display_name}
              role={inf.role}
              currentUserRole={currentUserRole}
              hasTransaction={transactedWith.has(inf.id)}
              style={[styles.sellerName, { color: theme.textSecondary }]}
              showLockIcon={false}
            />
          </TouchableOpacity>
          <Text style={[styles.serviceTitle, { color: theme.textPrimary }]} numberOfLines={2}>{svc.title}</Text>
          <View style={styles.starsRow}>
            <Star size={11} color={theme.accentEnd} fill={theme.accentEnd} strokeWidth={0} />
            <Text style={[styles.ratingText, { color: theme.accentEnd }]}>{rating}</Text>
            {reviews > 0 && <Text style={[styles.reviewsText, { color: theme.textMuted }]}>({reviews})</Text>}
          </View>
          <View style={styles.priceAddRow}>
            <Text style={[styles.priceText, { color: theme.textPrimary }]}>{svc.forSale ? '' : tr('À partir de ')}{(svc.price / 100).toFixed(svc.forSale ? 2 : 0)}€</Text>
            <TouchableOpacity
              style={[styles.addCircle, { backgroundColor: theme.accent }, added && { backgroundColor: theme.success + '20' }]}
              onPress={async () => {
                if (svc.forSale) {
                  if (isInCart(svc.id)) router.push('/screens/cart');
                  else if (!(await addToCart(svc.id, inf.id))) Alert.alert(tr('Erreur'), tr('Impossible d’ajouter ce service au panier.'));
                  return;
                }
                addItem({
                  service_id: svc.id, title: svc.title, price: svc.price,
                  type: svc.type, influencer_id: inf.id, influencer_name: inf.display_name,
                });
                setAddedIds(p => new Set([...p, svc.id]));
              }}
              activeOpacity={0.8}
            >
              {added
                ? <Check size={14} color={theme.success} strokeWidth={3} />
                : <Plus size={16} color="#fff" strokeWidth={2.5} />}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  const ListHeader = () => (
    <>
      {featuredProfiles.length > 0 && (
        <View style={styles.catSection}>
          <View style={styles.catSectionHeader}>
            <Zap size={14} color={theme.gold} strokeWidth={2} />
            <Text style={[styles.catSectionTitle, { color: theme.textPrimary }]}>{tr('Influenceurs populaires')}</Text>
            <View style={[styles.sponsoredBadge, { backgroundColor: theme.gold + '18', borderColor: theme.gold + '35' }]}>
              <Text style={[styles.sponsoredText, { color: theme.gold }]}>{tr('Mis en avant')}</Text>
            </View>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catScrollContent}>
            {featuredProfiles.map(p => (
              <ProfileCard
                key={p.id}
                profile={p}
                colors={colors}
                onPress={() => router.push({ pathname: '/screens/public-profile', params: { id: p.id } } as any)}
              />
            ))}
          </ScrollView>
        </View>
      )}

      {PROFILE_CATEGORIES.map(cat => {
        const profiles = categoryProfiles[cat.key] ?? [];
        if (profiles.length === 0) return null;
        return (
          <View key={cat.key} style={styles.catSection}>
            <View style={styles.catSectionHeader}>
              <Text style={styles.catEmoji}>{cat.emoji}</Text>
              <Text style={[styles.catSectionTitle, { color: theme.textPrimary }]}>{cat.label}</Text>
              <TouchableOpacity onPress={() => setSelectedNiche(cat.key)}>
                <Text style={[styles.catSeeAll, { color: theme.accent }]}>{tr('Voir tout')}</Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catScrollContent}>
              {profiles.map(p => (
                <ProfileCard
                  key={p.id}
                  profile={p}
                  colors={colors}
                  onPress={() => router.push({ pathname: '/screens/public-profile', params: { id: p.id } } as any)}
                />
              ))}
            </ScrollView>
          </View>
        );
      })}

      {/* Tous les inscrits, y compris sans service, catégorie ni mise en avant */}
      {filtered.length > 0 && (
        <View style={styles.catSection}>
          <View style={styles.catSectionHeader}>
            <Text style={[styles.catSectionTitle, { color: theme.textPrimary }]}>{tr('Découvrir les influenceurs')}</Text>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catScrollContent}>
            {filtered.map(p => (
              <ProfileCard
                key={p.id}
                profile={p}
                colors={colors}
                onPress={() => router.push({ pathname: '/screens/public-profile', params: { id: p.id } } as any)}
              />
            ))}
          </ScrollView>
        </View>
      )}

      <View style={styles.gridSectionHeader}>
        <TrendingUp size={16} color={theme.accent} strokeWidth={2} />
        <Text style={[styles.sectionTitle, { color: theme.textPrimary }]}>{tr('Services tendance')}</Text>
      </View>

      {error && (
        <View style={[styles.errorBox, { backgroundColor: theme.danger + '20' }]}>
          <Text style={[styles.errorText, { color: theme.danger }]}>{error}</Text>
          <TouchableOpacity onPress={() => loadInfluencers(0, selectedNiche, true)} style={[styles.retryBtn, { backgroundColor: theme.danger }]}>
            <Text style={styles.retryText}>{tr('Réessayer')}</Text>
          </TouchableOpacity>
        </View>
      )}
    </>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <View style={[styles.header, { backgroundColor: theme.surfaceSecondary }]}>
        <View style={styles.headerTop}>
          <Text style={[styles.headerTitle, { color: theme.textPrimary }]}>{isInfluencerMode ? tr('Influenceurs') : tr('Marques')}</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.headerIconBtn} activeOpacity={0.7}>
              <Bell size={20} color={theme.textPrimary} strokeWidth={2} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.headerIconBtn} activeOpacity={0.7} onPress={() => router.push('/screens/cart')}>
              <ShoppingCart size={20} color={theme.textPrimary} strokeWidth={2} />
              {count > 0 && (
                <View style={[styles.cartBadge, { backgroundColor: theme.accent }]}>
                  <Text style={styles.cartBadgeText}>{count > 9 ? '9+' : count}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        <View style={[styles.searchBar, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Search size={17} color={theme.accent} strokeWidth={2} />
          <TextInput
            style={[styles.searchInput, { color: theme.textPrimary }]}
            value={search}
            onChangeText={v => { setSearch(v); debouncedSearch(v); }}
            placeholder={isInfluencerMode ? tr('Rechercher un service ou créateur...') : tr('Rechercher une marque, un secteur...')}
            placeholderTextColor={theme.textSecondary}
          />
          {search ? (
            <TouchableOpacity onPress={() => { setSearch(''); setSearchQuery(''); }}>
              <Text style={[styles.clearBtn, { color: theme.textSecondary }]}>✕</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <View style={{ height: 4 }} />
        <ModeSwitcher />
      </View>

      {!isInfluencerMode && (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.brandGridContent}>
          {featuredBrands.length > 0 && (
            <View style={styles.catSection}>
              <View style={styles.catSectionHeader}>
                <Zap size={14} color={theme.gold} strokeWidth={2} />
                <Text style={[styles.catSectionTitle, { color: theme.textPrimary }]}>{tr('Marques populaires')}</Text>
                <View style={[styles.sponsoredBadge, { backgroundColor: theme.gold + '18', borderColor: theme.gold + '35' }]}>
                  <Text style={[styles.sponsoredText, { color: theme.gold }]}>{tr('Mis en avant')}</Text>
                </View>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catScrollContent}>
                {featuredBrands.map(b => (
                  <ProfileCard
                    key={b.id}
                    profile={maskBrandProfile(b)}
                    colors={colors}
                    onPress={() => router.push({ pathname: '/screens/public-profile', params: { id: b.id } } as any)}
                  />
                ))}
              </ScrollView>
            </View>
          )}

          {PROFILE_CATEGORIES.map(cat => {
            const catBrands = categoryBrands[cat.key] ?? [];
            if (catBrands.length === 0) return null;
            return (
              <View key={cat.key} style={styles.catSection}>
                <View style={styles.catSectionHeader}>
                  <Text style={styles.catEmoji}>{cat.emoji}</Text>
                  <Text style={[styles.catSectionTitle, { color: theme.textPrimary }]}>{cat.label}</Text>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catScrollContent}>
                  {catBrands.map(b => (
                    <ProfileCard
                      key={b.id}
                      profile={maskBrandProfile(b)}
                      colors={colors}
                      onPress={() => router.push({ pathname: '/screens/public-profile', params: { id: b.id } } as any)}
                    />
                  ))}
                </ScrollView>
              </View>
            );
          })}
          {shownBrands.length > 0 && (
            <View style={styles.catSection}>
              <View style={styles.catSectionHeader}>
                <Text style={[styles.catSectionTitle, { color: theme.textPrimary }]}>{tr('Découvrir les marques')}</Text>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catScrollContent}>
                {shownBrands.map(b => (
                  <ProfileCard
                    key={b.id}
                    profile={b}
                    colors={colors}
                    onPress={() => router.push({ pathname: '/screens/public-profile', params: { id: b.id } } as any)}
                  />
                ))}
              </ScrollView>
            </View>
          )}
          <View style={{ height: 100 }} />
        </ScrollView>
      )}

      {isInfluencerMode && loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={theme.accent} />
        </View>
      ) : isInfluencerMode ? (
        <FlatList
          data={allServices}
          keyExtractor={svc => svc.id}
          numColumns={2}
          columnWrapperStyle={styles.columnWrapper}
          contentContainerStyle={styles.gridContent}
          showsVerticalScrollIndicator={false}
          onEndReached={() => { if (!loadingMore && hasMore) loadInfluencers(pageRef.current + 1, selectedNiche, false); }}
          onEndReachedThreshold={0.4}
          removeClippedSubviews
          maxToRenderPerBatch={8}
          windowSize={5}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} colors={[theme.accent]} />
          }
          ListHeaderComponent={<ListHeader />}
          ListFooterComponent={loadingMore ? <ActivityIndicator color={theme.accent} style={{ marginVertical: 20 }} /> : <View style={{ height: 24 }} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <View style={[styles.emptyIcon, { backgroundColor: theme.accentLight }]}>
                <Search size={48} color={theme.accent} strokeWidth={1.5} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.textPrimary }]}>{tr('Aucun service trouvé')}</Text>
              <Text style={[styles.emptySub, { color: theme.textSecondary }]}>{tr('Essaie une autre catégorie')}</Text>
              <TouchableOpacity style={[styles.emptyBtn, { backgroundColor: theme.accent }]} onPress={() => { setSelectedNiche(''); setSearch(''); setSearchQuery(''); }} activeOpacity={0.85}>
                <Text style={styles.emptyBtnText}>{tr('Explorer tout')}</Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={renderServiceCard}
        />
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  header: { paddingHorizontal: 16, paddingBottom: 12, paddingTop: 4 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  headerTitle: { fontSize: 20, fontWeight: '700' },
  headerActions: { flexDirection: 'row', gap: 4 },
  headerIconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: Radius.sm },
  cartBadge: { position: 'absolute', top: 6, right: 6, borderRadius: 8, minWidth: 16, height: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  cartBadgeText: { fontSize: 10, color: '#fff', fontWeight: '700' },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, height: 42 },
  searchInput: { flex: 1, fontSize: 14 },
  clearBtn: { fontSize: 15 },

  sectionTitle: { fontSize: 16, fontWeight: '600' },
  gridSectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 10 },

  // ── Category sections ────────────────────────────────────────────────────────
  catSection: { marginTop: 20, marginBottom: 4 },
  catSectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, marginBottom: 12 },
  catSectionTitle: { fontSize: 15, fontWeight: '800', flex: 1 },
  sponsoredBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1 },
  sponsoredText: { fontSize: 10, fontWeight: '700' },
  catSeeAll: { fontSize: 12, fontWeight: '700' },
  catEmoji: { fontSize: 16 },
  catScrollContent: { gap: 12, paddingHorizontal: 16, paddingBottom: 4 },

  // ── Featured boost cards ─────────────────────────────────────────────────────
  featuredCard: { width: 110, borderRadius: 16, padding: 12, alignItems: 'center', gap: 6, borderWidth: 1.5 },
  featuredAvatarWrap: { width: 56, height: 56, borderRadius: 16, borderWidth: 2, overflow: 'visible', position: 'relative' },
  featuredAvatar: { width: 52, height: 52, borderRadius: 14 },
  featuredAvatarFallback: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  featuredInitials: { fontSize: 16, fontWeight: '800' },
  featuredVerifiedDot: {
    position: 'absolute', bottom: -2, right: -2,
    width: 16, height: 16, borderRadius: 8,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2,
  },
  featuredName: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  featuredRatingRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  featuredRatingText: { fontSize: 11, fontWeight: '600' },

  // ── ProfileCard ─────────────────────────────────────────────────────────────
  profileCard: {
    width: 190,
    borderRadius: 18, padding: 14, borderWidth: 1, gap: 8,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08, shadowRadius: 12, elevation: 3,
  },
  profileCardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 4 },
  profileAvatarWrap: { width: 52, height: 52, borderRadius: 16, overflow: 'visible', position: 'relative', borderWidth: 2 },
  profileAvatarImg: { width: 48, height: 48, borderRadius: 14 },
  profileAvatarFallback: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  profileAvatarInitials: { fontSize: 16, fontWeight: '800' },
  profileVerifiedBadge: {
    position: 'absolute', bottom: -3, right: -3,
    width: 18, height: 18, borderRadius: 9,
    alignItems: 'center', justifyContent: 'center', borderWidth: 2,
  },
  profileVerifiedIcon: { fontSize: 9, color: '#fff', fontWeight: '900' },
  profileRatingBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 4, borderWidth: 1 },
  profileRatingStar: { fontSize: 12, color: '#F5A623' },
  profileRatingValue: { fontSize: 12, fontWeight: '800' },
  profileRatingCount: { fontSize: 10 },
  profileCardName: { fontSize: 15, fontWeight: '800' },
  profileCardBio: { fontSize: 12, lineHeight: 16 },
  profileNetworksRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  profileNetworkPill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 4, borderWidth: 1 },
  profileNetworkDot: { width: 6, height: 6, borderRadius: 3 },
  profileNetworkLabel: { fontSize: 11, fontWeight: '700' },
  profileNetworksMore: { fontSize: 11, fontWeight: '600', alignSelf: 'center' },
  profileCardDivider: { height: 1, marginVertical: 2 },
  profileCardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  profileFollowersWrap: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  profileFollowersCount: { fontSize: 16, fontWeight: '900' },
  profileFollowersLabel: { fontSize: 11 },
  profileViewBtn: { borderRadius: 12, paddingHorizontal: 16, paddingVertical: 9 },
  profileViewBtnText: { fontSize: 13, fontWeight: '800' },

  // ── Brand grid ───────────────────────────────────────────────────────────────
  brandGrid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 12, paddingBottom: 12 },

  gridContent: { paddingHorizontal: 10, paddingBottom: 100 },
  columnWrapper: { gap: 10, marginBottom: 10 },
  serviceCard: { flex: 1, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  thumbContainer: { height: 110, position: 'relative' },
  thumb: { width: '100%', height: '100%' },
  catBadgeTopRight: { position: 'absolute', top: 7, right: 7, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  catBadgeTopRightText: { fontSize: 10, color: '#fff', fontWeight: '600' },
  trendBadge: { position: 'absolute', top: 7, left: 7, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 },
  trendBadgeText: { fontSize: 10, fontWeight: '600' },
  serviceCardInfo: { padding: 10, gap: 4 },
  sellerRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  sellerAvatar: { width: 20, height: 20, borderRadius: 10 },
  sellerName: { fontSize: 11, flex: 1 },
  serviceTitle: { fontSize: 13, fontWeight: '600', lineHeight: 18, minHeight: 36 },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  ratingText: { fontSize: 11, fontWeight: '600' },
  reviewsText: { fontSize: 11 },
  priceAddRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  priceText: { fontSize: 13, fontWeight: '700' },
  addCircle: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },

  brandGridContent: { paddingBottom: 100 },
  brandOppSection: { paddingHorizontal: 16, paddingTop: 20, paddingBottom: 8 },
  brandOppTitle: { fontSize: 16, fontWeight: '700' },
  brandOppSub: { fontSize: 12, marginTop: 2 },

  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  errorBox: { marginHorizontal: 16, marginBottom: 10, borderRadius: 12, padding: 12, gap: 8 },
  errorText: { fontSize: 13, textAlign: 'center' },
  retryBtn: { paddingVertical: 7, paddingHorizontal: 16, borderRadius: 8, alignSelf: 'center' },
  retryText: { color: '#fff', fontWeight: '600', fontSize: 13 },

  emptyState: { alignItems: 'center', paddingTop: 48, paddingBottom: 24, paddingHorizontal: 32, gap: 12 },
  emptyIcon: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 18, fontWeight: '600' },
  emptySub: { fontSize: 14, textAlign: 'center' },
  emptyBtn: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 28, marginTop: 4 },
  emptyBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
