// JavaScript mirror of the SQL RPCs, for the local SQLite mock only.
// Source of truth: supabase/migrations/*.sql — keep behaviour in sync with
// 20261126120000_secure_money_flows_and_orders.sql and
// 20260503204651_update_commission_rate_to_175.sql and
// 20261127120000_commission_pack_subscriptions.sql and
// 20261127130000_fees_10_percent_each_side.sql.
// Mirrors src/lib/commission.ts (seller 10 %, exclusive = half; buyer fee 10 % on top)

const COMMISSION = { standard: 0.10, exclusive: 0.05 };
const BUYER_FEE_RATE = 0.10;
const buyerFee = (price) => Math.round(price * BUYER_FEE_RATE);

const ORDER_TRANSITIONS = new Set([
  'seller:pending:accepted', 'seller:pending:cancelled', 'seller:accepted:in_progress',
  'seller:accepted:delivered', 'seller:in_progress:delivered',
  'buyer:pending:cancelled', 'buyer:delivered:completed', 'buyer:delivered:in_progress',
]);

const fail = (error) => ({ success: false, error });
const euros = (cents) => `${(cents / 100).toFixed(2).replace('.', ',')} €`;

export function createRpcs({ store, insertRow, now, nextCounter }) {
  const walletOf = (uid) => store.all('wallets').find((w) => w.user_id === uid) || null;
  const updateWallet = (uid, fn) => {
    const w = walletOf(uid);
    if (w) store.put('wallets', { ...w, ...fn(w), updated_at: now() });
  };
  const isAdmin = (uid) => !!uid && store.get('profiles', uid)?.is_admin === true;
  const notify = (user_id, type, title, body = '', link = '') =>
    insertRow('notifications', { user_id, type, title, body, link, is_read: false });
  const tx = (row) => insertRow('transactions', { metadata: {}, order_id: null, invoice_id: null, ...row });

  const ensureConversation = (a, b) => {
    const found = store.all('conversations').find(
      (c) => (c.participant_a === a && c.participant_b === b) || (c.participant_a === b && c.participant_b === a));
    return found ?? insertRow('conversations', { participant_a: a, participant_b: b, last_message_at: now() });
  };

  const rateFor = (uid) => {
    const w = walletOf(uid);
    const base = w?.is_exclusive ? COMMISSION.exclusive : COMMISSION.standard;
    const live = w?.active_pack_id && w.pack_expires_at && new Date(w.pack_expires_at) > new Date();
    const pack = live ? store.get('commission_packs', w.active_pack_id) : null;
    return Math.max(0, +(base - (pack?.discount ?? 0)).toFixed(4));
  };
  const oneMonthFrom = (date) => { const d = new Date(date); d.setMonth(d.getMonth() + 1); return d.toISOString(); };

  const createPaidOrder = ({ buyer, seller, items, price, note, source, title, flashOfferId = null }) => {
    const rate = rateFor(seller);
    const commission = Math.round(price * rate);
    const fee = buyerFee(price);
    const order = insertRow('orders', {
      merchant_id: buyer, influencer_id: seller, campaign_id: null, items, total_price: price,
      status: 'pending', message: note ?? '', commission_rate: rate, commission_amount: commission,
      buyer_fee_rate: BUYER_FEE_RATE, buyer_fee_amount: fee,
      source, flash_offer_id: flashOfferId, delivered_at: null, completed_at: null, cancelled_at: null,
    });
    updateWallet(buyer, (w) => ({ balance: w.balance - (price + fee) }));
    updateWallet(seller, (w) => ({ pending_balance: w.pending_balance + (price - commission) }));
    tx({ user_id: buyer, type: 'escrow_in', direction: 'debit', amount: price + fee, status: 'completed', order_id: order.id,
      description: `Paiement sous séquestre : ${title}`, metadata: { source, price, buyer_fee: fee, buyer_fee_rate: BUYER_FEE_RATE } });
    tx({ user_id: seller, type: 'escrow_in', direction: 'credit', amount: price - commission, status: 'pending',
      order_id: order.id, description: `Commande reçue, en attente de validation : ${title}`,
      metadata: { commission, commission_rate: rate } });
    ensureConversation(buyer, seller);
    notify(seller, 'order', 'Nouvelle commande', title, '/orders');
    return order;
  };

  const escrowTx = (order) => store.all('transactions').find(
    (t) => t.order_id === order.id && t.user_id === order.influencer_id && t.type === 'escrow_in' && t.status === 'pending');

  const refundOrder = (order) => {
    const net = order.total_price - order.commission_amount;
    const fee = order.buyer_fee_amount ?? 0;
    const kept = Math.floor(fee / 2); // World Pub keeps half the buyer fee
    const refund = order.total_price + fee - kept;
    updateWallet(order.merchant_id, (w) => ({ balance: w.balance + refund }));
    updateWallet(order.influencer_id, (w) => ({ pending_balance: Math.max(0, w.pending_balance - net) }));
    tx({ user_id: order.merchant_id, type: 'refund', direction: 'credit', amount: refund, status: 'completed',
      order_id: order.id, metadata: { buyer_fee_kept: kept },
      description: kept > 0 ? 'Remboursement de commande annulée (50 % des frais de service conservés)' : 'Remboursement de commande annulée' });
    const pending = escrowTx(order);
    if (pending) store.put('transactions', { ...pending, status: 'cancelled' });
  };

  const generateInvoice = (order) => {
    const existing = store.all('invoices').find((i) => i.order_id === order.id);
    if (existing) return existing;
    const n = nextCounter('invoice_number');
    return insertRow('invoices', {
      invoice_number: `INV-${new Date().getFullYear()}-${String(n).padStart(6, '0')}`,
      order_id: order.id, merchant_id: order.merchant_id, influencer_id: order.influencer_id,
      subtotal: order.total_price, commission_rate: order.commission_rate, commission_amount: order.commission_amount,
      buyer_fee_amount: order.buyer_fee_amount ?? 0,
      total: order.total_price - order.commission_amount, status: 'issued', items: order.items, pdf_url: null,
      issued_at: now(),
    });
  };

  const completeOrder = (order) => {
    const net = order.total_price - order.commission_amount;
    updateWallet(order.influencer_id, (w) => ({
      pending_balance: Math.max(0, w.pending_balance - net), balance: w.balance + net, total_earned: w.total_earned + net,
    }));
    updateWallet(order.merchant_id, (w) => ({ total_spent: w.total_spent + order.total_price + (order.buyer_fee_amount ?? 0) }));
    const pending = escrowTx(order);
    if (pending) store.put('transactions', { ...pending, status: 'completed' });
    tx({ user_id: order.influencer_id, type: 'commission', direction: 'debit', amount: order.commission_amount,
      status: 'completed', order_id: order.id, description: 'Frais de service World Pub',
      metadata: { commission_rate: order.commission_rate } });

    const referral = store.all('referrals').find((r) => r.referred_id === order.influencer_id && r.status === 'active');
    const bonus = referral ? Math.round(order.commission_amount * 0.1) : 0;
    if (referral && bonus > 0) {
      updateWallet(referral.referrer_id, (w) => ({ balance: w.balance + bonus, total_earned: w.total_earned + bonus }));
      store.put('referrals', { ...referral, total_earned: (referral.total_earned ?? 0) + bonus,
        total_bonus_earned: (referral.total_bonus_earned ?? 0) + bonus });
      tx({ user_id: referral.referrer_id, type: 'referral_bonus', direction: 'credit', amount: bonus,
        status: 'completed', order_id: order.id, description: 'Bonus parrainage : 10 % des frais de service' });
    }
    const seller = store.get('profiles', order.influencer_id);
    const buyer = store.get('profiles', order.merchant_id);
    insertRow('collaboration_history', {
      order_id: order.id, merchant_id: order.merchant_id, influencer_id: order.influencer_id,
      influencer_name: seller?.display_name ?? '', merchant_name: buyer?.display_name ?? '',
      total_price: order.total_price, status: 'completed', campaign_id: null,
      services_summary: (order.items ?? []).map((i) => i.title ?? ''), completed_at: now(),
    });
    generateInvoice(order);
  };

  const STATUS_TITLES = {
    accepted: 'Commande acceptée', in_progress: 'Commande en cours', delivered: 'Commande livrée : à valider',
    completed: 'Commande validée, paiement libéré', cancelled: 'Commande annulée',
  };

  return {
    get_effective_commission_rate({ p_user_id }) {
      return rateFor(p_user_id);
    },

    activate_commission_pack({ p_pack_id }, uid) {
      if (!uid) return fail('Non authentifié');
      const pack = store.get('commission_packs', p_pack_id);
      if (!pack) return fail('Pack introuvable');
      const w = walletOf(uid);
      if (!w) return fail('Portefeuille introuvable');
      // Same pack, period still running: resume renewal without charging again
      if (w.active_pack_id === pack.id && w.pack_expires_at && new Date(w.pack_expires_at) > new Date()) {
        updateWallet(uid, () => ({ pack_auto_renew: true }));
        return { success: true, pack_id: pack.id, resumed: true, expires_at: w.pack_expires_at, new_rate: rateFor(uid) };
      }
      const cost = pack.price_euros * 100;
      if (w.balance < cost) return fail('Solde insuffisant');
      const expires = oneMonthFrom(new Date());
      updateWallet(uid, (x) => ({ balance: x.balance - cost, total_spent: x.total_spent + cost,
        active_pack_id: pack.id, pack_expires_at: expires, pack_auto_renew: true }));
      tx({ user_id: uid, type: 'commission', direction: 'debit', amount: cost, status: 'completed',
        description: `Abonnement ${pack.label} (1 mois)`, metadata: { pack_id: pack.id, period_end: expires } });
      return { success: true, pack_id: pack.id, resumed: false, expires_at: expires, new_rate: rateFor(uid) };
    },

    cancel_commission_pack(_args, uid) {
      if (!uid) return fail('Non authentifié');
      const w = walletOf(uid);
      if (!w?.active_pack_id || !w.pack_expires_at || new Date(w.pack_expires_at) <= new Date()) {
        return fail('Aucun abonnement actif');
      }
      updateWallet(uid, () => ({ pack_auto_renew: false }));
      return { success: true, expires_at: w.pack_expires_at };
    },

    // Service role / pg_cron in production; the local server runs it every minute
    renew_commission_packs() {
      let renewed = 0;
      const end = { active_pack_id: null, pack_expires_at: null, pack_auto_renew: false };
      for (const w of store.all('wallets')) {
        if (!w.active_pack_id || !w.pack_expires_at || new Date(w.pack_expires_at) > new Date()) continue;
        const pack = store.get('commission_packs', w.active_pack_id);
        const cost = (pack?.price_euros ?? 0) * 100;
        if (!w.pack_auto_renew || !pack) {
          updateWallet(w.user_id, () => end);
          notify(w.user_id, 'declined', 'Abonnement terminé', 'Votre pack de réduction des frais a pris fin.', '/wallet');
        } else if (w.balance < cost) {
          updateWallet(w.user_id, () => end);
          notify(w.user_id, 'declined', 'Abonnement non renouvelé',
            `Solde insuffisant pour renouveler ${pack.label}. Rechargez votre portefeuille puis réactivez-le.`, '/wallet');
        } else {
          const from = Math.max(new Date(w.pack_expires_at).getTime(), Date.now() - 86_400_000);
          const expires = oneMonthFrom(from);
          updateWallet(w.user_id, (x) => ({ balance: x.balance - cost, total_spent: x.total_spent + cost, pack_expires_at: expires }));
          tx({ user_id: w.user_id, type: 'commission', direction: 'debit', amount: cost, status: 'completed',
            description: `Renouvellement ${pack.label} (1 mois)`, metadata: { pack_id: pack.id, period_end: expires } });
          renewed += 1;
        }
      }
      return renewed;
    },

    can_message({ other_user_id }, uid) {
      return store.all('orders').some((o) =>
        (o.merchant_id === uid && o.influencer_id === other_user_id) || (o.merchant_id === other_user_id && o.influencer_id === uid));
    },

    checkout_cart({ p_note = '' }, uid) {
      if (!uid) return fail('Non authentifié');
      const w = walletOf(uid);
      if (!w) return fail('Portefeuille introuvable');
      const lines = store.all('cart_items')
        .filter((c) => c.buyer_id === uid)
        .map((c) => ({ c, a: store.get('annonces', c.annonce_id) }))
        .filter(({ a }) => a && a.status === 'active' && a.user_id !== uid);
      // Fee rounded per order, like createPaidOrder
      const total = lines.reduce((s, { c, a }) => { const p = a.price * (c.quantity ?? 1); return s + p + buyerFee(p); }, 0);
      if (total <= 0) return fail('Panier vide');
      if (w.balance < total) return fail('Solde insuffisant');
      const ids = lines.map(({ c, a }) => createPaidOrder({
        buyer: uid, seller: a.user_id, price: a.price * (c.quantity ?? 1), note: p_note, source: 'cart', title: a.title,
        items: [{ annonce_id: a.id, title: a.title, unit_price: a.price, quantity: c.quantity ?? 1 }],
      }).id);
      store.all('cart_items').filter((c) => c.buyer_id === uid).forEach((c) => store.del('cart_items', c.id));
      return { success: true, order_ids: ids, total };
    },

    purchase_flash_offer({ p_offer_id }, uid) {
      if (!uid) return fail('Non authentifié');
      const offer = store.get('flash_offers', p_offer_id);
      if (!offer || offer.status !== 'active' || new Date(offer.valid_until) < new Date()) return fail('Offre expirée ou déjà vendue');
      if (offer.seller_id === uid) return fail('Vous ne pouvez pas acheter votre propre offre');
      const w = walletOf(uid);
      if (!w || w.balance < offer.flash_price + buyerFee(offer.flash_price)) return fail('Solde insuffisant');
      const order = createPaidOrder({
        buyer: uid, seller: offer.seller_id, price: offer.flash_price, note: '', source: 'flash', title: offer.title,
        flashOfferId: offer.id, items: [{ flash_offer_id: offer.id, title: offer.title, unit_price: offer.flash_price, quantity: 1 }],
      });
      store.put('flash_offers', { ...offer, status: 'sold' });
      return { success: true, order_id: order.id };
    },

    update_order_status({ p_order_id, p_status }, uid) {
      if (!uid) return fail('Non authentifié');
      const order = store.get('orders', p_order_id);
      if (!order) return fail('Commande introuvable');
      const actor = order.influencer_id === uid ? 'seller' : order.merchant_id === uid ? 'buyer' : null;
      if (!actor) return fail('Accès refusé');
      if (!ORDER_TRANSITIONS.has(`${actor}:${order.status}:${p_status}`)) return fail('Action impossible pour cette commande');
      const ts = now();
      const updated = store.put('orders', {
        ...order, status: p_status, updated_at: ts,
        delivered_at: p_status === 'delivered' ? ts : order.delivered_at,
        completed_at: p_status === 'completed' ? ts : order.completed_at,
        cancelled_at: p_status === 'cancelled' ? ts : order.cancelled_at,
      });
      if (p_status === 'cancelled') refundOrder(updated);
      if (p_status === 'completed') completeOrder(updated);
      const other = actor === 'seller' ? order.merchant_id : order.influencer_id;
      notify(other, p_status === 'accepted' ? 'accepted' : p_status === 'cancelled' ? 'declined' : 'order',
        STATUS_TITLES[p_status], order.items?.[0]?.title ?? 'Commande', '/orders');
      return { success: true, status: p_status };
    },

    propose_order_price({ p_order_id, p_price, p_message = '' }, uid) {
      const order = store.get('orders', p_order_id);
      if (!order || ![order.merchant_id, order.influencer_id].includes(uid)) return fail('Accès refusé');
      if (order.status !== 'pending') return fail('Le prix ne se négocie que tant que la commande est en attente');
      if (!p_price || p_price < 100) return fail('Prix minimum : 1 €');
      const hasOffer = store.all('negotiations').some((n) => n.order_id === order.id && ['offer', 'counter_offer'].includes(n.type));
      insertRow('negotiations', { order_id: order.id, sender_id: uid, type: hasOffer ? 'counter_offer' : 'offer',
        proposed_price: p_price, message: p_message ?? '', is_read: false });
      notify(uid === order.merchant_id ? order.influencer_id : order.merchant_id, 'offer', 'Nouvelle proposition de prix', euros(p_price), '/orders');
      return { success: true };
    },

    respond_order_offer({ p_negotiation_id, p_accept }, uid) {
      const neg = store.get('negotiations', p_negotiation_id);
      if (!neg || !['offer', 'counter_offer'].includes(neg.type)) return fail('Proposition introuvable');
      const order = store.get('orders', neg.order_id);
      if (![order.merchant_id, order.influencer_id].includes(uid) || uid === neg.sender_id) return fail("Seule l'autre partie peut répondre");
      if (order.status !== 'pending') return fail("La commande n'est plus en attente");
      if (store.all('negotiations').some((n) => n.order_id === order.id && n.created_at > neg.created_at)) {
        return fail('Une proposition plus récente existe');
      }
      if (!p_accept) {
        insertRow('negotiations', { order_id: order.id, sender_id: uid, type: 'decline', proposed_price: neg.proposed_price, message: '', is_read: false });
        notify(neg.sender_id, 'declined', 'Proposition refusée', '', '/orders');
        return { success: true };
      }
      const newComm = Math.round(neg.proposed_price * order.commission_rate);
      const newFee = Math.round(neg.proposed_price * (order.buyer_fee_rate ?? 0));
      const delta = (neg.proposed_price + newFee) - (order.total_price + (order.buyer_fee_amount ?? 0));
      const netDelta = (neg.proposed_price - newComm) - (order.total_price - order.commission_amount);
      if (delta > 0 && walletOf(order.merchant_id).balance < delta) return fail("Solde de l'acheteur insuffisant pour ce prix");
      updateWallet(order.merchant_id, (w) => ({ balance: w.balance - delta }));
      updateWallet(order.influencer_id, (w) => ({ pending_balance: Math.max(0, w.pending_balance + netDelta) }));
      const pending = escrowTx(order);
      if (pending) store.put('transactions', { ...pending, amount: pending.amount + netDelta });
      if (delta !== 0) {
        tx({ user_id: order.merchant_id, type: delta > 0 ? 'escrow_in' : 'refund', direction: delta > 0 ? 'debit' : 'credit',
          amount: Math.abs(delta), status: 'completed', order_id: order.id, description: 'Ajustement après négociation' });
      }
      store.put('orders', { ...order, total_price: neg.proposed_price, commission_amount: newComm, buyer_fee_amount: newFee, updated_at: now() });
      insertRow('negotiations', { order_id: order.id, sender_id: uid, type: 'accept', proposed_price: neg.proposed_price, message: '', is_read: false });
      notify(neg.sender_id, 'accepted', 'Proposition acceptée', euros(neg.proposed_price), '/orders');
      return { success: true, total_price: neg.proposed_price };
    },

    submit_review({ p_order_id, p_rating, p_comment = '' }, uid) {
      const order = store.get('orders', p_order_id);
      if (!order || ![order.merchant_id, order.influencer_id].includes(uid)) return fail('Accès refusé');
      if (order.status !== 'completed') return fail('Vous pourrez laisser un avis une fois la commande validée');
      if (!(p_rating >= 1 && p_rating <= 5)) return fail('La note doit être comprise entre 1 et 5');
      const other = uid === order.merchant_id ? order.influencer_id : order.merchant_id;
      if (store.all('reviews').some((r) => r.reviewer_id === uid && r.reviewed_id === other && r.order_id === order.id)) {
        return fail('Vous avez déjà laissé un avis pour cette commande');
      }
      insertRow('reviews', { reviewer_id: uid, reviewed_id: other, order_id: order.id, rating: p_rating, comment: String(p_comment ?? '').slice(0, 1000) });
      const received = store.all('reviews').filter((r) => r.reviewed_id === other);
      const profile = store.get('profiles', other);
      if (profile) store.put('profiles', { ...profile, review_count: received.length,
        average_rating: +(received.reduce((s, r) => s + Number(r.rating), 0) / received.length).toFixed(2) });
      notify(other, 'recommendation', 'Nouvel avis reçu', `${p_rating}/5`);
      return { success: true };
    },

    activate_boost({ p_amount }, uid) {
      if (!uid) return fail('Non authentifié');
      if (!p_amount || p_amount < 100) return fail('Montant minimum : 1 €');
      const w = walletOf(uid);
      if (!w || w.balance < p_amount) return fail('Solde insuffisant');
      const role = store.get('profiles', uid)?.role;
      updateWallet(uid, (x) => ({ balance: x.balance - p_amount, total_spent: x.total_spent + p_amount }));
      const boost = insertRow('featured_boosts', {
        user_id: uid, type: role === 'merchant' ? 'campaign' : 'profile', bid_amount: p_amount, price_paid: p_amount,
        is_active: true, starts_at: now(), ends_at: new Date(Date.now() + 24 * 3600_000).toISOString(),
      });
      tx({ user_id: uid, type: 'payment', direction: 'debit', amount: p_amount, status: 'completed', description: 'Mise en avant 24 h' });
      return { success: true, boost };
    },

    // Mirror of 20261210120000_push_notifications.sql
    register_push_token({ p_token, p_platform }, uid) {
      if (!uid) return fail('Non authentifié');
      if (typeof p_token !== 'string' || p_token.length > 200 || !/^Expo(nent)?PushToken\[[^\]]+\]$/.test(p_token)) {
        return fail('Jeton invalide');
      }
      const platform = p_platform || 'android';
      const found = store.all('push_tokens').find((t) => t.token === p_token);
      if (found) store.put('push_tokens', { ...found, user_id: uid, platform, updated_at: now() });
      else insertRow('push_tokens', { token: p_token, user_id: uid, platform, updated_at: now() });
      const mine = store.all('push_tokens').filter((t) => t.user_id === uid)
        .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)));
      for (const extra of mine.slice(10)) store.del('push_tokens', extra.id);
      return { success: true };
    },
    unregister_push_token({ p_token }, uid) {
      if (!uid) return fail('Non authentifié');
      for (const t of store.all('push_tokens')) {
        if (t.token === p_token && t.user_id === uid) store.del('push_tokens', t.id);
      }
      return { success: true };
    },
    request_withdrawal({ p_amount }, uid) {
      if (!uid) return fail('Non authentifié');
      if (!p_amount || p_amount < 1000) return fail('Retrait minimum : 10 €');
      const iban = store.all('user_personal_data').find((d) => d.user_id === uid)?.iban?.trim();
      if (!iban) return fail('Renseignez votre IBAN dans Données personnelles');
      const w = walletOf(uid);
      if (!w || w.balance < p_amount) return fail('Solde insuffisant');
      updateWallet(uid, (x) => ({ balance: x.balance - p_amount }));
      tx({ user_id: uid, type: 'withdrawal', direction: 'debit', amount: p_amount, status: 'pending',
        description: `Retrait vers IBAN ••${iban.slice(-4)}`, metadata: { iban_last4: iban.slice(-4) } });
      return { success: true };
    },

    generate_invoice({ p_order_id }, uid) {
      const order = store.get('orders', p_order_id);
      if (!order || ![order.merchant_id, order.influencer_id].includes(uid)) return fail('Accès refusé');
      if (order.status !== 'completed') return fail('La facture est disponible une fois la commande validée');
      return { success: true, invoice: generateInvoice(order) };
    },

    ensure_referral_code(_args, uid) {
      const p = store.get('profiles', uid);
      if (!p) return null;
      if (p.referral_code) return p.referral_code;
      const code = Math.random().toString(36).slice(2, 10).toUpperCase();
      store.put('profiles', { ...p, referral_code: code });
      return code;
    },

    next_invoice_number() {
      return `INV-${new Date().getFullYear()}-${String(nextCounter('invoice_number')).padStart(6, '0')}`;
    },

    // ── Admin: manual withdrawals (20261126130000_admin_withdrawals.sql) ──
    admin_list_withdrawals({ p_status = 'pending' }, uid) {
      if (!isAdmin(uid)) return fail('Accès réservé aux administrateurs');
      const rows = store.all('transactions')
        .filter((t) => t.type === 'withdrawal' && (p_status === 'all' || t.status === p_status))
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
        .slice(0, 200)
        .map((t) => {
          const p = store.get('profiles', t.user_id) ?? {};
          const d = store.all('user_personal_data').find((x) => x.user_id === t.user_id) ?? {};
          return {
            id: t.id, user_id: t.user_id, amount: t.amount, status: t.status, description: t.description,
            metadata: t.metadata ?? {}, created_at: t.created_at, display_name: p.display_name, role: p.role,
            first_name: d.first_name ?? null, last_name: d.last_name ?? null, account_holder: d.account_holder ?? null,
            iban: d.iban ?? null, bic: d.bic ?? null, bank_name: d.bank_name ?? null, email_contact: d.email_contact ?? null,
            rib_verified: !!d.rib_verified, current_balance: walletOf(t.user_id)?.balance ?? 0,
          };
        });
      return { success: true, withdrawals: rows };
    },

    complete_withdrawal({ p_transaction_id, p_reference = '' }, uid) {
      if (!isAdmin(uid)) return fail('Accès réservé aux administrateurs');
      const t = store.get('transactions', p_transaction_id);
      if (!t || t.type !== 'withdrawal') return fail('Retrait introuvable');
      if (t.status !== 'pending') return fail('Ce retrait a déjà été traité');
      store.put('transactions', { ...t, status: 'completed',
        metadata: { ...(t.metadata ?? {}), paid_at: now(), paid_by: uid, bank_reference: String(p_reference ?? '').trim() || null } });
      notify(t.user_id, 'order', 'Retrait effectué', `Le virement de ${euros(t.amount)} a été envoyé sur votre compte.`, '/transactions');
      return { success: true };
    },

    reject_withdrawal({ p_transaction_id, p_reason }, uid) {
      if (!isAdmin(uid)) return fail('Accès réservé aux administrateurs');
      const reason = String(p_reason ?? '').trim();
      if (!reason) return fail('Indiquez le motif du refus');
      const t = store.get('transactions', p_transaction_id);
      if (!t || t.type !== 'withdrawal') return fail('Retrait introuvable');
      if (t.status !== 'pending') return fail('Ce retrait a déjà été traité');
      store.put('transactions', { ...t, status: 'cancelled',
        metadata: { ...(t.metadata ?? {}), rejected_at: now(), rejected_by: uid, reason } });
      updateWallet(t.user_id, (w) => ({ balance: w.balance + t.amount }));
      tx({ user_id: t.user_id, type: 'refund', direction: 'credit', amount: t.amount, status: 'completed',
        description: 'Retrait refusé : montant recrédité', metadata: { withdrawal_id: t.id, reason } });
      notify(t.user_id, 'declined', 'Retrait refusé', `${reason} — le montant a été recrédité sur votre portefeuille.`, '/wallet');
      return { success: true };
    },

    set_rib_verified({ p_user_id, p_verified }, uid) {
      if (!isAdmin(uid)) return fail('Accès réservé aux administrateurs');
      const d = store.all('user_personal_data').find((x) => x.user_id === p_user_id);
      if (!d) return fail('Aucune coordonnée bancaire pour cet utilisateur');
      store.put('user_personal_data', { ...d, rib_verified: !!p_verified, updated_at: now() });
      return { success: true };
    },

    // ── Reports (20261207120000_reports_and_blocks.sql) ──
    admin_list_reports({ p_status = 'open' }, uid) {
      if (!isAdmin(uid)) return fail('Accès réservé aux administrateurs');
      const name = (id) => store.get('profiles', id)?.display_name;
      const reports = store.all('content_reports')
        .filter((r) => p_status === 'all' || r.status === p_status)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
        .slice(0, 200)
        .map((r) => ({ ...r, reporter_name: name(r.reporter_id), reported_name: name(r.reported_user_id) }));
      return { success: true, reports };
    },

    resolve_report({ p_report_id, p_status, p_note = '' }, uid) {
      if (!isAdmin(uid)) return fail('Accès réservé aux administrateurs');
      if (!['resolved', 'dismissed'].includes(p_status)) return fail('Statut invalide');
      const r = store.get('content_reports', p_report_id);
      if (!r || r.status !== 'open') return fail('Signalement introuvable ou déjà traité');
      store.put('content_reports', { ...r, status: p_status, resolution_note: String(p_note).slice(0, 1000), resolved_by: uid, resolved_at: now() });
      return { success: true };
    },

    // Mirror of 20261205120000_account_deletion.sql (server only)
    delete_account({ p_user_id, p_forfeit_balance }) {
      const p = store.get('profiles', p_user_id);
      if (!p || p.deleted_at) return { success: true };
      const mine = (o) => o.merchant_id === p_user_id || o.influencer_id === p_user_id;
      const orders = store.all('orders').filter(mine);
      if (orders.some((o) => !['completed', 'cancelled'].includes(o.status))) {
        return fail('Terminez ou annulez vos commandes en cours avant de supprimer votre compte');
      }
      if (store.all('transactions').some((t) => t.user_id === p_user_id && t.type === 'withdrawal' && t.status === 'pending')) {
        return fail('Un retrait est en cours de traitement : attendez le virement avant de supprimer votre compte');
      }
      const w = walletOf(p_user_id);
      if ((w?.pending_balance ?? 0) > 0) return fail('Des fonds sont encore en attente sur votre portefeuille');
      const balance = w?.balance ?? 0;
      if (balance >= 1000) return fail('Retirez le solde de votre portefeuille avant de supprimer votre compte');
      if (balance > 0 && !p_forfeit_balance) {
        return { ...fail('Confirmez l\'abandon du solde restant pour supprimer votre compte'), forfeit_required: balance };
      }

      orders.filter((o) => o.status === 'completed').forEach(generateInvoice);
      const party = { display_name: p.display_name, location: p.location };
      for (const i of store.all('invoices')) {
        if (!mine(i)) continue;
        store.put('invoices', { ...i, [i.merchant_id === p_user_id ? 'merchant_snapshot' : 'influencer_snapshot']: party });
      }
      const personal = store.all('user_personal_data').find((d) => d.user_id === p_user_id) ?? null;
      insertRow('deleted_accounts', { id: p_user_id, user_id: p_user_id, forfeited_amount: balance,
        identity: { ...party, siret: store.get('profile_private', p_user_id)?.siret ?? null, personal_data: personal }, deleted_at: now() });

      updateWallet(p_user_id, () => ({ balance: 0, active_pack_id: null, pack_expires_at: null, pack_auto_renew: false }));
      for (const r of store.all('referrals')) {
        if (r.referrer_id === p_user_id || r.referred_id === p_user_id) store.put('referrals', { ...r, status: 'inactive' });
      }
      const purge = (table, ...cols) => store.all(table)
        .filter((r) => cols.some((c) => r[c] === p_user_id))
        .forEach((r) => store.del(table, r.id));
      ['user_personal_data', 'identity_verifications', 'ai_sessions', 'notifications', 'app_logs', 'flash_offer_saves']
        .forEach((t) => purge(t, 'user_id'));
      purge('profile_private', 'user_id');
      purge('cart_items', 'buyer_id', 'seller_id');
      purge('user_blocks', 'blocker_id', 'blocked_id');
      purge('influencer_services', 'influencer_id');
      purge('service_packs', 'influencer_id');
      purge('flash_offers', 'seller_id');
      purge('campaigns', 'merchant_id');
      for (const a of store.all('annonces').filter((x) => x.user_id === p_user_id)) {
        store.put('annonces', { ...a, status: 'deleted', title: 'Annonce supprimée', description: '', image_url: null });
      }
      store.put('profiles', {
        ...p, display_name: 'Compte supprimé', username: null, bio: '', avatar_url: '', cover_url: null,
        website_url: null, location: '', location_display: null, languages: [], niche: '', category: null,
        objectives: [], highlights: [], social_links: {}, social_stats: {}, instagram_handle: null,
        tiktok_handle: null, youtube_handle: null, twitch_handle: null, snapchat_handle: null, kick_handle: null,
        platforms_connected: [], account_type: null, siret: null, followers_count: 0, total_followers: 0,
        total_avg_views: 0, avg_engagement_rate: 0, influencer_score: 0, influencer_category: null,
        is_identity_verified: false, verified_badge: false, verified_platform: null, verified_username: null,
        verified_at: null, referral_code: null, is_admin: false, is_available: false, profile_public: false,
        onboarding_completed: false, deleted_at: now(), updated_at: now(),
      });
      return { success: true };
    },

    /** Local stand-in for the Stripe webhook (see /functions/v1/create-checkout-session) */
    credit_wallet_deposit({ p_user_id, p_amount, p_payment_ref }) {
      if (store.all('transactions').some((t) => t.metadata?.payment_ref === p_payment_ref)) return { success: true, duplicate: true };
      updateWallet(p_user_id, (w) => ({ balance: w.balance + p_amount }));
      tx({ user_id: p_user_id, type: 'deposit', direction: 'credit', amount: p_amount, status: 'completed',
        description: 'Crédit du portefeuille par carte (simulation locale)', metadata: { payment_ref: p_payment_ref } });
      notify(p_user_id, 'order', 'Portefeuille crédité', euros(p_amount), '/wallet');
      return { success: true };
    },
  };
}

/** RPCs the production database refuses to authenticated users */
export const SERVER_ONLY_RPCS = new Set(['delete_account', 'credit_wallet_deposit', 'increment_wallet', 'renew_commission_packs']);
