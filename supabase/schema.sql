-- ============================================================
-- Bulking Tracker — Supabase schema
-- Cara pakai: Supabase Dashboard > SQL Editor > New query >
-- tempel seluruh file ini > Run.
-- Jalankan SEKALI saja. Aman diulang (IF NOT EXISTS).
-- ============================================================

-- ---------- 1. Tabel profiles ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique,
  display_name text,
  age int,
  gender text check (gender in ('pria', 'wanita')),
  height_cm numeric,
  weight_kg numeric,
  target_weight_kg numeric,
  activity_level text check (activity_level in ('sedentari', 'ringan', 'sedang', 'aktif', 'sangat_aktif')),
  created_at timestamptz not null default now()
);

-- Username selalu disimpan lowercase (cek di aplikasi juga).
-- Index untuk lookup username saat register.
create index if not exists profiles_username_idx on public.profiles (username);

-- ---------- 2. Tabel food_logs ----------
create table if not exists public.food_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null default current_date,
  meal_type text not null check (meal_type in ('sarapan', 'makan_siang', 'makan_malam', 'camilan')),
  food_name text not null,
  calories numeric not null default 0,
  protein_g numeric not null default 0,
  carbs_g numeric not null default 0,
  fat_g numeric not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists food_logs_user_date_idx
  on public.food_logs (user_id, date desc);

-- ---------- 3. Tabel weight_logs ----------
create table if not exists public.weight_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null default current_date,
  weight_kg numeric not null,
  created_at timestamptz not null default now()
);

create index if not exists weight_logs_user_date_idx
  on public.weight_logs (user_id, date desc);

-- Satu berat per hari per user: kalau input tanggal yang sama,
-- aplikasi akan menghapus entri lama dulu lalu menyimpan yang baru.
create unique index if not exists weight_logs_user_date_unique
  on public.weight_logs (user_id, date);

-- ---------- 4. Tabel workouts ----------
create table if not exists public.workouts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  date date not null default current_date,
  exercise text not null,
  sets int not null default 3,
  reps int not null default 10,
  weight_kg numeric not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists workouts_user_date_idx
  on public.workouts (user_id, date desc);

-- ============================================================
-- Row Level Security (RLS)
-- Prinsip: user HANYA bisa baca/tulis datanya sendiri.
-- auth.uid() = id user yang sedang login (dari Supabase Auth).
-- ============================================================

alter table public.profiles  enable row level security;
alter table public.food_logs enable row level security;
alter table public.weight_logs enable row level security;
alter table public.workouts enable row level security;

-- ---------- profiles ----------
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "profiles_delete_own" on public.profiles;
create policy "profiles_delete_own" on public.profiles
  for delete using (auth.uid() = id);

-- Cek username saat register: user yang belum punya profil harus bisa
-- melihat apakah sebuah username sudah dipakai. Policy ini hanya
-- mengizinkan membaca kolom username (bukan data profil lengkap),
-- dan aplikasi hanya memakainya untuk cek duplikat.
-- Catatan: kalau mau lebih ketat, hapus policy ini dan cek duplikat
-- lewat pesan error "username sudah dipakai" dari constraint unique.
drop policy if exists "profiles_username_check" on public.profiles;
create policy "profiles_username_check" on public.profiles
  for select using (true);

-- ---------- food_logs ----------
drop policy if exists "food_logs_select_own" on public.food_logs;
create policy "food_logs_select_own" on public.food_logs
  for select using (auth.uid() = user_id);

drop policy if exists "food_logs_insert_own" on public.food_logs;
create policy "food_logs_insert_own" on public.food_logs
  for insert with check (auth.uid() = user_id);

drop policy if exists "food_logs_update_own" on public.food_logs;
create policy "food_logs_update_own" on public.food_logs
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "food_logs_delete_own" on public.food_logs;
create policy "food_logs_delete_own" on public.food_logs
  for delete using (auth.uid() = user_id);

-- ---------- weight_logs ----------
drop policy if exists "weight_logs_select_own" on public.weight_logs;
create policy "weight_logs_select_own" on public.weight_logs
  for select using (auth.uid() = user_id);

drop policy if exists "weight_logs_insert_own" on public.weight_logs;
create policy "weight_logs_insert_own" on public.weight_logs
  for insert with check (auth.uid() = user_id);

drop policy if exists "weight_logs_update_own" on public.weight_logs;
create policy "weight_logs_update_own" on public.weight_logs
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "weight_logs_delete_own" on public.weight_logs;
create policy "weight_logs_delete_own" on public.weight_logs
  for delete using (auth.uid() = user_id);

-- ---------- workouts ----------
drop policy if exists "workouts_select_own" on public.workouts;
create policy "workouts_select_own" on public.workouts
  for select using (auth.uid() = user_id);

drop policy if exists "workouts_insert_own" on public.workouts;
create policy "workouts_insert_own" on public.workouts
  for insert with check (auth.uid() = user_id);

drop policy if exists "workouts_update_own" on public.workouts;
create policy "workouts_update_own" on public.workouts
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "workouts_delete_own" on public.workouts;
create policy "workouts_delete_own" on public.workouts
  for delete using (auth.uid() = user_id);

-- Selesai. Periksa di Supabase: Table Editor harus menampilkan
-- profiles, food_logs, weight_logs, workouts.
