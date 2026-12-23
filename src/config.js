// Add your Supabase project values here to enable cross-device cloud sync.
// Leave both empty to run the fully interactive local preview.
export const CONFIG = {
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  VAPID_PUBLIC_KEY: ''
};

export const isCloudConfigured = Boolean(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
export const isPushConfigured = Boolean(isCloudConfigured && CONFIG.VAPID_PUBLIC_KEY);
