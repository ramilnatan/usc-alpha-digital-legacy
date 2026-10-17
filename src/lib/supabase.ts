import { createClient } from '@supabase/supabase-js';

// USC Alpha's own Supabase project. Hard-coded at the owner's request because the
// platform regenerates .env from its own template on every session, resetting the
// VITE_* values to a different project.
const supabaseUrl = 'https://yipzfgwarhroshymsths.supabase.co';
const supabaseAnonKey = 'sb_publishable_rBO1AUo3nn-aXdDx7b6z2A_Cu4-tGpj';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
