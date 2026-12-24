-- Tzurat HaDaf web site: database schema for Supabase.
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- Safe to run again (it only creates what is missing).
--
-- Every table has row-level security ON and NO policies, so the browser
-- (anon key) cannot read or write any of them. Only the site's server,
-- with the service-role key, can.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null default '',
  name text not null default '',
  credits integer not null default 0 check (credits >= 0),
  is_admin boolean not null default false,
  banned boolean not null default false,
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  email text not null default '',
  provider text not null,              -- stripe | paypal | admin
  provider_ref text not null,          -- Stripe checkout session / PayPal order id
  provider_payment text not null default '',
  plan text not null,
  credits integer not null,
  amount_cents integer not null default 0,
  currency text not null default 'usd',
  status text not null default 'paid', -- paid | refunded | manual
  created_at timestamptz not null default now(),
  unique (provider, provider_ref)
);

create table if not exists public.unlocks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  book_key text not null,
  book_name text not null default '',
  pages integer not null default 0,
  words integer not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, book_key)
);

create table if not exists public.exports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  email text not null default '',
  book_key text not null default '',
  book_name text not null default '',
  format text not null,
  watermarked boolean not null default true,
  pages integer not null default 0,
  words integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  email text not null default '',
  kind text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  name text not null default '',
  email text not null default '',
  role text not null default '',
  rating integer not null default 5 check (rating between 1 and 5),
  body text not null,
  status text not null default 'pending', -- pending | approved | hidden
  featured boolean not null default false,
  admin_reply text not null default '',
  admin_reaction text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  name text not null default '',
  email text not null default '',
  topic text not null default '',
  body text not null,
  source text not null default 'site', -- site | app
  status text not null default 'new',  -- new | answered | closed
  admin_reply text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.errors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  email text not null default '',
  message text not null,
  stack text not null default '',
  url text not null default '',
  user_agent text not null default '',
  app_version text not null default '',
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists exports_created_idx on public.exports (created_at desc);
create index if not exists events_created_idx on public.events (created_at desc);
create index if not exists errors_created_idx on public.errors (created_at desc);
create index if not exists purchases_created_idx on public.purchases (created_at desc);

alter table public.profiles  enable row level security;
alter table public.purchases enable row level security;
alter table public.unlocks   enable row level security;
alter table public.exports   enable row level security;
alter table public.events    enable row level security;
alter table public.reviews   enable row level security;
alter table public.messages  enable row level security;
alter table public.errors    enable row level security;

-- A profile for every new account.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, name)
  values (new.id, lower(coalesce(new.email, '')), coalesce(new.raw_user_meta_data->>'name', ''))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Add or remove credits; returns the new balance, or null if it would go below 0.
create or replace function public.adjust_credits(p_user uuid, p_delta integer) returns integer
language plpgsql security definer set search_path = public as $$
declare v integer;
begin
  update public.profiles set credits = credits + p_delta
   where id = p_user and credits + p_delta >= 0
   returning credits into v;
  return v;
end $$;

-- Spend one credit to unlock a book (no watermark on its exports), once per book.
create or replace function public.unlock_book(p_user uuid, p_key text, p_name text, p_pages integer, p_words integer)
returns table (ok boolean, already boolean, credits integer)
language plpgsql security definer set search_path = public as $$
declare v integer;
begin
  if exists (select 1 from public.unlocks u where u.user_id = p_user and u.book_key = p_key) then
    return query select true, true, (select p.credits from public.profiles p where p.id = p_user);
    return;
  end if;
  update public.profiles p set credits = p.credits - 1
   where p.id = p_user and p.credits >= 1
   returning p.credits into v;
  if v is null then
    return query select false, false, coalesce((select p.credits from public.profiles p where p.id = p_user), 0);
    return;
  end if;
  insert into public.unlocks (user_id, book_key, book_name, pages, words)
  values (p_user, p_key, p_name, p_pages, p_words);
  return query select true, false, v;
end $$;

-- Record a payment once (by provider + reference) and add its credits.
create or replace function public.record_purchase(
  p_user uuid, p_email text, p_provider text, p_ref text, p_payment text, p_plan text,
  p_credits integer, p_amount integer, p_currency text, p_status text)
returns table (inserted boolean, credits integer)
language plpgsql security definer set search_path = public as $$
declare v integer; n integer;
begin
  insert into public.purchases (user_id, email, provider, provider_ref, provider_payment, plan, credits, amount_cents, currency, status)
  values (p_user, p_email, p_provider, p_ref, p_payment, p_plan, p_credits, p_amount, p_currency, p_status)
  on conflict (provider, provider_ref) do nothing;
  get diagnostics n = row_count;
  if n = 0 then
    return query select false, null::integer;
    return;
  end if;
  update public.profiles p set credits = p.credits + p_credits where p.id = p_user returning p.credits into v;
  return query select true, v;
end $$;

revoke all on function public.adjust_credits(uuid, integer) from public, anon, authenticated;
revoke all on function public.unlock_book(uuid, text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.record_purchase(uuid, text, text, text, text, text, integer, integer, text, text) from public, anon, authenticated;
