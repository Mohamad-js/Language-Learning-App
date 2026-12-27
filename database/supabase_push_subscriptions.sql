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

alter table public.push_subscriptions
  add column if not exists user_id uuid references auth.users (id) on delete set null;

alter table public.push_subscriptions
  add column if not exists last_quiz_reminder_at timestamptz;

create index if not exists push_subscriptions_admin_idx
  on public.push_subscriptions (endpoint)
  where is_admin = true;

create index if not exists push_subscriptions_user_id_idx
  on public.push_subscriptions (user_id)
  where user_id is not null;

create table if not exists public.quiz_activity (
  user_id uuid primary key references auth.users (id) on delete cascade,
  last_activity_at timestamptz not null default now()
);

notify pgrst, 'reload schema';
