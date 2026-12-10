# MarimoWiz — Supabase Backend (1-Minute Deploy)

Everything needed to stand up the MarimoWiz database, strict RLS policies, `pgvector` semantic search (`gte-small`), storage bucket, and 4 interactive showcase lessons.

## Files

- [`schema.sql`](./schema.sql) — Idempotent Postgres schema (`vector` extension, tables, indexes, triggers, strict RLS, RPCs, `lessons-public` storage bucket).
- [`functions/embed-lesson/index.ts`](./functions/embed-lesson/index.ts) — Deno Edge Function using `Supabase.ai.Session('gte-small')` to embed lessons into `lessons.embedding` (384d).
- [`functions/learn-search/index.ts`](./functions/learn-search/index.ts) — Deno Edge Function embedding queries, running `match_lessons` cosine search, logging `learning_queries`, and returning `{ matches, agent_prompt }`.
- [`seed/notebooks/`](./seed/notebooks/) — 4 pure, Pyodide/WASM-ready Marimo `.py` showcase lessons (zero framework/CSS boilerplate inside cells).
- [`seed/lessons-data.json`](./seed/lessons-data.json) — Metadata, anti-slop captions, deterministic cues, Socratic questions, and primary sources.
- [`seed/seed-lessons.mjs`](./seed/seed-lessons.mjs) — Zero-dependency Node 22 seeder (uploads notebooks + decks, upserts rows, triggers `embed-lesson`).

---

## 1-Minute Setup Steps

### 1. Apply Database Schema, RLS, RPCs & Storage
Open **Supabase Dashboard → SQL Editor → New Query**, paste the entire contents of [`supabase/schema.sql`](./schema.sql), and click **Run**.

*(The file is 100% idempotent — safe to re-run at any time.)*

### 2. Enable GitHub OAuth (Only Auth Provider)
1. **Authentication → Providers → GitHub** → enable and paste your GitHub OAuth App Client ID & Secret.
2. **GitHub OAuth Callback URL:** `https://<project-ref>.supabase.co/auth/v1/callback`
3. **Authentication → URL Configuration → Redirect URLs:** add `http://localhost:3000/**` and `https://*.vercel.app/**`.
4. Leave Email/Magic Link disabled (avoids Supabase SMTP rate limits).

### 3. Deploy Edge Functions (`gte-small` Embeddings + Semantic Search)
```bash
supabase login
supabase link --project-ref <project-ref>
supabase functions deploy embed-lesson --no-verify-jwt
supabase functions deploy learn-search --no-verify-jwt
```
*(Optional: In **Database → Webhooks**, point `INSERT`/`UPDATE` on `public.lessons` to `/functions/v1/embed-lesson` as an automatic backup in addition to the publish API call.)*

### 4. Seed the 4 Showcase Lessons & Generate Embeddings
```bash
SUPABASE_URL="https://<project-ref>.supabase.co" \
SUPABASE_SERVICE_ROLE_KEY="<service-role-key>" \
node supabase/seed/seed-lessons.mjs
```
*(Optional: set `SEED_AUTHOR_ID=<profile-uuid>` to assign seeded lessons to your own profile instead of the `@marimowiz` verified system profile.)*

### 5. Verify `pgvector` Semantic Search
```bash
curl -s -X POST "https://<project-ref>.supabase.co/functions/v1/learn-search" \
  -H "Authorization: Bearer <anon-key>" \
  -H "Content-Type: application/json" \
  -d '{"query": "why do transformers scale dot product attention?", "match_count": 3}' | jq .
```

### 6. Promote Yourself to Admin (Optional, for `/admin` Verification Console)
Run once in the SQL Editor after signing in via GitHub OAuth:
```sql
update public.profiles
set is_admin = true, is_verified = true
where username = '<your-github-username>';
```
