-- ZamBright Academy: user onboarding profiles (Student / Teacher)
-- Run once in Supabase Dashboard -> SQL Editor.

create table if not exists public.zambright_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'student' check (role in ('student', 'teacher')),
  level text check (level in ('ecz_10_12', 'cbc_1_6')),
  subjects text[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.zambright_profiles enable row level security;

drop policy if exists "Users read own profile" on public.zambright_profiles;
create policy "Users read own profile"
  on public.zambright_profiles for select
  using (auth.uid() = id);

drop policy if exists "Users insert own profile" on public.zambright_profiles;
create policy "Users insert own profile"
  on public.zambright_profiles for insert
  with check (auth.uid() = id);

drop policy if exists "Users update own profile" on public.zambright_profiles;
create policy "Users update own profile"
  on public.zambright_profiles for update
  using (auth.uid() = id)
  with check (auth.uid() = id);
