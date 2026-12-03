import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initLogger } from './logger';

// `npm run web:local` sets EXPO_PUBLIC_LOCAL_SUPABASE_URL to the SQLite mock
// (local-db/server.mjs). A separate variable is needed because in dev Expo
// lets .env files override shell variables.
const LOCAL_SUPABASE_URL = process.env.EXPO_PUBLIC_LOCAL_SUPABASE_URL || '';
const SUPABASE_URL = LOCAL_SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = LOCAL_SUPABASE_URL
  ? 'local-anon-key'
  : process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.warn('[supabase] Variables d environnement manquantes — EXPO_PUBLIC_SUPABASE_URL ou EXPO_PUBLIC_SUPABASE_ANON_KEY');
}

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    // The confirmation link returns ?code=… to app/auth/confirm.tsx, which exchanges it
    // (confirmEmail in AuthContext). The PKCE verifier stays on the device that signed up.
    flowType: 'pkce',
  },
  global: {
    headers: { 'x-client-info': 'collabify/1.0.0' },
  },
});

initLogger(supabase);
