#!/usr/bin/env node
/**
 * MarimoWiz Lesson Seeder (Zero external dependencies — Node 22+)
 *
 * Usage:
 *   export PATH="/Users/ty/.nvm/versions/node/v22.16.0/bin:$PATH"
 *   SUPABASE_URL="https://<ref>.supabase.co" \
 *   SUPABASE_SERVICE_ROLE_KEY="<service-role-key>" \
 *   node supabase/seed/seed-lessons.mjs
 *
 * Optional env:
 *   SEED_AUTHOR_ID="<existing-profile-uuid>"  # reuse a specific profile instead of creating `marimowiz`
 */

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));

const SUPABASE_URL = (
  process.env.SUPABASE_URL ??
  process.env.NEXT_PUBLIC_SUPABASE_URL ??
  ""
).replace(/\/+$/, "");
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const EXPLICIT_AUTHOR_ID = process.env.SEED_AUTHOR_ID?.trim() || null;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.error(
    "Missing required environment variables: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY",
  );
  process.exit(1);
}

const defaultHeaders = SERVICE_ROLE_KEY.startsWith("sb_")
  ? { apikey: SERVICE_ROLE_KEY }
  : {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    };

async function apiJson(path, options = {}) {
  const res = await fetch(`${SUPABASE_URL}${path}`, {
    ...options,
    headers: {
      ...defaultHeaders,
      "Content-Type": "application/json",
      ...(options.headers ?? {}),
    },
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { ok: res.ok, status: res.status, data: json };
}

async function resolveOrCreateAuthorId() {
  if (EXPLICIT_AUTHOR_ID) {
    const check = await apiJson(
      `/rest/v1/profiles?id=eq.${encodeURIComponent(EXPLICIT_AUTHOR_ID)}&select=id,username`,
    );
    if (!check.ok || !Array.isArray(check.data) || check.data.length === 0) {
      throw new Error(
        `SEED_AUTHOR_ID ${EXPLICIT_AUTHOR_ID} not found in public.profiles`,
      );
    }
    console.log(
      `Using existing profile: @${check.data[0].username} (${check.data[0].id})`,
    );
    return check.data[0].id;
  }

  // 1. Check if `marimowiz` profile already exists
  const existing = await apiJson(
    "/rest/v1/profiles?username=eq.marimowiz&select=id,username,is_verified",
  );
  if (existing.ok && Array.isArray(existing.data) && existing.data.length > 0) {
    const profile = existing.data[0];
    if (!profile.is_verified) {
      await apiJson(`/rest/v1/profiles?id=eq.${profile.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_verified: true }),
      });
    }
    console.log(`Reusing system profile: @${profile.username} (${profile.id})`);
    return profile.id;
  }

  // 2. Create auth.users system account (triggers handle_new_user -> public.profiles)
  const systemEmail = "studio@marimowiz.dev";
  const createUser = await apiJson("/auth/v1/admin/users", {
    method: "POST",
    body: JSON.stringify({
      email: systemEmail,
      email_confirm: true,
      user_metadata: {
        user_name: "marimowiz",
        avatar_url: "https://avatars.githubusercontent.com/u/9919?v=4",
      },
    }),
  });

  let userId = createUser.ok ? createUser.data?.id : null;

  // If user already exists in auth.users, look them up via admin list
  if (!userId) {
    const listRes = await apiJson("/auth/v1/admin/users?page=1&per_page=100");
    const found = listRes.data?.users?.find((u) => u.email === systemEmail);
    if (!found) {
      throw new Error(
        `Failed to create or locate system auth user (${createUser.status}): ${JSON.stringify(createUser.data)}`,
      );
    }
    userId = found.id;
  }

  // Ensure profile exists and is marked verified
  const upsertProfile = await apiJson("/rest/v1/profiles?on_conflict=id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({
      id: userId,
      username: "marimowiz",
      avatar_url: "https://avatars.githubusercontent.com/u/9919?v=4",
      is_verified: true,
    }),
  });

  if (!upsertProfile.ok) {
    throw new Error(
      `Failed to upsert system profile: ${JSON.stringify(upsertProfile.data)}`,
    );
  }

  console.log(`Created verified system profile: @marimowiz (${userId})`);
  return userId;
}

async function uploadPublicObject(objectPath, content, contentType) {
  const res = await fetch(
    `${SUPABASE_URL}/storage/v1/object/lessons-public/${objectPath}`,
    {
      method: "POST",
      headers: {
        ...defaultHeaders,
        "Content-Type": contentType,
        "x-upsert": "true",
      },
      body: content,
    },
  );
  if (!res.ok) {
    const body = await res.text();
    throw new Error(
      `Storage upload failed for ${objectPath} (${res.status}): ${body}`,
    );
  }
  return `${SUPABASE_URL}/storage/v1/object/public/lessons-public/${objectPath}`;
}

async function main() {
  const rawLessons = await readFile(join(__dirname, "lessons-data.json"), "utf8");
  const lessons = JSON.parse(rawLessons);

  console.log(`Seeding ${lessons.length} MarimoWiz showcase lessons into ${SUPABASE_URL}...`);
  const authorId = await resolveOrCreateAuthorId();

  const results = [];

  for (const item of lessons) {
    const notebookPath = join(__dirname, "notebooks", `${item.slug}.py`);
    const notebookSource = await readFile(notebookPath, "utf8");

    // 1. Upload pure notebook.py and compiled deck.json to lessons-public
    const notebookUrl = await uploadPublicObject(
      `${authorId}/${item.slug}/notebook.py`,
      notebookSource,
      "text/x-python; charset=utf-8",
    );
    await uploadPublicObject(
      `${authorId}/${item.slug}/deck.json`,
      JSON.stringify(item.deck_json, null, 2),
      "application/json",
    );

    // 2. Upsert lesson metadata into public.lessons
    const upsertRes = await apiJson("/rest/v1/lessons?on_conflict=slug", {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify({
        author_id: authorId,
        slug: item.slug,
        title: item.title,
        description: item.description,
        mode: item.mode,
        tags: item.tags,
        notebook_url: notebookUrl,
        wasm_url: null,
        audio_url: null,
        deck_json: item.deck_json,
        socratic_questions: item.deck_json.socratic_questions ?? [],
        primary_sources: item.deck_json.primary_sources ?? [],
        likes_count: item.likes_count ?? 0,
        saves_count: item.saves_count ?? 0,
      }),
    });

    if (!upsertRes.ok || !Array.isArray(upsertRes.data) || !upsertRes.data[0]) {
      throw new Error(
        `Failed to upsert lesson "${item.slug}" (${upsertRes.status}): ${JSON.stringify(upsertRes.data)}`,
      );
    }

    const savedLesson = upsertRes.data[0];

    // 3. Invoke embed-lesson Edge Function so pgvector search works immediately
    let embedStatus = "ok";
    const embedRes = await apiJson("/functions/v1/embed-lesson", {
      method: "POST",
      body: JSON.stringify({ lesson_id: savedLesson.id }),
    });

    if (!embedRes.ok) {
      embedStatus = `skipped (${embedRes.status}: deploy embed-lesson Edge Function first)`;
      console.warn(
        `  [warn] embed-lesson for ${item.slug} returned ${embedRes.status}: ${JSON.stringify(embedRes.data)}`,
      );
    }

    results.push({
      slug: item.slug,
      id: savedLesson.id,
      mode: item.mode,
      embed: embedStatus,
    });
    console.log(`  ✓ ${item.slug} (${savedLesson.id}) — embedding: ${embedStatus}`);
  }

  console.log("\nSeed complete:");
  console.table(results);
}

main().catch((err) => {
  console.error("\nSeed failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
