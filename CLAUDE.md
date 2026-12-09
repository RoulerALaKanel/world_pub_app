# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm start          # Start Expo dev server
npm run web        # Start web dev server
npm run build      # Export for web (npx expo export --platform web)
npm run android    # Start on Android
npm run ios        # Start on iOS
npm run typecheck  # tsc --noEmit
npm run lint       # expo lint (ESLint, eslint.config.js)
npm test           # node --test src/lib/__tests__/*.test.* (native TS type stripping, Node 22.13+)

npm run db:local   # Local Supabase mock on http://localhost:54321 (SQLite, local-db/)
npm run web:local  # Expo web pointed at the local mock (EXPO_PUBLIC_LOCAL_SUPABASE_URL)
```

### Local backend (local-db/)

`local-db/server.mjs` imitates the Supabase API (auth, PostgREST subset, RPCs, a stand-in for
`create-checkout-session`) on SQLite via `node:sqlite`. `local-db/rpcs.mjs` mirrors the SQL RPCs in
JavaScript: **when you change an RPC in a migration, change it there too.** It also mirrors the RLS
lockdown (money tables are write-locked, protected profile columns are stripped). Test accounts and
data are in `local-db/seed.mjs`; delete `local-db/data.sqlite` to reset. No RLS, realtime or real
Stripe locally.

## Architecture Overview

**World Pub** is a React Native / Expo app (SDK 54, expo-router v5) for influencer-brand collaboration. It has two user roles: `influencer` and `merchant`, and adapts UI throughout based on this role.

### Navigation Structure

```
app/_layout.tsx          → Root: GestureHandlerRootView > AuthProvider > CartProvider > ErrorBoundary > Stack
app/index.tsx            → Redirects to auth/landing or (tabs)/index based on auth state
app/auth/_layout.tsx     → Stack: landing → login/register → onboarding
app/(tabs)/_layout.tsx   → Tab bar with 6 visible tabs; 14 more tabs are hidden (href: null) but accessible via router.push()
```

Visible tabs: Home, Explore (marketplace), Campaigns (merchant) / Services (influencer), Messages, Profile.

Hidden tabs navigated to from Profile menu and dashboard: notifications, wallet, finance, transactions, invoices, history, matching, benchmark, predictions, roi, flash, ranking.

### Data Layer

All queries go through a layered pipeline in `src/lib/`:

1. **`cache.ts`** — TTL in-memory cache (SHORT=15s, MEDIUM=60s, LONG=300s). Use `cache.invalidatePrefix('key:')` to bust related entries.
2. **`rateLimiter.ts`** — Token bucket queue (30 rps, burst 60). Use `queued(fn)` or `apiQueue`.
3. **`apiClient.ts`** — `cachedQuery(fn, {cacheKey, cacheTTL})` combines all three layers. `withRetry(fn)` adds exponential backoff (3 attempts, 500ms base). `debounce` and `throttle` utilities included.
4. **`logger.ts`** — Buffered structured logging, flushes to Supabase `app_logs` table every 10s. Use `logger.captureError('event', err)` in catch blocks.

### Auth & Profile

`src/context/AuthContext.tsx` exposes `{ user, session, profile, loading, signIn, signUp, signOut, refreshProfile }`. Profile is cached with `CacheTTL.MEDIUM` and invalidated on auth state changes. Always use `useAuth()` hook — never call supabase auth directly from screens.

Email confirmation is on in production: `signUp` returns `needsConfirmation` → `app/auth/check-email.tsx`
(resend with cooldown). The email link (PKCE flow, `flowType: 'pkce'`) reopens the app on
`worldpub://auth/confirm?code=…` → `app/auth/confirm.tsx` → `confirmEmail(code)`. `worldpub://auth/confirm`
and `exp://**` are in the project's Redirect URLs. The local mock auto-confirms (session on sign-up).

`src/context/CartContext.tsx`: what can actually be bought is an influencer's `annonces` row with a fixed price
(`isPurchasable`, `src/lib/annonces.ts`) — `addToCart` writes `cart_items`, and `checkout_cart` only reads that.
Legacy `influencer_services` rows cannot be bought: show them without a cart button.
Benchmark, matching and the AI price insight read `annonces` and group them by ad type (`adTypesOf`, `priceStats` in
`src/lib/annonces.ts`, labels in `src/lib/adTypes.ts`).
Show amounts with `src/lib/money.ts` (`euros`, `shortEuros`), never `toFixed`.

### Commission System

`src/lib/commission.ts` is the single source of truth for commission rates on the client:
- Seller commission: 10% (exclusive 5%), deducted from the **seller's** payout
- Buyer service fee: 10% **added** to the listed price at checkout (`BUYER_FEE_RATE`, `orders.buyer_fee_amount`);
  a cancelled order refunds the price + half the buyer fee (`cancellationRefund()`)
- 4 packs reduce the seller rate by 1.5/3/6/8.5 points. They are **monthly subscriptions** paid from the wallet
  (`activate_commission_pack` debits the first month, `cancel_commission_pack` stops renewal,
  `renew_commission_packs` — service role / pg_cron — debits the next months). A pack past
  `wallets.pack_expires_at` gives no discount: use `activePackOf(wallet)`, never `wallet.active_pack_id`
- Server-side: `get_effective_commission_rate(p_user_id)`; the rate is frozen on the order at checkout
- Always use `computeCommissionRate()` / `validateCommissionParams()` — never hardcode rates

### Money, orders and escrow (server actions)

Clients never write `wallets`, `transactions`, `orders`, `negotiations`, `invoices`, `featured_boosts`,
`reviews` or `referrals` (RLS has no write policy since migration `20261126120000`). Every money
movement is a SECURITY DEFINER RPC, called through `callAction()` in `src/lib/rpc.ts`:
`checkout_cart`, `purchase_flash_offer`, `update_order_status`, `propose_order_price`,
`respond_order_offer`, `submit_review`, `activate_boost`, `activate_commission_pack`,
`request_withdrawal`, `generate_invoice`. Card deposits are credited only by the Stripe webhook
(`credit_wallet_deposit`, service role, idempotent on the PaymentIntent id).

Orders: `merchant_id` = buyer, `influencer_id` = seller (whatever their role). Lifecycle
pending → accepted → in_progress → delivered → completed (or cancelled with full refund); the buyer's
money sits in the seller's `pending_balance` until the buyer validates. Transitions are whitelisted in
SQL and mirrored in `src/lib/orders.ts` (a test checks both match). Profile verification columns,
`influencer_score` and referral fields are protected by the `profiles_protect_privileged` trigger —
only edge functions (`verify-social`) or RPCs can set them.

Withdrawals are processed manually: `request_withdrawal` debits the wallet and creates a pending
`withdrawal` transaction; an administrator (`profiles.is_admin`, protected column — grant it with
`UPDATE profiles SET is_admin = true WHERE id = '…'` from the SQL editor) makes the bank transfer, then
marks it paid or rejects it (refund) in Settings > Administration (`app/(tabs)/admin-withdrawals.tsx`,
RPCs in `20261126130000_admin_withdrawals.sql`).

### Web specifics

- The web app is a centered column (`APP_MAX_WIDTH`, `src/lib/layout.ts`). Size things with `useAppWidth()`,
  never `Dimensions.get('window')`.
- `src/lib/webAlert.ts` (first import of `app/_layout.tsx`) maps `Alert.alert` to browser dialogs —
  react-native-web's Alert is a no-op, so without it every confirmation silently does nothing.
- `@stripe/stripe-react-native` is replaced on web by `src/utils/stripeWebShim.tsx` (metro.config.js);
  web deposits go through Stripe Checkout (`src/lib/payments.ts`).
- Fictional profiles (`src/data/seedData.ts`, fallback lists) only show with `EXPO_PUBLIC_DEMO_DATA=true`.
- `app/screens/*.tsx` that also exist in `app/(tabs)/` are one-line re-exports: edit the `(tabs)` file.
- Map on web: mapcn (`components/ui/map.tsx`, MapLibre GL, added from the shadcn registry `@mapcn/map`),
  wrapped by `components/WebMap.web.tsx`; native resolves the empty `components/WebMap.tsx` and uses
  `components/NativeMap.tsx` (`@maplibre/maplibre-react-native`, needs a native build, not in Expo Go).
  Both use the OpenFreeMap basemaps of `src/lib/mapStyles.ts` (no API key; keep the attribution visible). Profiles are placed from their text city via `src/data/frCities.ts`
  (`useMapProfiles`). `babel.config.js` enables `unstable_transformImportMeta` for maplibre-gl v6.

### Internationalisation (FR / EN)

French is the source language. Wrap every user-facing string in `tr('Texte français')`
(`src/i18n/tr.ts`); placeholders: `tr('Solde : {0}', { 0: amount })`. English lives in
`src/i18n/locales/en.strings.ts` (key = French text). After adding screens or strings:
`node scripts/i18n-wrap.mjs` wraps literal strings automatically, then
`node scripts/i18n-wrap.mjs --check` lists strings missing from the English dictionary.
Never translate values that are stored or compared (niches, filters, statuses): translate them at
display time (`{tr(niche)}`). Dates and numbers: `toLocaleDateString(locale())`. Changing the
language reloads the app on web (labels built at module load are rebuilt).

### Design System

`src/lib/theme.ts` is the canonical source for all visual tokens. Import `Colors`, `Radius`, `Space`, `FontSize` from there. Never use hardcoded hex colors or spacing values.

Key colors: `Colors.bg` (#0A0A0F), `Colors.primary` (#7B3FE4), `Colors.gold` (#F5A623), `Colors.success/error/warning`. Dark premium theme throughout — all new screens must follow this.

Rarity system for influencers: Bronze/Silver/Gold/Elite/Legend tiers based on `influencer_score`. Use `getRarity(score)` and `RARITY_CONFIG[rarity]` for consistent display.

### Database Types

`src/lib/database.types.ts` contains all TypeScript interfaces and domain constants:
- `Profile`, `Order`, `Campaign`, `Wallet`, `Transaction`, `Invoice`, `Message`, `Conversation`, `Notification`, `FlashOffer`
- Constants: `SERVICE_TYPES`, `CATEGORY_LABELS`, `ORDER_STATUS_CONFIG`, `TRANSACTION_CONFIG`
- Commission: `STANDARD_COMMISSION = 0.10`, `EXCLUSIVE_COMMISSION = 0.05`

### Supabase Migrations

Migrations in `supabase/migrations/` (chronological):
1. `create_marketplace_schema` — profiles, influencer_services, orders, campaigns, negotiations
2. `add_influencer_stats_and_score` — scoring functions and stats columns
3. `create_offers_marketplace_schema` — service packs, flash offers
4. `create_messaging_notifications_schema` — conversations, messages, notifications
5. `create_financial_schema` — wallets, transactions, invoices, referrals
6. `create_ai_and_secondary_marketplace_schema` — AI sessions, predictions, ROI, benchmarks, history
7. `create_monitoring_logs_schema` — app_logs table
8. `add_commission_packs_and_update_rates` — commission_packs table, wallet.active_pack_id, RPC functions
…
`20261126120000_secure_money_flows_and_orders` — RLS lockdown of money tables, order lifecycle with escrow,
negotiation, reviews, boosts, withdrawals, invoices, protected profile columns
`20261126130000_admin_withdrawals` — profiles.is_admin, admin RPCs to pay / reject withdrawals and verify IBANs
`20261127120000_commission_pack_subscriptions` — packs become monthly subscriptions
`20261127130000_fees_10_percent_each_side` — 10% seller commission + 10% buyer fee, half the buyer fee kept on cancellation
`20261129120000_restore_data_api_grants` — recent Supabase projects no longer grant table privileges to anon /
authenticated / service_role: this restores them (RLS still filters), plus the default privileges
`20261129130000_revoke_public_execute_internal_functions` — internal helpers (`increment_wallet`, `credit_balance`…)
were callable by anyone through PUBLIC. A new function that must not be an RPC: `REVOKE EXECUTE … FROM PUBLIC, anon, authenticated`
(revoking from anon / authenticated alone is not enough)
`20261129140000_schedule_commission_pack_renewal` — enables pg_cron and schedules `renew_commission_packs()` every hour
`20261205120000_account_deletion` — account deletion by anonymisation (`delete_account`, called by the `delete-account` edge function)
`20261206120000_media_and_ratings` — storage limits, `profiles.average_rating` / `review_count` computed from reviews.
Picked media must go through `uploadMedia()` (`src/lib/media.ts`): never save a device path
`20261207120000_reports_and_blocks` — `user_blocks`, `content_reports`, admin moderation RPCs. Lists of people
must hide `useBlockedIds()` (`src/lib/safety.ts`); user photos go through `<Avatar>` (no stock photo fallback)
`20261207130000_annonce_categories` — `annonces.category` holds a comma-separated list (ad types, networks):
the five-value check is replaced by a length limit. The local mock does not enforce CHECK constraints.
`20261207140000_close_access_holes` — negotiations, collaboration history and identity verifications are no longer
user-writable; on `messages` only `is_read` and on `conversations` only `last_message_at` can be updated; a conversation
needs a shared order. Permissive policies are OR'ed: drop the old one when adding a stricter one
`20261207150000_realtime_tables` — a table listened to with `postgres_changes` must be in the `supabase_realtime` publication
`20261207160000_profile_city` — screens write the city to `profiles.location_display`; a trigger copies it to `location`
(read by the map, lists and invoices), empty when `show_location` is off
`20261208120000_private_siret` — `profiles` is readable by every signed-in user, so private data does not belong there:
the SIRET written to `profiles.siret` is moved by a trigger to `profile_private` (owner read only)

All tables use RLS. Always `enable row level security` and add explicit policies for any new table — never use `USING (true)`.

### Realtime

Supabase Realtime channels are used in messages.tsx (conversations + per-conversation) and notifications.tsx. Pattern: create channel in `useEffect`, return cleanup with `supabase.removeChannel(ch)`. messages.tsx implements exponential backoff reconnect for channel errors.

### Environment Variables

```
EXPO_PUBLIC_SUPABASE_URL
EXPO_PUBLIC_SUPABASE_ANON_KEY
```

These are read in `src/lib/supabase.ts` (`EXPO_PUBLIC_LOCAL_SUPABASE_URL` overrides them for the local mock).
For edge functions, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` are auto-populated; secrets to set:
Native builds also need `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` in the EAS environments. The deep link scheme is `worldpub`.

`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `APP_ORIGINS`, and per social network
`*_CLIENT_ID` / `*_CLIENT_SECRET` (see `supabase/functions/verify-social/index.ts`). Never put a secret in an
`EXPO_PUBLIC_*` variable: those are shipped to the browser.

### Key Constraints

- `useFrameworkReady()` in `app/_layout.tsx` is required and must never be removed
- Use `maybeSingle()` (not `single()`) for queries expected to return 0 or 1 row
- The app targets web as primary platform — avoid native-only APIs without `Platform.OS` guards
- Styling: `StyleSheet.create` only — no NativeWind or other styling libraries. Single exception: shadcn/ui components
  under `components/ui/` (web only, Tailwind v4 via `postcss.config.mjs` + `global.css`, no Tailwind preflight)
- Icons: `lucide-react-native` exclusively (`lucide-react` is only a dependency of `components/ui/map.tsx`)
- All monetary values stored as **integer cents** in the database; divide by 100 for display
