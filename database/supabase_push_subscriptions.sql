create table if not exists public.push_subscriptions (
  endpoint text primary key,
  subscription jsonb not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_updated_at_idx
  on public.push_subscriptions (updated_at desc);

alter table public.push_subscriptions
  add column if not exists is_admin boolean not null default false;

create index if not exists push_subscriptions_admin_idx
  on public.push_subscriptions (endpoint)
  where is_admin = true;

notify pgrst, 'reload schema';
