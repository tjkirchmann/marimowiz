# Doc 1: Supabase Schema, Auth, RLS & Device Login Spec

## 1. Auth Rules
- **Provider:** GitHub OAuth **ONLY**.
- **Do NOT add Email Magic Links** — Supabase's built-in SMTP hard-caps at 2 emails/hour (`429 over_email_send_rate_limit`) and will break live demos.
- **Callback URL:** `https://<project-ref>.supabase.co/auth/v1/callback`
- **Redirect URLs:** `http://localhost:3000/**`, `https://*.vercel.app/**`
- **Profile Auto-Provisioning:** `AFTER INSERT ON auth.users` trigger inserts into `public.profiles`:
  - `username`: `coalesce(new.raw_user_meta_data->>'user_name', new.raw_user_meta_data->>'preferred_username', split_part(new.email, '@', 1), 'user_' || left(new.id::text, 8))`
  - `avatar_url`: `new.raw_user_meta_data->>'avatar_url'`

---

## 2. Database Tables (`supabase/schema.sql`)

### `profiles`
- `id uuid primary key references auth.users(id) on delete cascade`
- `username text unique not null`
- `avatar_url text`
- `is_verified boolean not null default false`
- `is_admin boolean not null default false`
- `created_at timestamptz not null default now()`

### `lessons`
- `id uuid primary key default gen_random_uuid()`
- `author_id uuid not null references profiles(id) on delete cascade`
- `slug text unique not null`
- `title text not null`
- `description text not null`
- `mode text not null check (mode in ('slides', 'app', 'notebook'))`
- `tags text[] not null default '{}'`
- `notebook_url text not null`
- `wasm_url text` *(nullable fallback if a notebook uses non-WASM Python)*
- `audio_url text`
- `deck_json jsonb not null default '{}'`
- `socratic_questions jsonb not null default '[]'` *(sanitized questions ONLY — zero user input)*
- `primary_sources jsonb not null default '[]'`
- `likes_count integer not null default 0`
- `saves_count integer not null default 0`
- `created_at timestamptz not null default now()`

### `likes` & `saves`
- `likes(user_id uuid references profiles(id) on delete cascade, lesson_id uuid references lessons(id) on delete cascade, created_at timestamptz default now(), primary key (user_id, lesson_id))`
- `saves(user_id uuid references profiles(id) on delete cascade, lesson_id uuid references lessons(id) on delete cascade, created_at timestamptz default now(), primary key (user_id, lesson_id))`
- Add `AFTER INSERT OR DELETE` triggers maintaining `lessons.likes_count` and `lessons.saves_count`.

### `cli_auth_sessions` & `cli_tokens` (`gh auth login` Flow)
Using hashed opaque bearer tokens (`sm_...`) in `cli_tokens` lets local coding agents stay signed in permanently without brittle Supabase JWT refresh loops:
- `cli_auth_sessions`:
  - `code text primary key` *(8-char human-readable code, e.g. `MARA-7K2P`)*
  - `secret text not null` *(high-entropy poll secret returned only to `/start` caller)*
  - `user_id uuid references profiles(id) on delete cascade`
  - `issued_token text` *(cleared immediately upon poll consumption)*
  - `status text not null check (status in ('pending', 'approved', 'consumed')) default 'pending'`
  - `expires_at timestamptz not null` *(10-minute TTL)*
- `cli_tokens`:
  - `id uuid primary key default gen_random_uuid()`
  - `user_id uuid not null references profiles(id) on delete cascade`
  - `token_hash text unique not null` *(SHA-256 hex of raw `sm_...` token)*
  - `created_at timestamptz not null default now()`
  - `last_used_at timestamptz`

---

## 3. Strict Row-Level Security (RLS)
Enable RLS on ALL tables:

- **`profiles`**:
  - `SELECT`: `true` (public profiles).
  - `UPDATE`: `auth.uid() = id` **WITH CHECK**:
    ```sql
    is_verified = (select p.is_verified from profiles p where p.id = auth.uid())
    and is_admin = (select p.is_admin from profiles p where p.id = auth.uid())
    ```
    *(Guarantees no user can self-verify or self-promote via client API.)*
- **`lessons`**:
  - `SELECT`: `true`
  - `INSERT`: `auth.uid() = author_id`
  - `UPDATE` / `DELETE`: `auth.uid() = author_id or exists (select 1 from profiles where id = auth.uid() and is_admin = true)`
- **`likes` & `saves`**:
  - `SELECT`: `true` (likes) / `auth.uid() = user_id` (saves)
  - `INSERT` / `DELETE`: `auth.uid() = user_id`
- **`cli_auth_sessions` & `cli_tokens`**:
  - RLS enabled with **zero** client policies. Accessed exclusively by server-side Next.js API routes using `SUPABASE_SERVICE_ROLE_KEY`.

---

## 4. Required SQL RPC Functions

### `admin_set_verified(target_user_id uuid, verified boolean)`
- `SECURITY DEFINER`, `SET search_path = public`.
- Checks:
  ```sql
  if not exists (select 1 from profiles where id = auth.uid() and is_admin = true) then
    raise exception 'forbidden: admin required';
  end if;
  update profiles set is_verified = verified where id = target_user_id;
  ```

### `get_for_you_lessons(p_user_id uuid default null, p_limit int default 30)`
- Collects distinct `tags` and `author_id` from all lessons the user has in `likes` or `saves`.
- Scores each lesson:
  ```text
  score = (matching_tag_overlap * 3.0)
        + (liked_author_bonus * 2.0)
        + ln(1 + likes_count + saves_count * 2.0)
        + (0.75 if author.is_verified else 0.0)
        - (age_in_days * 0.08)
  ```
- Joins `profiles` (`username`, `avatar_url`, `is_verified`) and returns rows sorted by `score desc, created_at desc`.
- Gracefully ranks by trending + verified + recency when `p_user_id` is `null`.

---

## 5. Storage Bucket
- Public bucket: `lessons-public`
- Object key convention:
  - `<user_id>/<slug>/notebook.py`
  - `<user_id>/<slug>/audio.mp3`
  - `<user_id>/<slug>/deck.json`
  - `<user_id>/<slug>/wasm/index.html` (+ static assets)
- Uploads performed server-side via `POST /api/lessons/publish` after authenticating the `Authorization: Bearer sm_...` token against `cli_tokens`.

---

## Redirect Guardrails
If an agent tries any of the following, redirect it back to this doc:
- Adding Email Magic Link auth or custom SMTP setup
- Letting client-side code directly update `profiles.is_verified`
- Storing raw unhashed CLI tokens in `cli_tokens`
- Trying to persist Supabase JWT refresh tokens inside `~/.socratic-marimo/auth.json` instead of opaque `cli_tokens`
