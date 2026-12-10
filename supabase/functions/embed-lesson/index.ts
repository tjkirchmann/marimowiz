import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

interface SocraticQuestionLike {
  prompt?: string;
  hint?: string;
}

interface LessonRow {
  id: string;
  title: string;
  description: string;
  tags: string[] | null;
  socratic_questions: SocraticQuestionLike[] | null;
}

interface EmbedRequestBody {
  lesson_id?: string;
  id?: string;
  record?: Partial<LessonRow> & { id?: string };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function buildEmbeddingInput(lesson: LessonRow): string {
  const parts: string[] = [];

  if (lesson.title) {
    parts.push(`Title: ${lesson.title.trim()}`);
  }
  if (lesson.description) {
    parts.push(`Description: ${lesson.description.trim()}`);
  }
  if (Array.isArray(lesson.tags) && lesson.tags.length > 0) {
    parts.push(`Tags: ${lesson.tags.join(", ")}`);
  }
  if (Array.isArray(lesson.socratic_questions) && lesson.socratic_questions.length > 0) {
    const prompts = lesson.socratic_questions
      .map((q) => {
        if (!q || typeof q !== "object") return "";
        const pieces = [q.prompt, q.hint].filter(
          (v): v is string => typeof v === "string" && v.trim().length > 0,
        );
        return pieces.join(" — ");
      })
      .filter(Boolean);

    if (prompts.length > 0) {
      parts.push(`Questions: ${prompts.join(" | ")}`);
    }
  }

  return parts.join("\n").slice(0, 4000);
}

const embeddingModel = new Supabase.ai.Session("gte-small");

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse(
        { error: "Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY" },
        500,
      );
    }

    const body = (await req.json()) as EmbedRequestBody;
    const lessonId = body.lesson_id ?? body.record?.id ?? body.id;

    if (!lessonId || typeof lessonId !== "string") {
      return jsonResponse(
        { error: "Missing lesson_id or webhook record.id in request body" },
        400,
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let lesson: LessonRow | null = null;

    // Use webhook payload directly when all fields are already present
    if (
      body.record &&
      typeof body.record.id === "string" &&
      typeof body.record.title === "string" &&
      typeof body.record.description === "string"
    ) {
      lesson = {
        id: body.record.id,
        title: body.record.title,
        description: body.record.description,
        tags: Array.isArray(body.record.tags) ? body.record.tags : [],
        socratic_questions: Array.isArray(body.record.socratic_questions)
          ? body.record.socratic_questions
          : [],
      };
    } else {
      const { data, error } = await supabase
        .from("lessons")
        .select("id, title, description, tags, socratic_questions")
        .eq("id", lessonId)
        .single();

      if (error || !data) {
        return jsonResponse(
          { error: `Lesson not found: ${error?.message ?? lessonId}` },
          404,
        );
      }
      lesson = data as LessonRow;
    }

    const inputText = buildEmbeddingInput(lesson);
    if (!inputText) {
      return jsonResponse({ error: "Lesson has no text to embed" }, 400);
    }

    const rawEmbedding = await embeddingModel.run(inputText, {
      mean_pool: true,
      normalize: true,
    });
    const embedding = Array.from(rawEmbedding as ArrayLike<number>);

    if (embedding.length !== 384) {
      return jsonResponse(
        {
          error: `Unexpected embedding dimension: expected 384, got ${embedding.length}`,
        },
        500,
      );
    }

    const { error: updateError } = await supabase
      .from("lessons")
      .update({ embedding: JSON.stringify(embedding) })
      .eq("id", lesson.id);

    if (updateError) {
      return jsonResponse(
        { error: `Failed to store embedding: ${updateError.message}` },
        500,
      );
    }

    return jsonResponse({
      ok: true,
      lesson_id: lesson.id,
      dimensions: embedding.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[embed-lesson] error:", message);
    return jsonResponse({ error: message }, 500);
  }
});
