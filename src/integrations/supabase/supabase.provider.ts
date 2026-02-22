import { createClient } from '@supabase/supabase-js';

export const SUPABASE = Symbol('SUPABASE');

export const supabaseProvider = {
  provide: SUPABASE,
  useFactory: () => {
    const url = process.env.SUPABASE_URL!;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY!;
    return createClient(url, key);
  },
};
