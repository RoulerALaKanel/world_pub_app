import { useState, useCallback, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, Image,
  ActivityIndicator, FlatList, Alert,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useAuth } from '../../src/context/AuthContext';
import { supabase } from '../../src/lib/supabase';
import { Radius, Space, FontSize } from '../../src/lib/theme';
import { useTheme } from '../../src/theme/ThemeContext';
import {
  ChevronLeft, Check, MapPin, Star, MessageCircle,
  Heart, Share2, Grid3x3, Lock, MoreVertical,
} from 'lucide-react-native';
import { cachedQuery } from '../../src/lib/apiClient';
import { computeTotalFollowers, formatFollowers } from '../../src/utils/platformConfig';
import { CacheTTL } from '../../src/lib/cache';
import { InfluencerService } from '../../src/lib/database.types';
import type { SellerAnnonce } from '../../src/lib/annonces';
import { ServiceForSale } from '../../src/components/ServiceForSale';
import { canMessageUser, getOrCreateConversation } from '../../src/lib/messaging';
import { useTransactionsWith } from '../../src/hooks/useTransactionsWith';
import { BrandName } from '../../src/components/BrandName';
import { maskContactInfo } from '../../src/lib/masking';

import { useBlockedIds } from '../../src/lib/safety';
import { Highlight, HighlightCircle, HighlightViewer } from '../../src/components/Highlights';
import { SafetyMenu } from '../../src/components/SafetyMenu';
import { useAppWidth } from '../../src/lib/layout';
import { tr, locale } from '../../src/i18n/tr';
import { shortEuros } from '../../src/lib/money';

const PLATFORM_ICONS: Record<string, string> = {
  instagram: '📸', tiktok: '🎵', youtube: '▶', twitch: '🎮', snapchat: '👻', kick: '🟢',
};

interface DisplayUser {
  id: string;
  role: 'influencer' | 'merchant';
  name: string;
  username: string;
  avatar: string;
  cover: string;
  niche: string;
  bio: string;
  location: string;
  is_verified: boolean;
  verified_platform: string;
  rating: number;
  reviews_count: number;
  services_count: number;
  followers: string;
  followers_raw: number;
  joined_at: string;
  tags: string[];
  highlights: Highlight[];
}

function fmtNum(n: number) {
  if (!n) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

function dbProfileToDisplay(row: any): DisplayUser | null {
  if (!row) return null;
  return {
    id: row.id,
    role: row.role as 'influencer' | 'merchant',
    name: row.display_name || tr('Utilisateur'),
    username: row.username ? `@${row.username}` : '',
    avatar: row.avatar_url || '',
    cover: row.cover_url || '',
    niche: row.niche || '',
    bio: row.bio || '',
    location: row.location_display || row.location || '',
    is_verified: !!row.is_identity_verified,
    verified_platform: row.verified_platform || 'instagram',
    rating: Number(row.average_rating ?? 0),
    reviews_count: row.review_count ?? 0,
    services_count: 0,
    followers: (() => {
      const total = computeTotalFollowers((row.social_accounts as any[]) ?? []);
      return formatFollowers(total > 0 ? total : (row.total_followers || 0));
    })(),
    followers_raw: (() => {
      const total = computeTotalFollowers((row.social_accounts as any[]) ?? []);
      return total > 0 ? total : (row.total_followers || 0);
    })(),
    joined_at: row.created_at || '',
    tags: [],
    highlights: Array.isArray(row.highlights) ? row.highlights : [],
  };
}

export default function PublicProfileScreen() {
  const gridCell = (useAppWidth() - 4) / 3;
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user: currentUser, profile: currentProfile } = useAuth();
  const { theme, isDark } = useTheme();
  const { transactedWith } = useTransactionsWith();
  const currentUserRole = currentProfile?.role ?? 'influencer';

  const [user, setUser] = useState<DisplayUser | null>(null);
  const [services, setServices] = useState<InfluencerService[]>([]);
  const [annonces, setAnnonces] = useState<SellerAnnonce[]>([]);
  const [reviews, setReviews] = useState<any[]>([]);
  const [loadingDb, setLoadingDb] = useState(true);
  const [activeTab, setActiveTab] = useState(0);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [liked, setLiked] = useState(false);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const isBlocked = useBlockedIds().has(id ?? '');

  useState(() => {
    if (!id) { setLoadingDb(false); return; }
    (async () => {
      try {
        const [profileData, servicesData, reviewsData, annoncesData] = await Promise.all([
          cachedQuery(
            async () => {
              const { data, error } = await supabase
                .from('profiles')
                .select('*')
                .eq('id', id)
                .maybeSingle();
              if (error) throw error;
              return data;
            },
            { cacheKey: `public-profile:${id}`, cacheTTL: CacheTTL.MEDIUM }
          ),
          supabase
            .from('influencer_services')
            .select('*')
            .eq('influencer_id', id)
            .eq('is_active', true)
            .then(({ data }) => data || []),
          supabase
            .from('reviews')
            .select('*, reviewer:profiles!reviews_reviewer_id_fkey(display_name)')
            .eq('reviewed_id', id)
            .order('created_at', { ascending: false })
            .limit(10)
            .then(({ data }) => data || []),
          supabase
            .from('annonces')
            .select('id, user_id, title, description, price, price_type, image_url')
            .eq('user_id', id)
            .eq('status', 'active')
            .order('created_at', { ascending: false })
            .then(({ data }) => (data || []) as SellerAnnonce[]),
        ]);
        setUser(dbProfileToDisplay(profileData));
        setServices(servicesData);
        setReviews(reviewsData);
        setAnnonces(annoncesData);
      } catch {
        setUser(null);
      } finally {
        setLoadingDb(false);
      }
    })();
  });

  const [startingConv, setStartingConv] = useState(false);
  const [canMessage, setCanMessage] = useState<boolean | null>(null);

  const isOwnProfile = currentUser?.id === id;

  useEffect(() => {
    if (!id || !currentUser || isOwnProfile) return;
    canMessageUser(id).then(setCanMessage);
  }, [id, currentUser, isOwnProfile]);

  const handleContact = async () => {
    if (!currentUser || !user) return;
    setStartingConv(true);
    const result = await getOrCreateConversation(currentUser.id, user.id);
    setStartingConv(false);
    if (!result.allowed) {
      Alert.alert(tr('Transaction requise'), result.reason, [{ text: tr('Compris') }]);
      return;
    }
    router.push(`/(tabs)/messages/${result.conversationId}` as any);
  };


  if (loadingDb) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={theme.accent} />
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <View style={styles.notFoundWrap}>
          <Text style={[styles.notFoundTitle, { color: theme.textPrimary }]}>{tr('Profil introuvable')}</Text>
          <Text style={[styles.notFoundSub, { color: theme.textSecondary }]}>{tr('Cet utilisateur n\'existe pas ou a supprimé son compte.')}</Text>
          <TouchableOpacity style={[styles.backBtn, { backgroundColor: theme.accent }]} onPress={() => router.back()} activeOpacity={0.8}>
            <ChevronLeft size={18} color="#fff" strokeWidth={2.5} />
            <Text style={styles.backBtnText}>{tr('Retour')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const bio = user.bio || '';
  const bioLong = bio.length > 80;

  const shouldMask =
    currentUserRole === 'influencer' &&
    user.role === 'merchant' &&
    !transactedWith.has(user.id);

  const displayBio = shouldMask ? maskContactInfo(bio) : bio;

  // Only influencers sell: a brand's announcements are requests
  const forSale = user.role === 'influencer' ? annonces : [];

  const stats = [
    { label: tr('Abonnés'), value: user.followers || '0' },
    { label: tr('Note'), value: user.reviews_count > 0 ? `${user.rating.toFixed(1)}★` : '–' },
    { label: tr('Services'), value: String(services.length + forSale.length) },
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top']}>
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <ScrollView showsVerticalScrollIndicator={false}>

        {/* Cover + back button */}
        <View style={styles.coverWrap}>
          {user.cover
            ? <Image source={{ uri: user.cover }} style={styles.coverImg} resizeMode="cover" />
            : <View style={[styles.coverPlaceholder, { backgroundColor: theme.accent + '33' }]} />
          }
          <TouchableOpacity style={styles.headerBack} onPress={() => router.back()} activeOpacity={0.8}>
            <ChevronLeft size={22} color="#fff" strokeWidth={2.5} />
          </TouchableOpacity>
          {!isOwnProfile && (
            <TouchableOpacity style={[styles.headerBack, { left: 'auto', right: 16 }]} onPress={() => setSafetyOpen(true)}
              activeOpacity={0.8} accessibilityLabel={tr('Signaler ou bloquer')}>
              <MoreVertical size={22} color="#fff" strokeWidth={2.5} />
            </TouchableOpacity>
          )}
        </View>
        {!isOwnProfile && <SafetyMenu targetId={user.id} visible={safetyOpen} onClose={() => setSafetyOpen(false)} />}
        {isBlocked && (
          <Text style={[styles.metaText, { color: theme.danger, textAlign: 'center', padding: Space.md }]}>
            {tr('Vous avez bloqué cet utilisateur.')}
          </Text>
        )}

        {/* Avatar row */}
        <View style={styles.avatarRow}>
          <View style={[styles.avatarWrap, { borderColor: theme.background, backgroundColor: theme.surface }]}>
            {user.avatar
              ? <Image source={{ uri: user.avatar }} style={styles.avatarImg} resizeMode="cover" />
              : <View style={[styles.avatarFallback, { backgroundColor: theme.accent + '33' }]}>
                  <Text style={[styles.avatarInitial, { color: theme.accent }]}>{user.name[0].toUpperCase()}</Text>
                </View>
            }
            {user.is_verified && (
              <View style={[styles.verifiedDot, { backgroundColor: theme.accent, borderColor: theme.background }]}>
                <Check size={10} color="#fff" strokeWidth={3} />
              </View>
            )}
          </View>

          {/* Stats */}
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
            <BrandName
              name={user.name}
              role={user.role}
              currentUserRole={currentUserRole}
              hasTransaction={transactedWith.has(user.id)}
              style={[styles.displayName, { color: theme.textPrimary }]}
              showLockIcon={true}
            />
            {user.is_verified && user.verified_platform && (
              <View style={[styles.verifiedPill, { backgroundColor: theme.accent + '22', borderColor: theme.accent + '44' }]}>
                <Text style={styles.verifiedPillIcon}>{PLATFORM_ICONS[user.verified_platform]}</Text>
                <Text style={[styles.verifiedPillText, { color: theme.accent }]}>{tr('Vérifié')}</Text>
              </View>
            )}
          </View>

          {user.username ? <Text style={[styles.username, { color: theme.textSecondary }]}>{user.username}</Text> : null}
          {user.niche ? <Text style={[styles.niche, { color: theme.accentEnd }]}>{user.niche}</Text> : null}

          {displayBio.length > 0 && (
            <View>
              <Text style={[styles.bio, { color: theme.textPrimary }]} numberOfLines={bioExpanded ? undefined : 3}>{displayBio}</Text>
              {bioLong && !bioExpanded && (
                <TouchableOpacity onPress={() => setBioExpanded(true)}>
                  <Text style={[styles.bioMore, { color: theme.accent }]}>{tr('...voir plus')}</Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {user.location ? (
            <View style={styles.metaRow}>
              <MapPin size={13} color={theme.textSecondary} strokeWidth={2} />
              <Text style={[styles.metaText, { color: theme.textSecondary }]}>{user.location}</Text>
            </View>
          ) : null}

          {/* Tags */}
          {user.tags.length > 0 && (
            <View style={styles.tagsRow}>
              {user.tags.map(tag => (
                <View key={tag} style={[styles.tag, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                  <Text style={[styles.tagText, { color: theme.textSecondary }]}>{tag}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Stats bar */}
          <View style={[styles.statsBar, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.statsBarItem}>
              <Text style={[styles.statsBarVal, { color: theme.textPrimary }]}>{user.reviews_count}</Text>
              <Text style={[styles.statsBarLbl, { color: theme.textSecondary }]}>{tr('Avis')}</Text>
            </View>
          </View>
        </View>

        {/* Action buttons */}
        <View style={styles.actionRow}>
          {isOwnProfile ? (
            <>
              <TouchableOpacity
                style={[styles.actionBtnOutline, { backgroundColor: theme.surface, borderColor: theme.border }]}
                onPress={() => router.push('/screens/edit-profile' as any)}
                activeOpacity={0.8}
              >
                <Text style={[styles.actionBtnOutlineText, { color: theme.textPrimary }]}>{tr('Modifier le profil')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.actionBtnIcon, { backgroundColor: theme.surface, borderColor: theme.border }]} activeOpacity={0.8}>
                <Share2 size={16} color={theme.textPrimary} strokeWidth={2} />
              </TouchableOpacity>
            </>
          ) : (
            <>
              {canMessage === null && (
                <TouchableOpacity
                  style={[styles.actionBtnPrimary, { backgroundColor: theme.accent, opacity: 0.4 }]}
                  disabled
                  activeOpacity={1}
                >
                  <ActivityIndicator size="small" color="#fff" />
                  <Text style={styles.actionBtnPrimaryText}>{tr('Message')}</Text>
                </TouchableOpacity>
              )}
              {canMessage === true && (
                <TouchableOpacity
                  style={[styles.actionBtnPrimary, { backgroundColor: theme.accent, shadowColor: theme.accent }, startingConv && { opacity: 0.6 }]}
                  onPress={handleContact}
                  disabled={startingConv}
                  activeOpacity={0.8}
                >
                  {startingConv
                    ? <ActivityIndicator size="small" color="#fff" />
                    : <MessageCircle size={16} color="#fff" strokeWidth={2} />
                  }
                  <Text style={styles.actionBtnPrimaryText}>{tr('Contacter ')}{user.name.split(' ')[0]}</Text>
                </TouchableOpacity>
              )}
              {canMessage === false && (
                <TouchableOpacity
                  style={[styles.actionBtnPrimary, styles.actionBtnLocked, { backgroundColor: theme.surfaceSecondary, borderColor: theme.border }]}
                  onPress={() => Alert.alert(
                    tr('Transaction requise'),
                    tr('Effectuez d\'abord une transaction avec cet utilisateur pour pouvoir lui envoyer un message.'),
                    [{ text: tr('Compris') }]
                  )}
                  activeOpacity={0.8}
                >
                  <Lock size={16} color={theme.textMuted} strokeWidth={2} />
                  <Text style={[styles.actionBtnPrimaryText, { color: theme.textMuted }]}>{tr('Indisponible')}</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={[styles.actionBtnIcon, { backgroundColor: theme.surface, borderColor: theme.border }, liked && { borderColor: theme.danger + '60', backgroundColor: theme.danger + '15' }]}
                onPress={() => setLiked(v => !v)}
                activeOpacity={0.8}
              >
                <Heart
                  size={18}
                  color={liked ? theme.danger : theme.textPrimary}
                  fill={liked ? theme.danger : 'transparent'}
                  strokeWidth={2}
                />
              </TouchableOpacity>
            </>
          )}
        </View>

        {!isBlocked && user.highlights.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.highlightsList}>
            {user.highlights.map((hl, idx) => (
              <HighlightCircle key={hl.id} item={hl} onPress={() => setLightboxIdx(idx)} />
            ))}
          </ScrollView>
        )}

        {/* Tabs */}
        <View style={[styles.tabsRow, { borderTopColor: theme.border, borderBottomColor: theme.border }]}>
          {[tr('Services'), tr('Avis'), tr('Infos')].map((t, i) => (
            <TouchableOpacity
              key={t}
              style={[styles.tab, activeTab === i && [styles.tabActive, { borderBottomColor: theme.accent }]]}
              onPress={() => setActiveTab(i)}
              activeOpacity={0.75}
            >
              <Text style={[styles.tabText, { color: theme.textSecondary }, activeTab === i && { color: theme.textPrimary, fontWeight: '700' }]}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Tab: Services */}
        {activeTab === 0 && forSale.length > 0 && (
          <View style={{ gap: Space.md, padding: Space.md }}>
            {forSale.map(a => <ServiceForSale key={a.id} annonce={a} canBuy={!isOwnProfile && !isBlocked} />)}
          </View>
        )}
        {activeTab === 0 && (forSale.length === 0 || services.length > 0) && (
          services.length > 0 ? (
            <View style={styles.gridWrap}>
              {services.map(svc => (
                <TouchableOpacity key={svc.id} style={[styles.gridCell, { width: gridCell, height: gridCell }]} activeOpacity={0.85}>
                  <View style={[styles.gridImg, { backgroundColor: theme.surface, alignItems: 'center', justifyContent: 'center', padding: 6 }]}>
                    <Text style={{ fontSize: 11, color: theme.textSecondary, textAlign: 'center' }} numberOfLines={3}>{svc.title}</Text>
                  </View>
                  <View style={styles.gridOverlay}>
                    <Text style={styles.gridPrice}>{shortEuros(svc.price)}</Text>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          ) : (
            <View style={styles.emptyTab}>
              <Grid3x3 size={32} color={theme.textMuted} strokeWidth={1.5} />
              <Text style={[styles.emptyTabText, { color: theme.textMuted }]}>{tr('Aucun service publié')}</Text>
            </View>
          )
        )}

        {/* Tab: Reviews */}
        {activeTab === 1 && (
          reviews.length > 0 ? (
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
                          <Star
                            key={i}
                            size={12}
                            color={i <= Math.round(rv.rating) ? theme.gold : theme.border}
                            fill={i <= Math.round(rv.rating) ? theme.gold : 'transparent'}
                            strokeWidth={1.5}
                          />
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
          ) : (
            <View style={styles.emptyTab}>
              <Star size={32} color={theme.textMuted} strokeWidth={1.5} />
              <Text style={[styles.emptyTabText, { color: theme.textMuted }]}>{tr('Aucun avis pour l\'instant')}</Text>
            </View>
          )
        )}

        {/* Tab: Infos */}
        {activeTab === 2 && (
          <View style={[styles.infoTab, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <InfoRow icon="📍" label={tr('Localisation')} value={user.location || tr('Non renseigné')} theme={theme} />
            <InfoRow icon="⭐" label={tr('Note moyenne')} value={user.reviews_count > 0 ? `${user.rating.toFixed(1)} / 5` : tr('Aucun avis')} theme={theme} />
            <InfoRow icon="📅" label={tr('Membre depuis')} value={
              user.joined_at ? new Date(user.joined_at).toLocaleDateString(locale(), { month: 'long', year: 'numeric' }) : '—'
            } theme={theme} />
            {user.is_verified && (
              <InfoRow icon={PLATFORM_ICONS[user.verified_platform] || '✓'} label={tr('Vérifié sur')} value={
                user.verified_platform.charAt(0).toUpperCase() + user.verified_platform.slice(1)
              } theme={theme} />
            )}
          </View>
        )}

        <View style={{ height: 48 }} />
      </ScrollView>

      <HighlightViewer items={user.highlights} index={lightboxIdx} onClose={() => setLightboxIdx(null)} />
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

  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  notFoundWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  notFoundTitle: { fontSize: FontSize.xl, fontWeight: '700' },
  notFoundSub: { fontSize: FontSize.sm, textAlign: 'center' },
  backBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    marginTop: 8,
    paddingHorizontal: 20, paddingVertical: 11, borderRadius: Radius.md,
  },
  backBtnText: { color: '#fff', fontWeight: '700', fontSize: FontSize.md },

  coverWrap: { height: 200, position: 'relative' },
  coverImg: { width: '100%', height: '100%' },
  coverPlaceholder: { width: '100%', height: '100%' },
  headerBack: {
    position: 'absolute', top: 16, left: 14,
    backgroundColor: 'rgba(0,0,0,0.5)',
    width: 38, height: 38, borderRadius: 19,
    alignItems: 'center', justifyContent: 'center',
  },

  avatarRow: {
    flexDirection: 'row', alignItems: 'flex-end',
    paddingHorizontal: Space.md, marginTop: -44, marginBottom: 10, gap: 16,
  },
  avatarWrap: {
    width: 90, height: 90, borderRadius: 45,
    borderWidth: 3,
    position: 'relative',
    overflow: 'visible',
  },
  avatarImg: { width: 84, height: 84, borderRadius: 42 },
  avatarFallback: {
    width: 84, height: 84, borderRadius: 42,
    alignItems: 'center', justifyContent: 'center',
  },
  avatarInitial: { fontSize: 32, fontWeight: '800' },
  verifiedDot: {
    position: 'absolute', bottom: 2, right: 2,
    width: 22, height: 22, borderRadius: 11,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2,
  },
  statsRow: { flex: 1, flexDirection: 'row', justifyContent: 'space-around', paddingBottom: 8 },
  statCol: { flex: 1, alignItems: 'center' },
  statColBorder: { borderRightWidth: 1 },
  statValue: { fontSize: 18, fontWeight: '700' },
  statLabel: { fontSize: 11, marginTop: 2 },

  infoBlock: { paddingHorizontal: Space.md, gap: 6, marginBottom: 12 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  displayName: { fontSize: 19, fontWeight: '800' },
  verifiedPill: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    borderRadius: 20,
    paddingHorizontal: 9, paddingVertical: 3,
    borderWidth: 1,
  },
  verifiedPillIcon: { fontSize: 12 },
  verifiedPillText: { fontSize: 11, fontWeight: '700' },
  username: { fontSize: 13 },
  niche: { fontSize: 13, fontWeight: '600' },
  bio: { fontSize: 14, lineHeight: 21 },
  bioMore: { fontSize: 13, marginTop: 2 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { fontSize: 13 },

  tagsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  tag: {
    paddingHorizontal: 10, paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
  },
  tagText: { fontSize: 12 },

  statsBar: {
    flexDirection: 'row', alignItems: 'center',
    borderRadius: Radius.md,
    borderWidth: 1,
    paddingVertical: 10, marginTop: 6,
  },
  statsBarItem: { flex: 1, alignItems: 'center' },
  statsBarDivider: { width: 1, height: 28 },
  statsBarVal: { fontSize: 14, fontWeight: '700' },
  statsBarLbl: { fontSize: 11, marginTop: 2 },

  actionRow: { flexDirection: 'row', gap: 8, paddingHorizontal: Space.md, marginBottom: 14 },
  actionBtnPrimary: {
    flex: 1, height: 42,
    borderRadius: Radius.md, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 7,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4, shadowRadius: 10, elevation: 6,
  },
  actionBtnLocked: {
    borderWidth: 1,
    shadowOpacity: 0,
    elevation: 0,
  },
  actionBtnPrimaryText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  actionBtnOutline: {
    flex: 1, height: 42,
    borderWidth: 1,
    borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center',
  },
  actionBtnOutlineText: { fontSize: 14, fontWeight: '600' },
  actionBtnIcon: {
    width: 42, height: 42,
    borderWidth: 1,
    borderRadius: Radius.md, alignItems: 'center', justifyContent: 'center',
  },

  tabsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  tab: {
    flex: 1, paddingVertical: 12, alignItems: 'center',
    borderBottomWidth: 2, borderBottomColor: 'transparent',
  },
  tabActive: {},
  tabText: { fontSize: 13, fontWeight: '500' },

  gridWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 1.5 },
  gridCell: { position: 'relative' },
  gridImg: { width: '100%', height: '100%' },
  gridOverlay: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(0,0,0,0.55)', padding: 6,
  },
  gridPrice: { fontSize: 13, fontWeight: '700', color: '#fff', textAlign: 'center' },

  emptyTab: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48, gap: 10 },
  emptyTabText: { fontSize: 14 },

  reviewsList: { padding: Space.md, gap: 10 },
  reviewCard: {
    borderRadius: Radius.md,
    padding: 14, borderWidth: 1,
  },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  reviewAvatar: { width: 36, height: 36, borderRadius: 18 },
  reviewAuthor: { fontSize: 14, fontWeight: '600', marginBottom: 3 },
  reviewDate: { fontSize: 11 },
  reviewComment: { fontSize: 14, lineHeight: 20 },

  infoTab: {
    margin: Space.md,
    borderRadius: Radius.md, borderWidth: 1, overflow: 'hidden',
  },
  infoRowWrap: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: Space.md, paddingVertical: 13,
    borderBottomWidth: 1, gap: 10,
  },
  infoIcon: { fontSize: 16, width: 24, textAlign: 'center' },
  infoLabel: { flex: 1, fontSize: 14 },
  infoValue: { fontSize: 14, fontWeight: '600' },

  highlightsList: { paddingHorizontal: Space.md, paddingVertical: 14, gap: 14 },
});
