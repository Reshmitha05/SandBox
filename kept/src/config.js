export const APP_NAME = 'Kept';
export const TAGLINE = 'Track anything. Keep going.';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const SUPABASE = { url, key, enabled: Boolean(url && key) };
export const TABLE = 'logbook_data';
export const REPO_URL = 'https://github.com/Reshmitha05/SandBox/tree/main/kept';
