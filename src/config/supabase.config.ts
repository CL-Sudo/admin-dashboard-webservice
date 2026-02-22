import { registerAs } from '@nestjs/config';

export type SupabaseConfig = {
  url: string;
  secretKey: string;
  bucket: string;
  isPublic: boolean;
};

export const supabaseConfig = registerAs('supabase', () => ({
  url: process.env.SUPABASE_URL,
  secretKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  bucket: process.env.SUPABASE_STORAGE_BUCKET,
  isPublic: (process.env.SUPABASE_BUCKET_PUBLIC ?? 'false') === 'true',
}));
