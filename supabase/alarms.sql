-- Jurnal de cafea: alarmele pentru întreținerea espressorului (decalcifiere, mentenanță, backflush).
-- Rulează după schema.sql, în Supabase → SQL Editor → New query → Run. Se poate rula de mai multe ori.
-- Are nevoie și de funcția „remind” (supabase/functions/remind/index.ts), care trimite notificările.

-- Telefoanele pe care sună alarmele fiecărui cont (abonamente Web Push).
create table if not exists public.push_subscriptions (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  device text not null default '',
  created_at timestamptz not null default now(),
  primary key (user_id, endpoint)
);

alter table public.push_subscriptions enable row level security;

drop policy if exists "Fiecare își vede telefoanele" on public.push_subscriptions;
create policy "Fiecare își vede telefoanele" on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Fiecare își adaugă telefoanele" on public.push_subscriptions;
create policy "Fiecare își adaugă telefoanele" on public.push_subscriptions
  for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Fiecare își modifică telefoanele" on public.push_subscriptions;
create policy "Fiecare își modifică telefoanele" on public.push_subscriptions
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "Fiecare își șterge telefoanele" on public.push_subscriptions;
create policy "Fiecare își șterge telefoanele" on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;

-- Doar pentru funcția remind: cheile serverului (VAPID, generate de funcție la primul apel)
-- și ce alarme au plecat. RLS fără nicio regulă = aplicația nu le poate citi.
create table if not exists public.jc_push_keys (
  id int primary key default 1 check (id = 1),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.jc_push_sent (
  user_id uuid not null references auth.users (id) on delete cascade,
  task text not null, -- "<id metodă>:<descale|service|backflush>"
  due_at timestamptz not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, task)
);

alter table public.jc_push_keys enable row level security;
alter table public.jc_push_sent enable row level security;
revoke all on public.jc_push_keys from anon, authenticated;
revoke all on public.jc_push_sent from anon, authenticated;
grant all on public.jc_push_keys to service_role;
grant all on public.jc_push_sent to service_role;

-- Funcția citește întreținerea de pe metode. Proiectele noi nu dau singure drepturi rolului de server
-- pe tabelele din public, așa că îi dăm doar citirea pe methods.
grant select on public.methods to service_role;

-- Ceasul: la fiecare 5 minute, Postgres îi cere funcției remind să trimită alarmele ajunse la termen.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'jurnal-cafea-alarme',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := 'https://layodysdfemhjdguokuf.supabase.co/functions/v1/remind',
    body := '{"action":"run"}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);

-- Istoricul ceasului crește la fiecare rulare; păstrăm doar ultima săptămână.
select cron.schedule(
  'jurnal-cafea-curata-istoric',
  '17 3 * * *',
  $$ delete from cron.job_run_details where end_time < now() - interval '7 days' $$
);
