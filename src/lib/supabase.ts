import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.PUBLIC_SUPABASE_URL;
const key = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Null until the project's Supabase details are added to the environment. */
export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null;
