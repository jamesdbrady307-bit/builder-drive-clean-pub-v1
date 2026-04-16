create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  avatar_url text,
  driving_identity text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  preferences jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.saved_routes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_key text not null,
  item_type text not null check (item_type in ('scenic_route', 'destination', 'custom_route')),
  name text not null,
  subtitle text,
  address text,
  route_id text,
  provider_place_id text,
  icon text,
  coordinate jsonb,
  polyline_coordinates jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  is_saved boolean not null default true,
  is_favorite boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint saved_routes_user_key unique (user_id, client_key)
);

create table if not exists public.drive_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  client_drive_id text not null,
  route_id text,
  route_name text,
  destination_name text,
  region text,
  trip_type text not null check (trip_type in ('scenic', 'destination', 'custom')),
  distance_miles numeric(10, 2) not null default 0,
  duration_minutes integer not null default 0,
  average_speed_mph numeric(10, 2) not null default 0,
  max_speed_mph numeric(10, 2) not null default 0,
  time_of_day text,
  completed_at timestamptz not null default timezone('utc', now()),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint drive_history_user_key unique (user_id, client_drive_id)
);

create table if not exists public.achievements_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  achievement_id text not null,
  progress numeric(8, 2) not null default 0,
  current_value numeric(12, 2) not null default 0,
  unlocked boolean not null default false,
  unlocked_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, achievement_id)
);

create table if not exists public.route_photos (
  id uuid primary key default gen_random_uuid(),
  route_id text not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  storage_path text not null unique,
  photo_url text,
  width integer,
  height integer,
  is_visible boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists set_profiles_updated_at on public.profiles;
create trigger set_profiles_updated_at
before update on public.profiles
for each row
execute procedure public.set_updated_at();

drop trigger if exists set_preferences_updated_at on public.user_preferences;
create trigger set_preferences_updated_at
before update on public.user_preferences
for each row
execute procedure public.set_updated_at();

drop trigger if exists set_saved_routes_updated_at on public.saved_routes;
create trigger set_saved_routes_updated_at
before update on public.saved_routes
for each row
execute procedure public.set_updated_at();

drop trigger if exists set_drive_history_updated_at on public.drive_history;
create trigger set_drive_history_updated_at
before update on public.drive_history
for each row
execute procedure public.set_updated_at();

drop trigger if exists set_achievements_updated_at on public.achievements_progress;
create trigger set_achievements_updated_at
before update on public.achievements_progress
for each row
execute procedure public.set_updated_at();

drop trigger if exists set_route_photos_updated_at on public.route_photos;
create trigger set_route_photos_updated_at
before update on public.route_photos
for each row
execute procedure public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name, driving_identity)
  values (
    new.id,
    new.email,
    split_part(coalesce(new.email, 'driver@builderdrive.app'), '@', 1),
    'Builder Drive Member'
  )
  on conflict (id) do update
  set email = excluded.email,
      display_name = coalesce(public.profiles.display_name, excluded.display_name),
      driving_identity = coalesce(public.profiles.driving_identity, excluded.driving_identity);

  insert into public.user_preferences (user_id, preferences)
  values (new.id, '{}'::jsonb)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row
execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.saved_routes enable row level security;
alter table public.drive_history enable row level security;
alter table public.achievements_progress enable row level security;
alter table public.route_photos enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
on public.profiles
for select
using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
on public.profiles
for insert
with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
on public.profiles
for update
using (auth.uid() = id)
with check (auth.uid() = id);

drop policy if exists "preferences_select_own" on public.user_preferences;
create policy "preferences_select_own"
on public.user_preferences
for select
using (auth.uid() = user_id);

drop policy if exists "preferences_insert_own" on public.user_preferences;
create policy "preferences_insert_own"
on public.user_preferences
for insert
with check (auth.uid() = user_id);

drop policy if exists "preferences_update_own" on public.user_preferences;
create policy "preferences_update_own"
on public.user_preferences
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "saved_routes_select_own" on public.saved_routes;
create policy "saved_routes_select_own"
on public.saved_routes
for select
using (auth.uid() = user_id);

drop policy if exists "saved_routes_insert_own" on public.saved_routes;
create policy "saved_routes_insert_own"
on public.saved_routes
for insert
with check (auth.uid() = user_id);

drop policy if exists "saved_routes_update_own" on public.saved_routes;
create policy "saved_routes_update_own"
on public.saved_routes
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "saved_routes_delete_own" on public.saved_routes;
create policy "saved_routes_delete_own"
on public.saved_routes
for delete
using (auth.uid() = user_id);

drop policy if exists "drive_history_select_own" on public.drive_history;
create policy "drive_history_select_own"
on public.drive_history
for select
using (auth.uid() = user_id);

drop policy if exists "drive_history_insert_own" on public.drive_history;
create policy "drive_history_insert_own"
on public.drive_history
for insert
with check (auth.uid() = user_id);

drop policy if exists "drive_history_update_own" on public.drive_history;
create policy "drive_history_update_own"
on public.drive_history
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "drive_history_delete_own" on public.drive_history;
create policy "drive_history_delete_own"
on public.drive_history
for delete
using (auth.uid() = user_id);

drop policy if exists "achievements_select_own" on public.achievements_progress;
create policy "achievements_select_own"
on public.achievements_progress
for select
using (auth.uid() = user_id);

drop policy if exists "achievements_insert_own" on public.achievements_progress;
create policy "achievements_insert_own"
on public.achievements_progress
for insert
with check (auth.uid() = user_id);

drop policy if exists "achievements_update_own" on public.achievements_progress;
create policy "achievements_update_own"
on public.achievements_progress
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "achievements_delete_own" on public.achievements_progress;
create policy "achievements_delete_own"
on public.achievements_progress
for delete
using (auth.uid() = user_id);

drop policy if exists "route_photos_select_visible" on public.route_photos;
create policy "route_photos_select_visible"
on public.route_photos
for select
using (is_visible = true or auth.uid() = user_id);

drop policy if exists "route_photos_insert_own" on public.route_photos;
create policy "route_photos_insert_own"
on public.route_photos
for insert
with check (auth.uid() = user_id);

drop policy if exists "route_photos_update_own" on public.route_photos;
create policy "route_photos_update_own"
on public.route_photos
for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "route_photos_delete_own" on public.route_photos;
create policy "route_photos_delete_own"
on public.route_photos
for delete
using (auth.uid() = user_id);

insert into storage.buckets (id, name, public)
values ('route-photos', 'route-photos', true)
on conflict (id) do nothing;

drop policy if exists "route_photo_bucket_public_read" on storage.objects;
create policy "route_photo_bucket_public_read"
on storage.objects
for select
using (bucket_id = 'route-photos');

drop policy if exists "route_photo_bucket_insert_authenticated" on storage.objects;
create policy "route_photo_bucket_insert_authenticated"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'route-photos'
  and auth.uid()::text = (storage.foldername(name))[2]
);

drop policy if exists "route_photo_bucket_update_own" on storage.objects;
create policy "route_photo_bucket_update_own"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'route-photos'
  and auth.uid()::text = (storage.foldername(name))[2]
)
with check (
  bucket_id = 'route-photos'
  and auth.uid()::text = (storage.foldername(name))[2]
);

drop policy if exists "route_photo_bucket_delete_own" on storage.objects;
create policy "route_photo_bucket_delete_own"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'route-photos'
  and auth.uid()::text = (storage.foldername(name))[2]
);
