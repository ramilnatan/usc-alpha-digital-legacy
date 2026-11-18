import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing Supabase configuration. Please check your local .env file.'
  );
}

export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey
);

// Capture password recovery immediately after client creation.
// The Auth client begins processing its URL inside its constructor.
let passwordRecoverySessionDetected = false;

supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') {
    passwordRecoverySessionDetected = Boolean(session?.access_token);
    return;
  }

  if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
    passwordRecoverySessionDetected = false;
  }
});

export async function hasPasswordRecoverySession(): Promise<boolean> {
  try {
    await supabase.auth.initialize();

    // Allow the SDK's already-scheduled PASSWORD_RECOVERY event to run.
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, 0);
    });

    if (!passwordRecoverySessionDetected) {
      return false;
    }

    // Verify the current user with the Auth server, not just local storage.
    const { data, error } = await supabase.auth.getUser();

    // Recheck the recovery event in case the session changed during the request.
    return (
      passwordRecoverySessionDetected &&
      !error &&
      Boolean(data.user)
    );
  } catch {
    return false;
  }
}