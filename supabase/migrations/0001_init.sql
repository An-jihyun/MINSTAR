-- ============================================================
-- MINSTAR — Supabase schema + Row Level Security
-- 0001_init.sql
-- Model: one constellation/day = one `entries` row.
--   stars/anchor as JSONB; client-generated text id (1:1 migration).
--   color = hex OR free hsl() string (decimals allowed).
-- Security: per-row RLS keyed on auth.uid(); profiles auto-created
--   by trigger; defense-in-depth force_owner trigger on entries.
-- Idempotent-ish: safe to re-run.
-- ============================================================

create extension if not exists pgcrypto;

-- shared updated_at trigger fn -------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- profiles --------------------------------------------------------------------
-- one row per auth user; created automatically by handle_new_user().
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  email       text,
  nickname    text,
  avatar_url  text,
  provider    text,                              -- 'google' | 'kakao'
  onboarded   boolean not null default false,    -- replaces starDiary.onboarded.v1
  seeded      boolean not null default false,    -- replaces starDiary.seeded.v1
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated on public.profiles;
create trigger trg_profiles_updated
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- auto-create a profile row on signup, pulling name/email/avatar/provider
-- out of the OAuth metadata Supabase stores for Google & Kakao.
create or replace function public.handle_new_user()
returns trigger language plpgsql
security definer set search_path = public, pg_temp as $$
begin
  insert into public.profiles (id, email, nickname, avatar_url, provider)
  values (
    new.id,
    new.email,
    coalesce(
      new.raw_user_meta_data->>'name',
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'nickname',            -- kakao
      new.raw_user_meta_data->>'preferred_username',
      split_part(coalesce(new.email,''),'@',1)
    ),
    coalesce(
      new.raw_user_meta_data->>'avatar_url',
      new.raw_user_meta_data->>'picture',
      new.raw_user_meta_data->'properties'->>'profile_image'  -- kakao
    ),
    coalesce(new.raw_app_meta_data->>'provider', 'unknown')
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- entries ---------------------------------------------------------------------
create table if not exists public.entries (
  id          text primary key,                  -- client-generated ('c'+base36 / uuid)
  user_id     uuid not null references auth.users(id) on delete cascade,
  date        date not null,                      -- diary day (YYYY-MM-DD)
  name        text not null default '' check (char_length(name) <= 20),
  text        text not null default '',
  color       text not null default '#FFFFFF'
    check (
      color ~* '^#[0-9a-f]{6}$'
      or color ~* '^hsl\(\s*\d{1,3}(\.\d+)?\s*,\s*\d{1,3}(\.\d+)?%\s*,\s*\d{1,3}(\.\d+)?%\s*\)$'
    ),
  anchor      jsonb not null default '{"x":0.5,"y":0.5}'::jsonb
    check (jsonb_typeof(anchor->'x') = 'number' and jsonb_typeof(anchor->'y') = 'number'),
  stars       jsonb not null default '[]'::jsonb  -- [{dx,dy,s,note}] — array order preserved
    check (jsonb_typeof(stars) = 'array'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists entries_user_date_idx on public.entries (user_id, date);

drop trigger if exists trg_entries_updated on public.entries;
create trigger trg_entries_updated
  before update on public.entries
  for each row execute function public.touch_updated_at();

-- defense in depth: pin user_id to the caller on insert. RLS already enforces
-- this via WITH CHECK; the trigger also auto-fills user_id when omitted and
-- hard-rejects spoofing even if a policy is ever loosened. (auth.uid() is NULL
-- for service_role/admin inserts, where user_id is always supplied, so those
-- still pass.)
create or replace function public.entries_force_owner()
returns trigger language plpgsql
security invoker set search_path = public, pg_temp as $$
begin
  if new.user_id is null then
    new.user_id := auth.uid();
  elsif auth.uid() is not null and new.user_id <> auth.uid() then
    raise exception 'user_id must equal auth.uid()';
  end if;
  return new;
end $$;

drop trigger if exists trg_entries_force_owner on public.entries;
create trigger trg_entries_force_owner
  before insert on public.entries
  for each row execute function public.entries_force_owner();

-- Row Level Security ----------------------------------------------------------
-- profiles
alter table public.profiles enable row level security;
alter table public.profiles force row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles for select
  to authenticated using (id = (select auth.uid()));

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update
  to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- no INSERT policy (rows created only by handle_new_user trigger)
-- no DELETE policy (removed via auth.users ON DELETE CASCADE)

-- entries
alter table public.entries enable row level security;
alter table public.entries force row level security;

drop policy if exists entries_select_own on public.entries;
create policy entries_select_own on public.entries for select
  to authenticated using (user_id = (select auth.uid()));

drop policy if exists entries_insert_own on public.entries;
create policy entries_insert_own on public.entries for insert
  to authenticated with check (user_id = (select auth.uid()));

drop policy if exists entries_update_own on public.entries;
create policy entries_update_own on public.entries for update
  to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists entries_delete_own on public.entries;
create policy entries_delete_own on public.entries for delete
  to authenticated using (user_id = (select auth.uid()));
