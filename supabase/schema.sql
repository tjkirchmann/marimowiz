-- =============================================================================
-- MarimoWiz — Idempotent Supabase Postgres Schema, RLS, RPCs & Storage
-- Run directly in Supabase SQL Editor or via `supabase db query`.
-- =============================================================================

-- 1. Extensions
create extension if not exists vector with schema extensions;

-- 2. Tables

-- 2a. Public User Profiles (auto-provisioned from auth.users via GitHub OAuth)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  avatar_url text,
  is_verified boolean not null default false,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2b. Published Lessons (metadata + pgvector semantic embedding)
create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  slug text unique not null,
  title text not null,
  description text not null,
  mode text not null check (mode in ('slides', 'app', 'notebook')),
  tags text[] not null default '{}',
  notebook_url text not null,
  wasm_url text,
  audio_url text,
  deck_json jsonb not null default '{}'::jsonb,
  socratic_questions jsonb not null default '[]'::jsonb,
  primary_sources jsonb not null default '[]'::jsonb,
  likes_count integer not null default 0,
  saves_count integer not null default 0,
  embedding extensions.vector(384),
  created_at timestamptz not null default now()
);

-- Ensure embedding column exists if migrating from an earlier table definition
alter table public.lessons
  add column if not exists embedding extensions.vector(384);

-- 2c. Likes & Saves
create table if not exists public.likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create table if not exists public.saves (
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

-- 2d. CLI Device Auth Sessions & Opaque Hashed Tokens (`mw_...`)
create table if not exists public.cli_auth_sessions (
  code text primary key,
  secret text not null,
  user_id uuid references public.profiles(id) on delete cascade,
  issued_token text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'consumed')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.cli_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text unique not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

-- 2e. Semantic Learning Queries (logged by `learn-search` Edge Function)
create table if not exists public.learning_queries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  query_text text not null,
  embedding extensions.vector(384),
  created_at timestamptz not null default now()
);

-- 3. Indexes
create index if not exists lessons_author_id_idx on public.lessons (author_id);
create index if not exists lessons_created_at_idx on public.lessons (created_at desc);
create index if not exists lessons_mode_idx on public.lessons (mode);
create index if not exists lessons_tags_gin_idx on public.lessons using gin (tags);
create index if not exists lessons_embedding_hnsw_idx
  on public.lessons
  using hnsw (embedding extensions.vector_cosine_ops);

create index if not exists likes_lesson_id_idx on public.likes (lesson_id);
create index if not exists saves_lesson_id_idx on public.saves (lesson_id);
create index if not exists cli_auth_sessions_expires_at_idx on public.cli_auth_sessions (expires_at);
create index if not exists cli_tokens_user_id_idx on public.cli_tokens (user_id);
create index if not exists learning_queries_user_id_idx on public.learning_queries (user_id);
create index if not exists learning_queries_created_at_idx on public.learning_queries (created_at desc);

-- 4. Triggers

-- 4a. Auto-provision public.profiles on auth.users insert
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
  final_username text;
begin
  base_username := coalesce(
    nullif(trim(new.raw_user_meta_data->>'user_name'), ''),
    nullif(trim(new.raw_user_meta_data->>'preferred_username'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'user_' || left(new.id::text, 8)
  );

  final_username := base_username;
  if exists (select 1 from public.profiles where username = final_username) then
    final_username := base_username || '_' || left(new.id::text, 6);
  end if;

  insert into public.profiles (id, username, avatar_url)
  values (
    new.id,
    final_username,
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- 4b. Maintain lessons.likes_count
create or replace function public.handle_likes_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (tg_op = 'INSERT') then
    update public.lessons
      set likes_count = likes_count + 1
      where id = new.lesson_id;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.lessons
      set likes_count = greatest(0, likes_count - 1)
      where id = old.lesson_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists on_likes_change on public.likes;
create trigger on_likes_change
  after insert or delete on public.likes
  for each row
  execute function public.handle_likes_count();

-- 4c. Maintain lessons.saves_count
create or replace function public.handle_saves_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (tg_op = 'INSERT') then
    update public.lessons
      set saves_count = saves_count + 1
      where id = new.lesson_id;
    return new;
  elsif (tg_op = 'DELETE') then
    update public.lessons
      set saves_count = greatest(0, saves_count - 1)
      where id = old.lesson_id;
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists on_saves_change on public.saves;
create trigger on_saves_change
  after insert or delete on public.saves
  for each row
  execute function public.handle_saves_count();

-- 5. Strict Row-Level Security (RLS)

alter table public.profiles enable row level security;
alter table public.lessons enable row level security;
alter table public.likes enable row level security;
alter table public.saves enable row level security;
alter table public.cli_auth_sessions enable row level security;
alter table public.cli_tokens enable row level security;
alter table public.learning_queries enable row level security;

-- Revoke direct client privileges on server-only CLI auth tables
revoke all on public.cli_auth_sessions from anon, authenticated;
revoke all on public.cli_tokens from anon, authenticated;

-- 5a. profiles policies
drop policy if exists "profiles_select_public" on public.profiles;
create policy "profiles_select_public"
  on public.profiles
  for select
  to anon, authenticated
  using (true);

drop policy if exists "profiles_update_own_no_escalation" on public.profiles;
create policy "profiles_update_own_no_escalation"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and is_verified = (select p.is_verified from public.profiles p where p.id = (select auth.uid()))
    and is_admin = (select p.is_admin from public.profiles p where p.id = (select auth.uid()))
  );

-- 5b. lessons policies
drop policy if exists "lessons_select_public" on public.lessons;
create policy "lessons_select_public"
  on public.lessons
  for select
  to anon, authenticated
  using (true);

drop policy if exists "lessons_insert_own" on public.lessons;
create policy "lessons_insert_own"
  on public.lessons
  for insert
  to authenticated
  with check ((select auth.uid()) = author_id);

drop policy if exists "lessons_update_owner_or_admin" on public.lessons;
create policy "lessons_update_owner_or_admin"
  on public.lessons
  for update
  to authenticated
  using (
    (select auth.uid()) = author_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.is_admin = true
    )
  )
  with check (
    (select auth.uid()) = author_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.is_admin = true
    )
  );

drop policy if exists "lessons_delete_owner_or_admin" on public.lessons;
create policy "lessons_delete_owner_or_admin"
  on public.lessons
  for delete
  to authenticated
  using (
    (select auth.uid()) = author_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.is_admin = true
    )
  );

-- 5c. likes policies
drop policy if exists "likes_select_public" on public.likes;
create policy "likes_select_public"
  on public.likes
  for select
  to anon, authenticated
  using (true);

drop policy if exists "likes_insert_own" on public.likes;
create policy "likes_insert_own"
  on public.likes
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "likes_delete_own" on public.likes;
create policy "likes_delete_own"
  on public.likes
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 5d. saves policies
drop policy if exists "saves_select_own" on public.saves;
create policy "saves_select_own"
  on public.saves
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "saves_insert_own" on public.saves;
create policy "saves_insert_own"
  on public.saves
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "saves_delete_own" on public.saves;
create policy "saves_delete_own"
  on public.saves
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 5e. cli_auth_sessions & cli_tokens: ZERO client policies (service_role only)

-- 5f. learning_queries policies
drop policy if exists "learning_queries_select_own_or_admin" on public.learning_queries;
create policy "learning_queries_select_own_or_admin"
  on public.learning_queries
  for select
  to authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.is_admin = true
    )
  );

drop policy if exists "learning_queries_insert_self_or_anon" on public.learning_queries;
create policy "learning_queries_insert_self_or_anon"
  on public.learning_queries
  for insert
  to anon, authenticated
  with check (
    user_id is null
    or (select auth.uid()) = user_id
  );

drop policy if exists "learning_queries_delete_own" on public.learning_queries;
create policy "learning_queries_delete_own"
  on public.learning_queries
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 6. SQL RPC Functions

-- 6a. Admin-only verification toggle
create or replace function public.admin_set_verified(
  target_user_id uuid,
  verified boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and is_admin = true
  ) then
    raise exception 'forbidden: admin required' using errcode = '42501';
  end if;

  update public.profiles
    set is_verified = verified
    where id = target_user_id;
end;
$$;

revoke all on function public.admin_set_verified(uuid, boolean) from public;
grant execute on function public.admin_set_verified(uuid, boolean) to authenticated, service_role;

-- 6b. Personalized "For You" Feed Ranking
create or replace function public.get_for_you_lessons(
  p_user_id uuid default null,
  p_limit int default 30
)
returns table (
  id uuid,
  author_id uuid,
  slug text,
  title text,
  description text,
  mode text,
  tags text[],
  notebook_url text,
  wasm_url text,
  audio_url text,
  deck_json jsonb,
  socratic_questions jsonb,
  primary_sources jsonb,
  likes_count integer,
  saves_count integer,
  created_at timestamptz,
  author_username text,
  author_avatar_url text,
  author_is_verified boolean,
  score double precision
)
language sql
stable
security invoker
set search_path = public
as $$
  with user_interacted_lessons as (
    select l.lesson_id from public.likes l where p_user_id is not null and l.user_id = p_user_id
    union
    select s.lesson_id from public.saves s where p_user_id is not null and s.user_id = p_user_id
  ),
  user_tags as (
    select distinct unnest(ls.tags) as tag
    from public.lessons ls
    join user_interacted_lessons ui on ui.lesson_id = ls.id
  ),
  user_authors as (
    select distinct ls.author_id
    from public.lessons ls
    join user_interacted_lessons ui on ui.lesson_id = ls.id
  ),
  scored as (
    select
      ls.id,
      ls.author_id,
      ls.slug,
      ls.title,
      ls.description,
      ls.mode,
      ls.tags,
      ls.notebook_url,
      ls.wasm_url,
      ls.audio_url,
      ls.deck_json,
      ls.socratic_questions,
      ls.primary_sources,
      ls.likes_count,
      ls.saves_count,
      ls.created_at,
      p.username as author_username,
      p.avatar_url as author_avatar_url,
      p.is_verified as author_is_verified,
      (
        (
          coalesce(
            (select count(*)::double precision from user_tags ut where ut.tag = any(ls.tags)),
            0.0
          ) * 3.0
        )
        + (case when exists (select 1 from user_authors ua where ua.author_id = ls.author_id) then 2.0 else 0.0 end)
        + ln(1.0 + ls.likes_count::double precision + ls.saves_count::double precision * 2.0)
        + (case when p.is_verified then 0.75 else 0.0 end)
        - (greatest(extract(epoch from (now() - ls.created_at)) / 86400.0, 0.0) * 0.08)
      ) as score
    from public.lessons ls
    join public.profiles p on p.id = ls.author_id
  )
  select *
  from scored
  order by score desc, created_at desc
  limit greatest(1, least(coalesce(p_limit, 30), 100));
$$;

grant execute on function public.get_for_you_lessons(uuid, int) to anon, authenticated, service_role;

-- 6c. Semantic Vector Search (`pgvector` cosine similarity with `gte-small` 384d)
create or replace function public.match_lessons(
  query_embedding extensions.vector(384),
  match_threshold float default 0.25,
  match_count int default 12
)
returns table (
  id uuid,
  author_id uuid,
  slug text,
  title text,
  description text,
  mode text,
  tags text[],
  notebook_url text,
  wasm_url text,
  audio_url text,
  deck_json jsonb,
  socratic_questions jsonb,
  primary_sources jsonb,
  likes_count integer,
  saves_count integer,
  created_at timestamptz,
  author_username text,
  author_avatar_url text,
  author_is_verified boolean,
  similarity double precision
)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    ls.id,
    ls.author_id,
    ls.slug,
    ls.title,
    ls.description,
    ls.mode,
    ls.tags,
    ls.notebook_url,
    ls.wasm_url,
    ls.audio_url,
    ls.deck_json,
    ls.socratic_questions,
    ls.primary_sources,
    ls.likes_count,
    ls.saves_count,
    ls.created_at,
    p.username as author_username,
    p.avatar_url as author_avatar_url,
    p.is_verified as author_is_verified,
    (1.0 - (ls.embedding <=> query_embedding))::double precision as similarity
  from public.lessons ls
  join public.profiles p on p.id = ls.author_id
  where ls.embedding is not null
    and (1.0 - (ls.embedding <=> query_embedding)) >= match_threshold
  order by ls.embedding <=> query_embedding asc
  limit greatest(1, least(coalesce(match_count, 12), 50));
$$;

grant execute on function public.match_lessons(extensions.vector(384), float, int) to anon, authenticated, service_role;

-- 7. Public Storage Bucket (`lessons-public`)
insert into storage.buckets (id, name, public, file_size_limit)
values ('lessons-public', 'lessons-public', true, 52428800)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit;

drop policy if exists "lessons_public_select" on storage.objects;
create policy "lessons_public_select"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'lessons-public');
