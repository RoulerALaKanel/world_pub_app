// Deletes the caller's account: delete_account() anonymises the data, then the
// auth user is soft-deleted (a hard delete would cascade to orders and invoices).
// The password is asked again so that an unlocked session is not enough.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.49.1';
import { adminClient, corsHeaders, json, requireUser } from '../_shared/http.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée' }, 405);

  try {
    const user = await requireUser(req);
    if (!user?.email) return json({ success: false, error: 'Non authentifié' }, 401);

    const { password, forfeit_balance } = await req.json();
    const checker = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      auth: { persistSession: false },
    });
    const { error: passwordError } = await checker.auth.signInWithPassword({
      email: user.email, password: String(password ?? ''),
    });
    if (passwordError) return json({ success: false, error: 'Mot de passe incorrect' });

    const admin = adminClient();
    const { data, error } = await admin.rpc('delete_account', {
      p_user_id: user.id, p_forfeit_balance: forfeit_balance === true,
    });
    if (error) throw error;
    if (!data?.success) return json(data);

    // Uploaded files are stored under a folder named after the user
    for (const bucket of ['avatars', 'verifications']) {
      const { data: files, error: listError } = await admin.storage.from(bucket).list(user.id, { limit: 1000 });
      if (listError) throw listError;
      if (files?.length) {
        const { error: removeError } = await admin.storage.from(bucket).remove(files.map((f) => `${user.id}/${f.name}`));
        if (removeError) throw removeError;
      }
    }

    // true = soft delete. If it fails, calling the function again finishes the job.
    const { error: authError } = await admin.auth.admin.deleteUser(user.id, true);
    if (authError) throw authError;

    return json({ success: true });
  } catch (err) {
    console.error('delete-account', err);
    return json({ success: false, error: 'Erreur interne' }, 500);
  }
});
