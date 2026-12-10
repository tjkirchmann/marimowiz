import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json({ error: "Sign in with GitHub once Supabase is connected." }, { status: 503 });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as { lesson_id?: string };
  const lessonId = typeof body.lesson_id === "string" ? body.lesson_id.trim() : "";
  if (!lessonId || lessonId.startsWith("showcase-")) {
    return NextResponse.json({ error: "Invalid lesson_id." }, { status: 400 });
  }

  const { data: existing } = await supabase
    .from("likes")
    .select("lesson_id")
    .eq("user_id", user.id)
    .eq("lesson_id", lessonId)
    .maybeSingle();

  if (existing) {
    const { error } = await supabase
      .from("likes")
      .delete()
      .eq("user_id", user.id)
      .eq("lesson_id", lessonId);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ active: false });
  }

  const { error } = await supabase.from("likes").insert({
    user_id: user.id,
    lesson_id: lessonId,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ active: true });
}
