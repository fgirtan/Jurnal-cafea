// Proiectul Supabase pentru conturi. Cheia „publishable" e publică prin natura ei:
// securitatea vine din regulile RLS din supabase/schema.sql. Nu pune aici cheia secretă (service_role).
// Pentru teste, VITE_SUPABASE_URL și VITE_SUPABASE_KEY le înlocuiesc la build.
// Cu ambele goale, aplicația merge fără conturi, cu datele doar pe dispozitiv.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? 'https://layodysdfemhjdguokuf.supabase.co';
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? 'sb_publishable_OAfXvPA2LobPdNcdgMKelg_d5iNhcsX';
