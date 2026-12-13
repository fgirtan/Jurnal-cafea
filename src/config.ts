// Proiectul Supabase pentru conturi. Cheia „publishable" (sau „anon") e publică prin natura ei:
// securitatea vine din regulile RLS din supabase/schema.sql. Nu pune aici cheia secretă (service_role).
// Cât timp sunt goale, aplicația merge fără conturi, cu datele doar pe dispozitiv.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL ?? '';
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY ?? '';
