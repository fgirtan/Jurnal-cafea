-- Jurnal de cafea: cheile Claude ale conturilor, pentru citirea etichetelor (funcția „label”).
-- Rulează după schema.sql, în Supabase → SQL Editor → New query → Run. Se poate rula de mai multe ori.
-- Are nevoie și de funcția supabase/functions/label/index.ts, cu secretul LABEL_SECRET.

-- Cheia e criptată de funcție cu LABEL_SECRET (AES-GCM, legată de cont), deci în baza de date nu apare în clar.
-- RLS fără nicio regulă: aplicația nu citește tabelul; doar funcția, cu cheia de serviciu.
create table if not exists public.jc_claude_keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  sealed text not null,
  hint text not null, -- ultimele 4 caractere, ca să recunoști cheia în Setări
  model text not null default 'claude-opus-5-5',
  updated_at timestamptz not null default now()
);

alter table public.jc_claude_keys enable row level security;
revoke all on public.jc_claude_keys from anon, authenticated;
grant all on public.jc_claude_keys to service_role;
