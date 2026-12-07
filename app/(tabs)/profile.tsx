import { useState, useCallback, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, Image,
  Alert, Modal, TextInput, Platform, ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { getRarity, RARITY_CONFIG } from '../../src/lib/database.types';
import { Radius } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import { logger } from '../../src/lib/logger';
import { uploadMedia } from '../../src/lib/media';
import { VideoLightbox } from '../../src/components/VideoLightbox';
import {
  Check, Plus, X, Play, MapPin, Link2, CreditCard as Edit2,
  Share2, Star, Grid3x3, Tag, Trash2, Eye, EyeOff, Camera,
} from 'lucide-react-native';
import { computeTotalFollowers, formatFollowers } from '../../src/utils/platformConfig';

import { tr, locale } from '../../src/i18n/tr';

interface Highlight { id: string; uri: string; type: 'image' | 'video'; label: string }

interface Annonce {
  id: string;
  title: string;
  description: string;
  category: string;
  price: number;
  price_type: 'fixe' | 'a_partir_de' | 'sur_devis';
  status: 'active' | 'paused' | 'deleted';
  accept_offers?: boolean;
  image_url?: string | null;
}

const CATEGORIES = [
  { value: 'collaboration', label: tr('Collaboration') },
  { value: 'sponsoring',    label: tr('Sponsoring') },
  { value: 'contenu',       label: tr('Contenu') },
  { value: 'evenement',     label: tr('Événement') },
  { value: 'autre',         label: tr('Autre') },
];

const PUB_TYPES = [
  { value: 'video_longue',       label: tr('Vidéo longue') },
  { value: 'presence_sur_place', label: tr('Présence sur place') },
  { value: 'video_courte',       label: tr('Vidéo moins d\'1 min') },
  { value: 'video_30sec',        label: tr('Vidéo moins de 30 sec') },
  { value: 'video_10sec',        label: tr('Vidéo moins de 10 sec') },
  { value: 'partage_photo',      label: tr('Partage photo') },
  { value: 'test_produit',       label: tr('Test produit') },
  { value: 'autre',              label: tr('Autre') },
];

const SOCIAL_NETWORKS = [
  { value: 'instagram', label: tr('Instagram'), color: '#E1306C' },
  { value: 'tiktok',    label: tr('TikTok'),    color: '#555555' },
  { value: 'youtube',   label: tr('YouTube'),   color: '#FF0000' },
  { value: 'twitch',    label: tr('Twitch'),    color: '#9146FF' },
  { value: 'snapchat',  label: tr('Snapchat'),  color: '#F5C400' },
  { value: 'twitter',   label: tr('X / Twitter'), color: '#1DA1F2' },
  { value: 'linkedin',  label: tr('LinkedIn'),  color: '#0A66C2' },
  { value: 'facebook',  label: tr('Facebook'),  color: '#1877F2' },
];

/** `category` is a comma-separated list of ad types and networks (older rows: one category) */
const categoryLabel = (category: string) => category.split(',').map((value) => {
  if (value.startsWith('autre:')) return value.slice('autre:'.length);
  return [...PUB_TYPES, ...SOCIAL_NETWORKS, ...CATEGORIES].find(c => c.value === value)?.label ?? value;
}).join(' · ');

const formatPrice = (cents: number, type: string) => {
  if (type === 'sur_devis') return tr('Sur devis');
  const amount = (cents / 100).toLocaleString(locale(), { style: 'currency', currency: 'EUR' });
  return type === 'a_partir_de' ? tr('Dès {0}', { 0: amount }) : amount;
};

const PLATFORMS = [
  { key: 'instagram', icon: '📸', color: '#E1306C' },
  { key: 'tiktok',    icon: '🎵', color: '#F0F0F5' },
  { key: 'youtube',   icon: '▶',  color: '#FF0000' },
  { key: 'twitch',    icon: '🎮', color: '#9146FF' },
  { key: 'snapchat',  icon: '👻', color: '#FFFC00' },
  { key: 'kick',      icon: '🟢', color: '#53FC18' },
];

function fmtNum(n?: number) {
  if (!n) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

export default function ProfileScreen() {
  const { user, profile, refreshProfile } = useAuth();
  const { theme, isDark } = useTheme();

  const [activeTab, setActiveTab] = useState(0);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [annonces, setAnnonces] = useState<Annonce[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [loadingAnnonces, setLoadingAnnonces] = useState(false);

  // Annonce modal state
  const [annonceModal, setAnnonceModal] = useState(false);
  const [editingAnnonce, setEditingAnnonce] = useState<Annonce | null>(null);
  const [savingAnnonce, setSavingAnnonce] = useState(false);
  const [aTitle, setATitle] = useState('');
  const [aDesc, setADesc] = useState('');
  const [aCategory, setACategory] = useState('collaboration');
  const [aPriceType, setAPriceType] = useState<'fixe' | 'a_partir_de' | 'sur_devis'>('fixe');
  const [aPrice, setAPrice] = useState('');
  const [aNetworks, setANetworks] = useState<string[]>([]);
  const [aTypes, setATypes] = useState<string[]>([]);
  const [aOtherText, setAOtherText] = useState('');
  const [aImage, setAImage] = useState<string | null>(null);
  const [aAcceptOffers, setAAcceptOffers] = useState(false);

  const p = profile as any;
  const isInfluencer = profile?.role === 'influencer';
  const rarity = getRarity(profile?.influencer_score || 0);
  const rc = RARITY_CONFIG[rarity];

  const pickImage = useCallback(async (type: 'avatar' | 'cover') => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images' as any,
      allowsEditing: true,
      aspect: type === 'avatar' ? [1, 1] : [16, 9],
      quality: 0.85,
    });
    if (!result.canceled && user) {
      const asset = result.assets[0];
      setSaving(true);
      try {
        const url = await uploadMedia(user.id, asset.uri, type, asset.mimeType);
        const field = type === 'avatar' ? 'avatar_url' : 'cover_url';
        const { error } = await supabase.from('profiles').update({ [field]: url }).eq('id', user.id);
        if (error) throw new Error(tr('Impossible de sauvegarder les modifications.'));
        await refreshProfile();
      } catch (err) {
        logger.captureError('profile_upload_image', err);
        Alert.alert(tr('Erreur'), err instanceof Error ? err.message : tr('Envoi du fichier impossible. Réessayez.'));
      } finally {
        setSaving(false);
      }
    }
  }, [user, refreshProfile]);

  const savedHighlights = p?.highlights;
  useEffect(() => {
    setHighlights(Array.isArray(savedHighlights) ? savedHighlights : []);
  }, [savedHighlights]);

  const addHighlight = useCallback(async (asset: ImagePicker.ImagePickerAsset, label: string) => {
    if (!user) return;
    setSaving(true);
    try {
      const isVideo = asset.type === 'video';
      const url = await uploadMedia(user.id, asset.uri, 'highlight', asset.mimeType);
      const next: Highlight[] = [...highlights, { id: Date.now().toString(), uri: url, type: isVideo ? 'video' : 'image', label }];
      const { error } = await supabase.from('profiles').update({ highlights: next } as any).eq('id', user.id);
      if (error) throw new Error(tr('Impossible de sauvegarder les modifications.'));
      setHighlights(next);
      await refreshProfile();
    } catch (err) {
      logger.captureError('profile_add_highlight', err);
      Alert.alert(tr('Erreur'), err instanceof Error ? err.message : tr('Envoi du fichier impossible. Réessayez.'));
    } finally {
      setSaving(false);
    }
  }, [user, highlights, refreshProfile]);

  const pickHighlight = useCallback(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'all' as any,
      allowsEditing: false,
      quality: 0.85,
      videoMaxDuration: 60,
      // JPEG / H.264 rather than HEIC / HEVC, which web and Android cannot always show
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (!result.canceled) {
      const asset = result.assets[0];
      Alert.prompt
        ? Alert.prompt(tr('Nom du contenu'), tr('Donne un nom à ce contenu à la une'), (name) => {
            if (name?.trim()) addHighlight(asset, name.trim());
          }, 'plain-text', '')
        : addHighlight(asset, tr('À la une'));
    }
  }, [addHighlight]);

  useEffect(() => {
    if (!user || !profile) return;
    const accounts = (p.social_accounts as any[]) ?? [];
    const total = computeTotalFollowers(accounts);
    if (total > 0 && total !== profile.total_followers) {
      supabase
        .from('profiles')
        .update({ followers_count: total } as any)
        .eq('id', user.id)
        .then(() => {});
    }
  }, [user, profile]);

  useEffect(() => {
    if (!user) return;
    setLoadingAnnonces(true);
    supabase
      .from('annonces')
      .select('*')
      .eq('user_id', user.id)
      .neq('status', 'deleted')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) logger.captureError('profile_load_annonces', error);
        setAnnonces((data as Annonce[]) || []);
        setLoadingAnnonces(false);
      });
  }, [user]);

  useEffect(() => {
    if (!user) return;
    supabase
      .from('reviews')
      .select('*, reviewer:profiles!reviews_reviewer_id_fkey(display_name)')
      .eq('reviewed_id', user.id)
      .order('created_at', { ascending: false })
      .limit(10)
      .then(({ data }) => setReviews(data || []));
  }, [user]);

  const toggleNetwork = (value: string) => {
    setANetworks(prev =>
      prev.includes(value) ? prev.filter(n => n !== value) : [...prev, value]
    );
  };

  const pickAnnonceImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: 'images' as any,
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      setAImage(result.assets[0].uri);
    }
  };

  const openCreateAnnonce = () => {
    setEditingAnnonce(null);
    setATitle(tr('Pub {0}', { 0: profile?.display_name ?? '' }));
    setADesc('');
    setACategory('collaboration');
    setAPriceType('fixe');
    setAPrice('');
    setANetworks([]);
    setATypes([]);
    setAOtherText('');
    setAImage(null);
    setAAcceptOffers(false);
    setAnnonceModal(true);
  };

  const openEditAnnonce = (a: Annonce) => {
    setEditingAnnonce(a);
    setATitle(a.title);
    setADesc(a.description);
    setACategory(a.category);
    setAPriceType('fixe');
    setAPrice(String(a.price / 100));
    const parts = a.category ? a.category.split(',') : [];
    setANetworks(parts.filter(v => SOCIAL_NETWORKS.some(n => n.value === v)));
    const storedTypes = parts.filter(v => PUB_TYPES.some(t => t.value === v));
    setATypes(storedTypes);
    const otherIdx = parts.findIndex(v => v.startsWith('autre:'));
    setAOtherText(otherIdx >= 0 ? parts[otherIdx].slice(6) : '');
    setAImage(a.image_url ?? null);
    setAAcceptOffers(a.accept_offers ?? false);
    setAnnonceModal(true);
  };

  const saveAnnonce = async () => {
    if (!aTitle.trim() || !user) return;
    const priceInCents = Math.round(parseFloat((aPrice || '0').replace(',', '.')) * 100);
    if (isInfluencer && !(priceInCents >= 100)) {
      Alert.alert(tr('Prix requis'), tr('Indiquez un prix d’au moins 1 € pour que ce service puisse être acheté.'));
      return;
    }

    const typeParts = aTypes.map(t => t === 'autre' && aOtherText.trim() ? `autre:${aOtherText.trim()}` : t);
    const categoryParts = [...typeParts, ...aNetworks];

    setSavingAnnonce(true);
    try {
      const imageUrl = aImage ? await uploadMedia(user.id, aImage, 'annonce') : null;
      const payload = {
        user_id: user.id,
        title: aTitle.trim(),
        description: aDesc.trim(),
        category: categoryParts.length > 0 ? categoryParts.join(',') : 'autre',
        price: priceInCents,
        price_type: 'fixe' as const,
        accept_offers: aAcceptOffers,
        image_url: imageUrl,
      };

      if (editingAnnonce) {
        const { error } = await supabase.from('annonces').update(payload).eq('id', editingAnnonce.id);
        if (error) throw error;
        setAnnonces(prev => prev.map(a =>
          a.id === editingAnnonce.id ? { ...a, ...payload } : a
        ));
      } else {
        const { data, error } = await supabase
          .from('annonces').insert(payload).select().maybeSingle();
        if (error) throw error;
        if (data) setAnnonces(prev => [data as Annonce, ...prev]);
      }
      setAnnonceModal(false);
    } catch (err) {
      logger.captureError('profile_save_annonce', err);
      Alert.alert(tr('Erreur'), tr('Impossible de sauvegarder l\'annonce.') + (err instanceof Error ? `\n${err.message}` : ''));
    } finally {
      setSavingAnnonce(false);
    }
  };

  const toggleAnnonceStatus = async (a: Annonce) => {
    const newStatus = a.status === 'active' ? 'paused' : 'active';
    try {
      const { error } = await supabase.from('annonces').update({ status: newStatus }).eq('id', a.id);
      if (error) throw error;
      setAnnonces(prev => prev.map(x => x.id === a.id ? { ...x, status: newStatus as Annonce['status'] } : x));
    } catch (err) {
      logger.captureError('profile_toggle_annonce', err);
    }
  };

  const deleteAnnonce = (a: Annonce) => {
    Alert.alert(
      tr('Supprimer'),
      tr('Supprimer "{0}" ?', { 0: a.title }),
      [
        { text: tr('Annuler'), style: 'cancel' },
        {
          text: tr('Supprimer'), style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase.from('annonces')
                .update({ status: 'deleted' }).eq('id', a.id);
              if (error) throw error;
              setAnnonces(prev => prev.filter(x => x.id !== a.id));
            } catch (err) {
              logger.captureError('profile_delete_annonce', err);
            }
          },
        },
      ]
    );
  };

  if (!profile) return null;

  const coverUri = p.cover_url;
  const avatarUri = p.avatar_url;
  const bio = profile.bio || '';
  const bioLong = bio.length > 80;

  const totalFollowers = computeTotalFollowers((p.social_accounts as any[]) ?? []);
  const formattedTotal = totalFollowers > 0 ? formatFollowers(totalFollowers) : fmtNum(profile.total_followers);

  const activeAnnoncesCount = annonces.filter(a => a.status === 'active').length;

  const stats = isInfluencer
    ? [
        { label: tr('Annonces'), value: String(activeAnnoncesCount || '0') },
        { label: tr('Abonnés'),  value: formattedTotal },
        { label: tr('Note'),     value: '4.8★' },
      ]
    : [
        { label: tr('Annonces'), value: String(activeAnnoncesCount || '0') },
        { label: tr('Favoris'),  value: '—' },
        { label: tr('Avis'),     value: '—' },
      ];

  const tabs = [tr('Annonces'), tr('Avis'), tr('Infos')];
  const verifiedPlatform = p.is_identity_verified ? p.verified_platform : null;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 100 }}>

        {/* Cover photo */}
        <View style={styles.coverWrap}>
          {coverUri
            ? <Image source={{ uri: coverUri }} style={styles.cover} resizeMode="cover" />
            : <View style={[styles.coverPlaceholder, { backgroundColor: theme.accent + '33' }]} />
          }
          <TouchableOpacity style={[styles.coverEditBtn, { backgroundColor: theme.accent }]} onPress={() => pickImage('cover')} activeOpacity={0.8}>
            <Edit2 size={14} color="#fff" strokeWidth={2.5} />
          </TouchableOpacity>
        </View>

        {/* Avatar row */}
        <View style={styles.avatarRow}>
          <View>
            <TouchableOpacity onPress={() => pickImage('avatar')} activeOpacity={0.85}>
              <View style={[styles.avatarRing, { borderColor: rc.color, backgroundColor: theme.background }]}>
                {avatarUri
                  ? <Image source={{ uri: avatarUri }} style={styles.avatarImg} resizeMode="cover" />
                  : <View style={[styles.avatarFallback, { backgroundColor: rc.color + '33' }]}>
                      <Text style={[styles.avatarInitial, { color: rc.color }]}>
                        {(profile.display_name || '?')[0].toUpperCase()}
                      </Text>
                    </View>
                }
              </View>
              <View style={[styles.avatarAddBtn, { backgroundColor: theme.accent, borderColor: theme.background }]}>
                <Plus size={12} color="#fff" strokeWidth={3} />
              </View>
            </TouchableOpacity>
            {p.is_identity_verified && (
              <View style={[styles.verifiedDot, { backgroundColor: theme.accent, borderColor: theme.background }]}>
                <Check size={10} color="#fff" strokeWidth={3} />
              </View>
            )}
          </View>

          <View style={styles.statsRow}>
            {stats.map((s, i) => (
              <View key={s.label} style={[styles.statCol, i < stats.length - 1 && [styles.statColBorder, { borderRightColor: theme.border }]]}>
                <Text style={[styles.statValue, { color: theme.textPrimary }]}>{s.value}</Text>
                <Text style={[styles.statLabel, { color: theme.textSecondary }]}>{s.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Profile info */}
        <View style={styles.infoBlock}>
          <View style={styles.nameRow}>
            <Text style={[styles.displayName, { color: theme.textPrimary }]}>{profile.display_name}</Text>
            <View style={[styles.roleBadge, isInfluencer
              ? { backgroundColor: theme.accent + '20', borderColor: theme.accent }
              : { backgroundColor: theme.success + '20', borderColor: theme.success }
            ]}>
              <Text style={[styles.roleBadgeText, { color: isInfluencer ? theme.accentEnd : theme.success }]}>
                {isInfluencer ? tr('Influenceur ✦') : tr('Client ✦')}
              </Text>
            </View>
          </View>
          {p.username && <Text style={[styles.username, { color: theme.textSecondary }]}>@{p.username}</Text>}
          {isInfluencer && profile.niche && (
            <Text style={[styles.niche, { color: theme.accentEnd }]}>{profile.niche}</Text>
          )}
          {bio.length > 0 && (
            <View>
              <Text style={[styles.bio, { color: theme.textPrimary }]} numberOfLines={bioExpanded ? undefined : 3}>{bio}</Text>
              {bioLong && !bioExpanded && (
                <TouchableOpacity onPress={() => setBioExpanded(true)}>
                  <Text style={[styles.bioMore, { color: theme.accent }]}>{tr('...voir plus')}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}
          {p.website_url && (
            <View style={styles.metaRow}>
              <Link2 size={13} color={theme.accent} strokeWidth={2} />
              <Text style={[styles.metaLink, { color: theme.accent }]}>{p.website_url}</Text>
            </View>
          )}
          {p.location_display && (
            <View style={styles.metaRow}>
              <MapPin size={13} color={theme.textSecondary} strokeWidth={2} />
              <Text style={[styles.metaText, { color: theme.textSecondary }]}>{p.location_display}</Text>
            </View>
          )}

          <View style={styles.socialRow}>
            {PLATFORMS.map(pl => {
              const active = !!p[`${pl.key}_handle`] || verifiedPlatform === pl.key;
              return (
                <View key={pl.key} style={[styles.socialIcon, { backgroundColor: theme.surface, borderColor: theme.border }, active && { borderColor: theme.accent }, { opacity: active ? 1 : 0.3 }]}>
                  <Text style={{ fontSize: 15 }}>{pl.icon}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Action buttons */}
        <View style={styles.actionRow}>
          <TouchableOpacity style={[styles.actionBtnOutline, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={() => router.push('/screens/edit-profile' as any)} activeOpacity={0.8}>
            <Text style={[styles.actionBtnOutlineText, { color: theme.textPrimary }]}>{tr('Modifier le profil')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtnOutline, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={() => Alert.alert(tr('Partage'), tr('Lien copié !'))} activeOpacity={0.8}>
            <Share2 size={15} color={theme.textPrimary} strokeWidth={2} />
          </TouchableOpacity>
        </View>

        {/* Highlights */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.highlightsList}>
          <TouchableOpacity style={styles.highlightAddWrap} onPress={pickHighlight} activeOpacity={0.8}>
            <View style={[styles.highlightAddCircle, { borderColor: theme.border, backgroundColor: theme.surface }]}>
              <Plus size={24} color={theme.accent} strokeWidth={2} />
            </View>
            <Text style={[styles.highlightLabel, { color: theme.textPrimary }]}>{tr('Ajouter')}</Text>
          </TouchableOpacity>
          {highlights.map((hl, idx) => (
            <TouchableOpacity key={hl.id} style={styles.highlightItemWrap} onPress={() => setLightboxIdx(idx)} activeOpacity={0.85}>
              <View style={[styles.highlightRing, { borderColor: theme.accent }]}>
                {hl.type === 'video'
                  ? <View style={[styles.highlightThumb, { backgroundColor: theme.textMuted }]} />
                  : <Image source={{ uri: hl.uri }} style={styles.highlightThumb} resizeMode="cover" />}
                {hl.type === 'video' && (
                  <View style={styles.highlightPlayOverlay}>
                    <Play size={16} color="#fff" fill="#fff" strokeWidth={0} />
                  </View>
                )}
              </View>
              <Text style={[styles.highlightLabel, { color: theme.textPrimary }]} numberOfLines={1}>{hl.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* ── Annonces section (own profile only) ── */}
        <View style={styles.annoncesSection}>
          <View style={styles.annoncesSectionHeader}>
            <View style={styles.annoncesSectionLeft}>
              <Tag size={15} color={theme.accent} strokeWidth={2} />
              <Text style={[styles.annoncesSectionTitle, { color: theme.textPrimary }]}>{isInfluencer ? tr('Mes services à vendre') : tr('Mes annonces')}</Text>
              <View style={[styles.annoncesCountBadge, { backgroundColor: theme.accent + '20' }]}>
                <Text style={[styles.annoncesCountText, { color: theme.accent }]}>{activeAnnoncesCount}</Text>
              </View>
            </View>
            <TouchableOpacity style={[styles.annoncesAddBtn, { backgroundColor: theme.accent }]} onPress={openCreateAnnonce} activeOpacity={0.85}>
              <Plus size={16} color="#fff" strokeWidth={2.5} />
              <Text style={styles.annoncesAddBtnText}>{tr('Ajouter')}</Text>
            </TouchableOpacity>
          </View>

          {loadingAnnonces ? (
            <ActivityIndicator color={theme.accent} style={{ marginVertical: 16 }} />
          ) : annonces.length === 0 ? (
            <TouchableOpacity style={[styles.annoncesEmpty, { backgroundColor: theme.surface, borderColor: theme.border }]} onPress={openCreateAnnonce} activeOpacity={0.8}>
              <Plus size={20} color={theme.textMuted} strokeWidth={1.5} />
              <Text style={[styles.annoncesEmptyText, { color: theme.textMuted }]}>{isInfluencer ? tr('Ajoutez votre premier service à vendre') : tr('Créez votre première annonce')}</Text>
            </TouchableOpacity>
          ) : (
            annonces.map(a => (
              <View key={a.id} style={[styles.annonceCard, { backgroundColor: theme.surface, borderColor: theme.border }, a.status === 'paused' && { opacity: 0.55 }]}>
                <View style={styles.annonceCardTop}>
                  <View style={[styles.annonceCatBadge, { backgroundColor: theme.accent + '18', borderColor: theme.accent + '35' }]}>
                    <Text style={[styles.annonceCatText, { color: theme.accent }]}>
                      {categoryLabel(a.category)}
                    </Text>
                  </View>
                  {a.status === 'paused' && (
                    <View style={[styles.pausedBadge, { backgroundColor: theme.textMuted + '18' }]}>
                      <Text style={[styles.pausedText, { color: theme.textMuted }]}>{tr('En pause')}</Text>
                    </View>
                  )}
                </View>

                <Text style={[styles.annonceCardTitle, { color: theme.textPrimary }]}>{a.title}</Text>

                {a.description ? (
                  <Text style={[styles.annonceCardDesc, { color: theme.textSecondary }]} numberOfLines={2}>{a.description}</Text>
                ) : null}

                <Text style={[styles.annonceCardPrice, { color: theme.gold }]}>{formatPrice(a.price, a.price_type)}</Text>

                <View style={[styles.annonceCardActions, { borderTopColor: theme.border }]}>
                  <TouchableOpacity style={[styles.annonceActionBtn, { backgroundColor: theme.surfaceSecondary }]} onPress={() => toggleAnnonceStatus(a)} activeOpacity={0.8}>
                    {a.status === 'active'
                      ? <EyeOff size={14} color={theme.textMuted} strokeWidth={2} />
                      : <Eye size={14} color={theme.success} strokeWidth={2} />
                    }
                    <Text style={[styles.annonceActionText, { color: theme.textSecondary }, a.status === 'paused' && { color: theme.success }]}>
                      {a.status === 'active' ? tr('Pause') : tr('Activer')}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={[styles.annonceActionBtn, { backgroundColor: theme.surfaceSecondary }]} onPress={() => openEditAnnonce(a)} activeOpacity={0.8}>
                    <Edit2 size={14} color={theme.accent} strokeWidth={2} />
                    <Text style={[styles.annonceActionText, { color: theme.accent }]}>{tr('Modifier')}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity style={[styles.annonceActionBtn, { backgroundColor: theme.surfaceSecondary }]} onPress={() => deleteAnnonce(a)} activeOpacity={0.8}>
                    <Trash2 size={14} color={theme.danger} strokeWidth={2} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>

        {/* Tabs */}
        <View style={[styles.tabsRow, { borderTopColor: theme.border, borderBottomColor: theme.border }]}>
          {tabs.map((t, i) => (
            <TouchableOpacity key={t} style={[styles.tab, activeTab === i && [styles.tabActive, { borderBottomColor: theme.accent }]]} onPress={() => setActiveTab(i)} activeOpacity={0.75}>
              <Text style={[styles.tabText, { color: theme.textSecondary }, activeTab === i && { color: theme.textPrimary, fontWeight: '700' }]}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Tab: Annonces (read-only preview for own profile tabs) */}
        {activeTab === 0 && (
          annonces.filter(a => a.status === 'active').length === 0 ? (
            <View style={styles.emptyTab}>
              <Grid3x3 size={32} color={theme.textMuted} strokeWidth={1.5} />
              <Text style={[styles.emptyTabText, { color: theme.textMuted }]}>{tr('Aucune annonce active')}</Text>
            </View>
          ) : (
            <View style={{ padding: 16, gap: 10 }}>
              {annonces.filter(a => a.status === 'active').map(a => (
                <View key={a.id} style={[{ borderRadius: Radius.md, padding: 14, borderWidth: 1 }, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: theme.textPrimary, marginBottom: 3 }}>{a.title}</Text>
                  {a.description ? <Text style={{ fontSize: 12, color: theme.textSecondary, lineHeight: 17 }} numberOfLines={2}>{a.description}</Text> : null}
                  <Text style={{ fontSize: 13, fontWeight: '700', color: theme.accent, marginTop: 6 }}>{formatPrice(a.price, a.price_type)}</Text>
                </View>
              ))}
            </View>
          )
        )}

        {/* Tab: Reviews */}
        {activeTab === 1 && (
          reviews.length === 0 ? (
            <View style={styles.emptyTab}>
              <Star size={32} color={theme.textMuted} strokeWidth={1.5} />
              <Text style={[styles.emptyTabText, { color: theme.textMuted }]}>{tr('Aucun avis pour l\'instant')}</Text>
            </View>
          ) : (
            <View style={styles.reviewsList}>
              {reviews.map(rv => (
                <View key={rv.id} style={[styles.reviewCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <View style={styles.reviewHeader}>
                    <View style={[styles.reviewAvatar, { backgroundColor: theme.accentLight, alignItems: 'center', justifyContent: 'center' }]}>
                      <Text style={{ fontSize: 14, color: theme.accent, fontWeight: '700' }}>
                        {(rv.reviewer?.display_name || '?')[0].toUpperCase()}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.reviewAuthor, { color: theme.textPrimary }]}>{rv.reviewer?.display_name || tr('Utilisateur')}</Text>
                      <View style={{ flexDirection: 'row', gap: 2 }}>
                        {[1, 2, 3, 4, 5].map(i => (
                          <Text key={i} style={{ fontSize: 12, color: i <= rv.rating ? theme.accentEnd : theme.border }}>★</Text>
                        ))}
                      </View>
                    </View>
                    <Text style={[styles.reviewDate, { color: theme.textMuted }]}>
                      {rv.created_at ? new Date(rv.created_at).toLocaleDateString(locale()) : ''}
                    </Text>
                  </View>
                  {rv.comment ? (
                    <Text style={[styles.reviewComment, { color: theme.textSecondary }]}>{rv.comment}</Text>
                  ) : null}
                </View>
              ))}
            </View>
          )
        )}

        {/* Tab: Infos */}
        {activeTab === 2 && (
          <View style={[styles.infoTab, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {isInfluencer && (
              <>
                <InfoRow icon="💰" label={tr('Tarif')} value={p.price_min && p.price_max ? `${p.price_min}€ — ${p.price_max}€` : tr('Non renseigné')} theme={theme} />
                <InfoRow icon="⏱" label={tr('Délai moyen')} value={p.delivery_days || tr('3 jours')} theme={theme} />
                <View style={[styles.infoRowWrap, { borderBottomColor: theme.border }]}>
                  <Text style={styles.infoIcon}>🟢</Text>
                  <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>{tr('Disponibilité')}</Text>
                  <Text style={[styles.infoValue, { color: p.is_available !== false ? theme.success : theme.danger }]}>
                    {p.is_available !== false ? tr('Disponible') : tr('Indisponible')}
                  </Text>
                </View>
                <InfoRow icon="📊" label={tr('Taux de complétion')} value={`${profile.influencer_score ? 95 : 0}%`} theme={theme} />
              </>
            )}
            <InfoRow icon="🌍" label={tr('Langues')} value={(p.languages?.join(', ')) || tr('Français')} theme={theme} />
            <InfoRow icon="📅" label={tr('Membre depuis')} value={new Date(profile.created_at).toLocaleDateString(locale(), { month: 'long', year: 'numeric' })} theme={theme} />
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Lightbox */}
      <Modal visible={lightboxIdx !== null} transparent animationType="fade" onRequestClose={() => setLightboxIdx(null)}>
        <View style={styles.lightboxBg}>
          <TouchableOpacity style={styles.lightboxClose} onPress={() => setLightboxIdx(null)}>
            <X size={24} color="#fff" strokeWidth={2.5} />
          </TouchableOpacity>
          {lightboxIdx !== null && highlights[lightboxIdx] && (
            highlights[lightboxIdx].type === 'video'
              ? <VideoLightbox key={highlights[lightboxIdx].id} uri={highlights[lightboxIdx].uri} style={styles.lightboxImg as any} />
              : <Image source={{ uri: highlights[lightboxIdx].uri }} style={styles.lightboxImg} resizeMode="contain" />
          )}
          {lightboxIdx !== null && (
            <View style={styles.lightboxDots}>
              {highlights.map((_, i) => (
                <View key={i} style={[styles.lightboxDot, i === lightboxIdx && styles.lightboxDotActive]} />
              ))}
            </View>
          )}
        </View>
      </Modal>

      {/* Annonce create / edit modal */}
      <Modal visible={annonceModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setAnnonceModal(false)}>
        <View style={[styles.modal, { backgroundColor: theme.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
            <TouchableOpacity onPress={() => setAnnonceModal(false)} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <X size={22} color={theme.textSecondary} strokeWidth={2} />
            </TouchableOpacity>
            <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
              {editingAnnonce ? tr('Modifier') : isInfluencer ? tr('Nouveau service') : tr('Nouvelle annonce')}
            </Text>
            <TouchableOpacity
              onPress={saveAnnonce}
              disabled={!aTitle.trim() || savingAnnonce}
              style={[styles.modalSaveBtn, { backgroundColor: theme.accent }, (!aTitle.trim() || savingAnnonce) && { opacity: 0.4 }]}
              activeOpacity={0.85}
            >
              {savingAnnonce
                ? <ActivityIndicator size="small" color="#fff" />
                : <Text style={styles.modalSaveBtnText}>{editingAnnonce ? tr('Enregistrer') : tr('Publier')}</Text>
              }
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={styles.modalBody}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Photo */}
            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Photo')}</Text>
            <TouchableOpacity
              style={[styles.photoPickerBtn, {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                borderStyle: aImage ? 'solid' : 'dashed' as any,
              }]}
              onPress={pickAnnonceImage}
              activeOpacity={0.85}
            >
              {aImage ? (
                <>
                  <Image source={{ uri: aImage }} style={styles.photoPreview} resizeMode="cover" />
                  <View style={[styles.photoOverlay, { backgroundColor: 'rgba(0,0,0,0.4)' }]}>
                    <Camera size={20} color="#fff" strokeWidth={2} />
                    <Text style={styles.photoOverlayText}>{tr('Modifier')}</Text>
                  </View>
                </>
              ) : (
                <View style={styles.photoPlaceholder}>
                  <Camera size={24} color={theme.textMuted} strokeWidth={1.5} />
                  <Text style={[styles.photoPlaceholderText, { color: theme.textMuted }]}>
                    {tr('Ajouter une photo')}</Text>
                  <Text style={[styles.photoPlaceholderSub, { color: theme.textMuted }]}>
                    {tr('Format 16:9 recommandé')}</Text>
                </View>
              )}
            </TouchableOpacity>

            {/* Titre */}
            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Titre *')}</Text>
            <TextInput
              style={[styles.fieldInput, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary }]}
              value={aTitle}
              onChangeText={setATitle}
              placeholder={tr('Ex : Story sponsorisée Instagram')}
              placeholderTextColor={theme.textMuted}
              maxLength={80}
            />

            {/* Type de Pub */}
            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Type de Pub *')}</Text>
            <View style={styles.pillRow}>
              {PUB_TYPES.map(pt => {
                const selected = aTypes.includes(pt.value);
                return (
                  <TouchableOpacity
                    key={pt.value}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: selected ? theme.accent + '20' : theme.surface,
                        borderColor: selected ? theme.accent : theme.border,
                        borderWidth: selected ? 2 : 1.5,
                      },
                    ]}
                    onPress={() => setATypes(prev => prev.includes(pt.value) ? prev.filter(v => v !== pt.value) : [...prev, pt.value])}
                    activeOpacity={0.8}
                  >
                    {selected && <View style={[styles.networkDot, { backgroundColor: theme.accent }]} />}
                    <Text style={[styles.pillText, { color: selected ? theme.accent : theme.textSecondary, fontWeight: selected ? '700' : '600' }]}>
                      {pt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {aTypes.includes('autre') && (
              <TextInput
                style={[styles.fieldInput, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.textPrimary, marginTop: 8 }]}
                value={aOtherText}
                onChangeText={setAOtherText}
                placeholder={tr('Précisez le type de pub...')}
                placeholderTextColor={theme.textMuted}
                maxLength={100}
              />
            )}

            {/* Réseaux sociaux */}
            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Réseaux sociaux')}</Text>
            <View style={styles.pillRow}>
              {SOCIAL_NETWORKS.map(net => {
                const selected = aNetworks.includes(net.value);
                return (
                  <TouchableOpacity
                    key={net.value}
                    style={[
                      styles.pill,
                      {
                        backgroundColor: selected ? net.color + '20' : theme.surface,
                        borderColor: selected ? net.color : theme.border,
                        borderWidth: selected ? 2 : 1.5,
                      },
                    ]}
                    onPress={() => toggleNetwork(net.value)}
                    activeOpacity={0.8}
                  >
                    {selected && <View style={[styles.networkDot, { backgroundColor: net.color }]} />}
                    <Text style={[styles.pillText, { color: selected ? net.color : theme.textSecondary, fontWeight: selected ? '700' : '600' }]}>
                      {net.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Tarif */}
            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>{tr('Tarif')}</Text>
            <View style={[styles.fieldInput, {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: 12,
            }]}>
              <Text style={[{ flex: 1, fontSize: 15, color: theme.textPrimary }]}>{tr('Prix fixe (€)')}</Text>
              <TextInput
                style={[{ fontSize: 15, fontWeight: '700', color: theme.textPrimary, minWidth: 80, textAlign: 'right' }]}
                value={aPrice}
                onChangeText={setAPrice}
                placeholder="0"
                placeholderTextColor={theme.textMuted}
                keyboardType="decimal-pad"
              />
            </View>

            {/* Checkbox contre-offres */}
            <TouchableOpacity
              style={[styles.checkboxRow, {
                backgroundColor: theme.surface,
                borderColor: aAcceptOffers ? theme.accent : theme.border,
              }]}
              onPress={() => setAAcceptOffers(v => !v)}
              activeOpacity={0.7}
            >
              <View style={[styles.checkbox, {
                backgroundColor: aAcceptOffers ? theme.accent : 'transparent',
                borderColor: aAcceptOffers ? theme.accent : theme.border,
              }]}>
                {aAcceptOffers && <Check size={12} color="#fff" strokeWidth={3} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.checkboxLabel, { color: theme.textPrimary }]}>
                  {tr('Accepter les contre-offres')}</Text>
                <Text style={[styles.checkboxSub, { color: theme.textSecondary }]}>
                  {tr('Les marques pourront vous proposer un prix différent')}</Text>
              </View>
            </TouchableOpacity>

            <View style={{ height: 40 }} />
          </ScrollView>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function InfoRow({ icon, label, value, theme }: { icon: string; label: string; value: string; theme: any }) {
  return (
    <View style={[styles.infoRowWrap, { borderBottomColor: theme.border }]}>
      <Text style={styles.infoIcon}>{icon}</Text>
      <Text style={[styles.infoLabel, { color: theme.textSecondary }]}>{label}</Text>
      <Text style={[styles.infoValue, { color: theme.textPrimary }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },

  coverWrap: { height: 180, position: 'relative' },
  cover: { width: '100%', height: '100%' },
  coverPlaceholder: { width: '100%', height: '100%' },
  coverEditBtn: { position: 'absolute', bottom: 10, right: 14, borderRadius: 20, padding: 7 },

  avatarRow: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 16, marginTop: -44, marginBottom: 10, gap: 16 },
  avatarRing: { width: 90, height: 90, borderRadius: 45, borderWidth: 3, padding: 2 },
  avatarImg: { width: 82, height: 82, borderRadius: 41 },
  avatarFallback: { width: 82, height: 82, borderRadius: 41, alignItems: 'center', justifyContent: 'center' },
  avatarInitial: { fontSize: 32, fontWeight: '800' },
  avatarAddBtn: { position: 'absolute', bottom: 2, right: 2, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  verifiedDot: { position: 'absolute', top: 2, right: 2, width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  statsRow: { flex: 1, flexDirection: 'row', justifyContent: 'space-around', paddingBottom: 8 },
  statCol: { flex: 1, alignItems: 'center' },
  statColBorder: { borderRightWidth: 1 },
  statValue: { fontSize: 18, fontWeight: '700' },
  statLabel: { fontSize: 11, marginTop: 2 },

  infoBlock: { paddingHorizontal: 16, gap: 5, marginBottom: 12 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  displayName: { fontSize: 17, fontWeight: '700' },
  roleBadge: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 3 },
  roleBadgeText: { fontSize: 11, fontWeight: '600' },
  username: { fontSize: 13 },
  niche: { fontSize: 13, fontWeight: '600' },
  bio: { fontSize: 14, lineHeight: 21 },
  bioMore: { fontSize: 13, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaLink: { fontSize: 13 },
  metaText: { fontSize: 13 },
  socialRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  socialIcon: { width: 28, height: 28, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },

  actionRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 14 },
  actionBtnOutline: { flex: 1, height: 36, borderWidth: 1, borderRadius: 10, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 5 },
  actionBtnOutlineText: { fontSize: 14, fontWeight: '600' },

  highlightsList: { paddingHorizontal: 16, paddingVertical: 14, gap: 14 },
  highlightAddWrap: { alignItems: 'center', gap: 5 },
  highlightAddCircle: { width: 70, height: 70, borderRadius: 35, borderWidth: 2, borderStyle: 'dashed' as any, alignItems: 'center', justifyContent: 'center' },
  highlightItemWrap: { alignItems: 'center', gap: 5 },
  highlightRing: { width: 70, height: 70, borderRadius: 35, borderWidth: 2.5, overflow: 'hidden', position: 'relative' },
  highlightThumb: { width: 62, height: 62, borderRadius: 31, margin: 2 },
  highlightPlayOverlay: { position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
  highlightLabel: { fontSize: 11, textAlign: 'center', maxWidth: 70 },

  // ── Annonces section ──────────────────────────────────────────────────────
  annoncesSection: { paddingHorizontal: 16, marginTop: 24, gap: 10 },
  annoncesSectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  annoncesSectionLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  annoncesSectionTitle: { fontSize: 15, fontWeight: '700' },
  annoncesCountBadge: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  annoncesCountText: { fontSize: 11, fontWeight: '700' },
  annoncesAddBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 7 },
  annoncesAddBtnText: { fontSize: 12, fontWeight: '700', color: '#fff' },

  annoncesEmpty: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: Radius.md, padding: 18, borderWidth: 1, borderStyle: 'dashed' as any },
  annoncesEmptyText: { fontSize: 13, fontWeight: '500' },

  annonceCard: { borderRadius: Radius.md, padding: 14, gap: 7, borderWidth: 1 },
  annonceCardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  annonceCatBadge: { borderRadius: 8, paddingHorizontal: 9, paddingVertical: 3, borderWidth: 1 },
  annonceCatText: { fontSize: 10, fontWeight: '700' },
  pausedBadge: { borderRadius: 8, paddingHorizontal: 9, paddingVertical: 3 },
  pausedText: { fontSize: 10, fontWeight: '600' },
  annonceCardTitle: { fontSize: 14, fontWeight: '700' },
  annonceCardDesc: { fontSize: 12, lineHeight: 17 },
  annonceCardPrice: { fontSize: 14, fontWeight: '800' },
  annonceCardActions: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 8, borderTopWidth: 1 },
  annonceActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 9 },
  annonceActionText: { fontSize: 11, fontWeight: '600' },

  // ── Tabs ──────────────────────────────────────────────────────────────────
  tabsRow: { flexDirection: 'row', borderTopWidth: 1, borderBottomWidth: 1, marginTop: 8 },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: {},
  tabText: { fontSize: 13, fontWeight: '500' },

  emptyTab: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 10 },
  emptyTabText: { fontSize: 14 },

  reviewsList: { padding: 16, gap: 10 },
  reviewCard: { borderRadius: 12, padding: 14, borderWidth: 1 },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  reviewAvatar: { width: 36, height: 36, borderRadius: 18 },
  reviewAuthor: { fontSize: 14, fontWeight: '600', marginBottom: 3 },
  reviewDate: { fontSize: 11 },
  reviewComment: { fontSize: 14, lineHeight: 20 },

  infoTab: { margin: 16, borderRadius: Radius.md, borderWidth: 1, overflow: 'hidden' },
  infoRowWrap: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13, borderBottomWidth: 1, gap: 10 },
  infoIcon: { fontSize: 16, width: 24, textAlign: 'center' },
  infoLabel: { flex: 1, fontSize: 14 },
  infoValue: { fontSize: 14, fontWeight: '600' },

  lightboxBg: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  lightboxClose: { position: 'absolute', top: 50, right: 20, zIndex: 10, padding: 8 },
  lightboxImg: { width: '100%', aspectRatio: 1 },
  lightboxDots: { position: 'absolute', bottom: 40, flexDirection: 'row', gap: 6 },
  lightboxDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.4)' },
  lightboxDotActive: { backgroundColor: '#fff', width: 18 },

  // ── Annonce modal ─────────────────────────────────────────────────────────
  modal: { flex: 1 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1 },
  modalTitle: { fontSize: 16, fontWeight: '800' },
  modalSaveBtn: { borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8 },
  modalSaveBtnText: { fontSize: 13, fontWeight: '700', color: '#fff' },
  modalBody: { padding: 20, gap: 4, paddingBottom: 60 },

  fieldLabel: { fontSize: 12, fontWeight: '600', marginTop: 14, marginBottom: 6 },
  fieldInput: { borderRadius: 13, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 11, fontSize: 15 },
  fieldInputMulti: { minHeight: 90, textAlignVertical: 'top' },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, borderWidth: 1.5, flexDirection: 'row', alignItems: 'center', gap: 5 },
  pillText: { fontSize: 12, fontWeight: '600' },
  networkDot: { width: 7, height: 7, borderRadius: 4 },
  photoPickerBtn: {
    borderRadius: 14, borderWidth: 1.5, overflow: 'hidden',
    height: 160, justifyContent: 'center', alignItems: 'center',
  },
  photoPreview: { width: '100%', height: '100%', position: 'absolute' },
  photoOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  photoOverlayText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  photoPlaceholder: { alignItems: 'center', gap: 6, padding: 20 },
  photoPlaceholderText: { fontSize: 14, fontWeight: '600' },
  photoPlaceholderSub: { fontSize: 11 },
  checkboxRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderRadius: 13, borderWidth: 1.5, padding: 14, marginTop: 6,
  },
  checkbox: {
    width: 22, height: 22, borderRadius: 6, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  checkboxLabel: { fontSize: 14, fontWeight: '600' },
  checkboxSub: { fontSize: 12, marginTop: 2 },
});
