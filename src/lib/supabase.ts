import { createClient } from '@supabase/supabase-js';
import { site } from '../config';

// The environment can point the site at another project, such as one for testing.
const url = import.meta.env.PUBLIC_SUPABASE_URL ?? site.supabase.url;
const key = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? site.supabase.key;

/** Null when the site has no Supabase details. */
export const supabase = url && key ? createClient(url, key, { auth: { flowType: 'pkce' } }) : null;
