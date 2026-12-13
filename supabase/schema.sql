-- Jurnal de cafea: schema pentru Supabase.
-- Rulează tot fișierul o singură dată în Supabase → SQL Editor → New query → Run.
-- Fiecare rând aparține unui utilizator; regulile RLS de mai jos fac ca fiecare cont
-- să poată citi și modifica doar rândurile lui.

create or replace function public.jc_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- clock_timestamp(): fiecare rând primește o oră distinctă, ca sincronizarea să nu sară peste rânduri.
  new.updated_at := clock_timestamp();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array['coffees', 'grinders', 'methods', 'brews'] loop
    execute format($f$
      create table if not exists public.%1$I (
        user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
        id text not null,
        data jsonb not null default '{}'::jsonb,
        deleted boolean not null default false,
        updated_at timestamptz not null default clock_timestamp(),
        primary key (user_id, id)
      )$f$, t);

    execute format('create index if not exists %1$I on public.%2$I (user_id, updated_at)', t || '_user_updated_idx', t);

    execute format('drop trigger if exists jc_touch on public.%I', t);
    execute format('create trigger jc_touch before insert or update on public.%I
                    for each row execute function public.jc_touch_updated_at()', t);

    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists "Fiecare își vede datele" on public.%I', t);
    execute format('create policy "Fiecare își vede datele" on public.%I
                    for select to authenticated using ((select auth.uid()) = user_id)', t);

    execute format('drop policy if exists "Fiecare își adaugă datele" on public.%I', t);
    execute format('create policy "Fiecare își adaugă datele" on public.%I
                    for insert to authenticated with check ((select auth.uid()) = user_id)', t);

    execute format('drop policy if exists "Fiecare își modifică datele" on public.%I', t);
    execute format('create policy "Fiecare își modifică datele" on public.%I
                    for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t);

    execute format('drop policy if exists "Fiecare își șterge datele" on public.%I', t);
    execute format('create policy "Fiecare își șterge datele" on public.%I
                    for delete to authenticated using ((select auth.uid()) = user_id)', t);

    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end;
$$;
