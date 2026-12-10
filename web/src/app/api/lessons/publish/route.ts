import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSiteUrl, getSupabaseAdminConfig } from "@/lib/supabase/env";
import { sha256Hex } from "@/lib/crypto";
import { sanitizePrimarySources, sanitizeSocraticQuestions } from "@/lib/sanitize";
import type { DeckJson, LessonMode } from "@/types/marimowiz";

interface WasmFilePayload {
  path: string;
  content_base64: string;
  content_type?: string;
}

interface PublishBody {
  slug?: string;
  title?: string;
  description?: string;
  mode?: LessonMode;
  tags?: string[];
  notebook_code?: string;
  deck_json?: Partial<DeckJson>;
  socratic_questions?: unknown;
  primary_sources?: unknown;
  audio_base64?: string | null;
  wasm_files?: WasmFilePayload[] | null;
}

function guessContentType(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".html")) return "text/html; charset=utf-8";
  if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript; charset=utf-8";
  if (lower.endsWith(".css")) return "text/css; charset=utf-8";
  if (lower.endsWith(".json")) return "application/json; charset=utf-8";
  if (lower.endsWith(".svg")) return "image/svg+xml";
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".wasm")) return "application/wasm";
  if (lower.endsWith(".woff2")) return "font/woff2";
  if (lower.endsWith(".py")) return "text/x-python; charset=utf-8";
  return "application/octet-stream";
}

function normalizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export async function POST(request: NextRequest) {
  const admin = createSupabaseAdminClient();
  const adminCfg = getSupabaseAdminConfig();
  if (!admin || !adminCfg) {
    return NextResponse.json(
      { error: "Supabase service role is not configured on Web Hub." },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const rawToken = match?.[1]?.trim() || "";
  if (!rawToken || !rawToken.startsWith("mw_")) {
    return NextResponse.json(
      { error: "Missing or invalid Authorization: Bearer mw_... token." },
      { status: 401 }
    );
  }

  const tokenHash = sha256Hex(rawToken);
  const { data: tokenRow, error: tokenErr } = await admin
    .from("cli_tokens")
    .select("id, user_id")
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (tokenErr || !tokenRow) {
    return NextResponse.json({ error: "Invalid or revoked CLI token." }, { status: 401 });
  }

  await admin
    .from("cli_tokens")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", tokenRow.id);

  const userId = String(tokenRow.user_id);

  let body: PublishBody;
  try {
    body = (await request.json()) as PublishBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const slug = normalizeSlug(body.slug || body.title || "");
  const title = (body.title || "").trim();
  const description = (body.description || "").trim();
  const mode: LessonMode =
    body.mode === "app" || body.mode === "notebook" ? body.mode : "slides";
  const notebookCode = typeof body.notebook_code === "string" ? body.notebook_code : "";

  if (!slug || !title || !notebookCode) {
    return NextResponse.json(
      { error: "Required fields: slug, title, and notebook_code." },
      { status: 400 }
    );
  }

  // Enforce strict privacy split: allowlist only sanitized questions & sources
  const sanitizedQuestions = sanitizeSocraticQuestions(
    body.socratic_questions ?? body.deck_json?.socratic_questions ?? []
  );
  const sanitizedSources = sanitizePrimarySources(
    body.primary_sources ?? body.deck_json?.primary_sources ?? []
  );

  const cleanDeck: DeckJson = {
    version: body.deck_json?.version ?? 1,
    title,
    mode,
    duration_ms:
      typeof body.deck_json?.duration_ms === "number" && body.deck_json.duration_ms > 0
        ? body.deck_json.duration_ms
        : 45000,
    cues: Array.isArray(body.deck_json?.cues) ? body.deck_json.cues : [],
    captions: Array.isArray(body.deck_json?.captions) ? body.deck_json.captions : [],
    socratic_questions: sanitizedQuestions,
    primary_sources: sanitizedSources,
  };

  const tags = Array.isArray(body.tags)
    ? body.tags
        .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
        .map((t) => t.trim().toLowerCase())
        .slice(0, 12)
    : [];

  const bucket = admin.storage.from("lessons-public");
  const baseKey = `${userId}/${slug}`;

  // 1. Upload pure notebook.py
  const notebookPath = `${baseKey}/notebook.py`;
  const { error: nbErr } = await bucket.upload(
    notebookPath,
    Buffer.from(notebookCode, "utf8"),
    { contentType: "text/x-python; charset=utf-8", upsert: true }
  );
  if (nbErr) {
    return NextResponse.json(
      { error: `Failed to upload notebook.py: ${nbErr.message}` },
      { status: 500 }
    );
  }
  const notebookUrl = bucket.getPublicUrl(notebookPath).data.publicUrl;

  // 2. Upload deck.json
  const deckPath = `${baseKey}/deck.json`;
  await bucket.upload(deckPath, Buffer.from(JSON.stringify(cleanDeck, null, 2), "utf8"), {
    contentType: "application/json; charset=utf-8",
    upsert: true,
  });

  // 3. Upload optional audio.mp3
  let audioUrl: string | null = null;
  if (typeof body.audio_base64 === "string" && body.audio_base64.trim().length > 0) {
    const audioPath = `${baseKey}/audio.mp3`;
    const audioBuf = Buffer.from(body.audio_base64, "base64");
    const { error: audioErr } = await bucket.upload(audioPath, audioBuf, {
      contentType: "audio/mpeg",
      upsert: true,
    });
    if (!audioErr) {
      audioUrl = bucket.getPublicUrl(audioPath).data.publicUrl;
    }
  }

  // 4. Upload optional wasm/ bundle files
  let wasmUrl: string | null = null;
  if (Array.isArray(body.wasm_files) && body.wasm_files.length > 0) {
    for (const file of body.wasm_files) {
      if (!file || typeof file.path !== "string" || typeof file.content_base64 !== "string") {
        continue;
      }
      const relPath = file.path.replace(/^\/+/, "").replace(/\.\./g, "");
      if (!relPath) continue;
      const objectPath = `${baseKey}/wasm/${relPath}`;
      const buf = Buffer.from(file.content_base64, "base64");
      await bucket.upload(objectPath, buf, {
        contentType: file.content_type || guessContentType(relPath),
        upsert: true,
      });
      if (relPath === "index.html") {
        wasmUrl = bucket.getPublicUrl(objectPath).data.publicUrl;
      }
    }
  }

  // 5. Upsert lesson row (prevent hijacking another author's slug)
  const { data: existing } = await admin
    .from("lessons")
    .select("id, author_id")
    .eq("slug", slug)
    .maybeSingle();

  if (existing && existing.author_id !== userId) {
    return NextResponse.json(
      { error: `Slug "${slug}" is already owned by another author.` },
      { status: 409 }
    );
  }

  const lessonPayload = {
    author_id: userId,
    slug,
    title,
    description: description || `Interactive Marimo lesson on ${title}.`,
    mode,
    tags,
    notebook_url: notebookUrl,
    wasm_url: wasmUrl,
    audio_url: audioUrl,
    deck_json: cleanDeck,
    socratic_questions: sanitizedQuestions,
    primary_sources: sanitizedSources,
  };

  const { data: upserted, error: upsertErr } = await admin
    .from("lessons")
    .upsert(lessonPayload, { onConflict: "slug" })
    .select("id, slug")
    .single();

  if (upsertErr || !upserted) {
    return NextResponse.json(
      { error: `Failed to save lesson metadata: ${upsertErr?.message ?? "unknown"}` },
      { status: 500 }
    );
  }

  // 6. Trigger embed-lesson Edge Function (best-effort, non-fatal if not deployed yet)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const embedHeaders: Record<string, string> = {
      "Content-Type": "application/json",
      apikey: adminCfg.serviceRoleKey,
    };
    if (!adminCfg.serviceRoleKey.startsWith("sb_")) {
      embedHeaders.Authorization = `Bearer ${adminCfg.serviceRoleKey}`;
    }
    await fetch(`${adminCfg.url}/functions/v1/embed-lesson`, {
      method: "POST",
      headers: embedHeaders,
      body: JSON.stringify({ lesson_id: upserted.id }),
      signal: controller.signal,
    });
    clearTimeout(timer);
  } catch {
    // Non-fatal: lesson is already live and searchable via fallback
  }

  const origin = new URL(request.url).origin;
  const siteUrl = getSiteUrl(origin);

  return NextResponse.json({
    slug: upserted.slug,
    lesson_id: upserted.id,
    url: `${siteUrl}/lesson/${encodeURIComponent(upserted.slug)}`,
  });
}
