// Données de test pour la base locale SQLite (local-db/server.mjs).
// Comptes de test (local uniquement) :
//   admin / admin                         → marchand, onboarding terminé, administrateur (retraits)
//   influenceur@test.local / test1234     → influenceur, onboarding terminé
// Scénario : une commande livrée (à valider par admin), une en attente (à accepter par l'influenceuse)
// Montants en centimes, comme en production.

const ago = (days) => new Date(Date.now() - days * 86_400_000).toISOString();

export function seed({ insertRow, createAuthUser, store }) {
  // Packs de commission (remises de 20261127130000_fees_10_percent_each_side)
  [
    [1, 'Pack Starter', 250, 0.015, '-1,5 %'],
    [2, 'Pack Essentiel', 500, 0.03, '-3 %'],
    [3, 'Pack Business', 1000, 0.06, '-6 %'],
    [4, 'Pack Premium', 1500, 0.085, '-8,5 %'],
  ].forEach(([id, label, price_euros, discount, display_discount]) =>
    insertRow('commission_packs', { id, label, price_euros, discount, display_discount }));

  const admin = createAuthUser('admin', 'admin', { display_name: 'Admin Test' });
  const inf = createAuthUser('influenceur@test.local', 'test1234', { display_name: 'Léa Test' });

  insertRow('profiles', {
    id: admin.id, role: 'merchant', display_name: 'Admin Test', bio: 'Compte marchand de test (local).',
    location: 'Paris', niche: 'mode', category: 'mode', onboarding_completed: true, verified_badge: true, is_admin: true,
    is_identity_verified: true,
  });
  insertRow('profiles', {
    id: inf.id, role: 'influencer', display_name: 'Léa Test', bio: 'Créatrice lifestyle & mode (compte de test).',
    avatar_url: 'https://i.pravatar.cc/150?img=47', location: 'Lyon', niche: 'lifestyle', category: 'lifestyle',
    onboarding_completed: true, verified_badge: true, is_identity_verified: true,
    followers_count: 48_000, total_followers: 48_000, total_avg_views: 12_500, avg_engagement_rate: 4.2,
    influencer_score: 72, influencer_category: 'micro', platforms_connected: ['instagram', 'tiktok'],
    social_links: { instagram: 'https://instagram.com/lea.test' },
    social_stats: { instagram: { followers: 32_000, avg_views: 9_000, engagement_rate: 4.5 }, tiktok: { followers: 16_000, avg_views: 16_000, engagement_rate: 3.9 } },
    average_rating: 4.8, review_count: 2,
  });

  // Wallets créés par createAuthUser → on les crédite
  const walletOf = (uid) => store.all('wallets').find((w) => w.user_id === uid);
  store.put('wallets', { ...walletOf(admin.id), balance: 50_000, total_spent: 12_000 });
  store.put('wallets', { ...walletOf(inf.id), balance: 18_500, pending_balance: 40_500 + 13_500, total_earned: 22_500 });
  insertRow('user_personal_data', { user_id: inf.id, first_name: 'Léa', last_name: 'Test', iban: 'FR7630006000011234567890189', bic: 'AGRIFRPP', bank_name: 'Banque Test', account_holder: 'Léa Test', rib_verified: false });

  // Offres
  insertRow('influencer_services', { influencer_id: inf.id, type: 'reel', title: 'Reel Instagram 30s', description: 'Reel dédié avec mention de la marque.', price: 45_000, delivery_days: 5, is_active: true });
  insertRow('influencer_services', { influencer_id: inf.id, type: 'story', title: 'Pack 3 stories', description: '3 stories avec lien swipe-up.', price: 15_000, delivery_days: 2, is_active: true });
  const annonce = insertRow('annonces', { user_id: inf.id, title: 'Collab lifestyle — Reel + Stories', description: 'Mise en avant de votre produit sur Instagram et TikTok.', category: 'lifestyle', price: 60_000, price_type: 'fixed', status: 'active' });
  insertRow('annonces', { user_id: inf.id, title: 'UGC vidéo produit', description: 'Vidéo UGC réutilisable dans vos publicités.', category: 'ugc', price: 25_000, price_type: 'fixed', status: 'active' });
  insertRow('featured_boosts', { user_id: inf.id, bid_amount: 2_000, is_active: true, expires_at: ago(-7) });

  // Campagne + commande + facture côté marchand
  const campaign = insertRow('campaigns', { merchant_id: admin.id, title: 'Lancement collection été', description: 'Campagne de notoriété pour la nouvelle collection.', objective: 'awareness', budget: 300_000, niche_target: 'mode', category_target: 'micro', status: 'active', deadline: ago(-30) });
  insertRow('campaign_roi', { merchant_id: admin.id, campaign_id: campaign.id, actual_reach: 85_000, actual_impressions: 210_000, actual_engagement_rate: 4.1, actual_conversions: 310, actual_revenue: 132_000, actual_spend: 45_000, roi_percent: 193, performance_vs_prediction: {}, notes: '' });
  // Commandes (merchant_id = acheteur, influencer_id = vendeur), 10 % retenus au vendeur + 10 % de frais acheteur
  const item = (title, price) => [{ annonce_id: annonce.id, title, unit_price: price, quantity: 1 }];
  const order = insertRow('orders', { merchant_id: admin.id, influencer_id: inf.id, campaign_id: campaign.id, status: 'delivered',
    total_price: 45_000, commission_rate: 0.10, commission_amount: 4_500, buyer_fee_rate: 0.10, buyer_fee_amount: 4_500, source: 'cart', flash_offer_id: null,
    items: item('Reel Instagram 30s', 45_000), message: 'Reel pour la collection été', delivered_at: ago(0), completed_at: null, cancelled_at: null });
  insertRow('transactions', { user_id: admin.id, type: 'escrow_in', direction: 'debit', amount: 49_500, status: 'completed', order_id: order.id, invoice_id: null, description: 'Paiement sous séquestre : Reel Instagram 30s', metadata: { price: 45_000, buyer_fee: 4_500 } });
  insertRow('transactions', { user_id: inf.id, type: 'escrow_in', direction: 'credit', amount: 40_500, status: 'pending', order_id: order.id, invoice_id: null, description: 'Commande reçue, en attente de validation : Reel Instagram 30s', metadata: { commission: 4_500 } });
  const order2 = insertRow('orders', { merchant_id: admin.id, influencer_id: inf.id, campaign_id: null, status: 'pending',
    total_price: 15_000, commission_rate: 0.10, commission_amount: 1_500, buyer_fee_rate: 0.10, buyer_fee_amount: 1_500, source: 'cart', flash_offer_id: null,
    items: item('Pack 3 stories', 15_000), message: '', delivered_at: null, completed_at: null, cancelled_at: null });
  insertRow('transactions', { user_id: admin.id, type: 'escrow_in', direction: 'debit', amount: 16_500, status: 'completed', order_id: order2.id, invoice_id: null, description: 'Paiement sous séquestre : Pack 3 stories', metadata: { price: 15_000, buyer_fee: 1_500 } });
  insertRow('transactions', { user_id: inf.id, type: 'escrow_in', direction: 'credit', amount: 13_500, status: 'pending', order_id: order2.id, invoice_id: null, description: 'Commande reçue, en attente de validation : Pack 3 stories', metadata: { commission: 1_500 } });

  // Retrait en attente (déjà débité du solde), à traiter dans Paramètres > Administration
  insertRow('transactions', { user_id: inf.id, type: 'withdrawal', direction: 'debit', amount: 8_000, status: 'pending', order_id: null, invoice_id: null, description: 'Retrait vers IBAN ••0189', metadata: { iban_last4: '0189' } });

  // Offre flash de l'influenceuse
  insertRow('flash_offers', { seller_id: inf.id, type: 'service', title: 'Story express 24 h', description: 'Une story dédiée publiée sous 24 h.', original_price: 15_000, flash_price: 9_000, valid_until: ago(-3), status: 'active', niche: 'lifestyle', tags: [], delivery_days: 1, views_count: 0, saves_count: 0 });

  // Panier
  insertRow('cart_items', { buyer_id: admin.id, annonce_id: annonce.id, seller_id: inf.id, quantity: 1, added_at: ago(0) });

  // Messagerie
  const conv = insertRow('conversations', { participant_a: admin.id, participant_b: inf.id, last_message_at: ago(0) });
  insertRow('messages', { conversation_id: conv.id, sender_id: admin.id, content: 'Bonjour Léa, ton profil nous intéresse pour notre campagne été !', is_read: true, created_at: ago(1) });
  insertRow('messages', { conversation_id: conv.id, sender_id: inf.id, content: 'Avec plaisir ! Je vous envoie une proposition aujourd’hui.', is_read: false, created_at: ago(0) });

  // Notifications
  insertRow('notifications', { user_id: admin.id, type: 'message', title: 'Nouveau message', body: 'Léa Test vous a répondu.', link: `/messages/${conv.id}`, is_read: false });
  insertRow('notifications', { user_id: admin.id, type: 'order', title: 'Commande en cours', body: 'Votre commande Reel Instagram est en cours.', link: '', is_read: true });
  insertRow('notifications', { user_id: inf.id, type: 'order', title: 'Nouvelle commande', body: 'Admin Test a commandé un Reel Instagram.', link: '', is_read: false });

  // Avis
  insertRow('reviews', { reviewer_id: admin.id, reviewed_id: inf.id, rating: 5, comment: 'Super collaboration, très professionnelle.' });
  insertRow('reviews', { reviewer_id: admin.id, reviewed_id: inf.id, rating: 4.6, comment: 'Contenu de qualité, livré à temps.' });
}
