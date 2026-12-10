import { NextResponse, type NextRequest } from "next/server";
import { fetchLessonBySlug } from "@/lib/lessons-data";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const lesson = await fetchLessonBySlug(slug);

  if (!lesson) {
    return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  }

  const format = new URL(request.url).searchParams.get("format");
  if (format === "py") {
    const code =
      lesson.fallback_notebook_code ||
      `import marimo\n\napp = marimo.App()\n\n@app.cell\ndef _():\n    import marimo as mo\n    mo.md("# ${lesson.title.replace(/"/g, '\\"')}")\n    return (mo,)\n`;
    return new NextResponse(code, {
      status: 200,
      headers: {
        "Content-Type": "text/x-python; charset=utf-8",
        "Content-Disposition": `attachment; filename="${lesson.slug}.py"`,
      },
    });
  }

  return NextResponse.json({ lesson });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  // RLS enforces `auth.uid() = author_id OR is_admin = true`
  const { error } = await supabase.from("lessons").delete().eq("slug", slug);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }

  return NextResponse.json({ ok: true });
}
