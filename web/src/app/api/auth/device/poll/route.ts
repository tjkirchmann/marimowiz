import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase service role is not configured." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(request.url);
  const code = (searchParams.get("code") || "").trim().toUpperCase();
  const secret = (searchParams.get("secret") || "").trim();

  if (!code || !secret) {
    return NextResponse.json({ error: "Missing code or secret." }, { status: 400 });
  }

  const { data: session, error } = await admin
    .from("cli_auth_sessions")
    .select("code, secret, user_id, issued_token, status, expires_at")
    .eq("code", code)
    .maybeSingle();

  if (error || !session || session.secret !== secret) {
    return NextResponse.json({ status: "expired" }, { status: 404 });
  }

  if (new Date(session.expires_at).getTime() < Date.now() && session.status === "pending") {
    return NextResponse.json({ status: "expired" });
  }

  if (session.status === "pending") {
    return NextResponse.json({ status: "pending" });
  }

  if (session.status === "consumed") {
    return NextResponse.json({ status: "consumed" });
  }

  if (session.status === "approved" && session.issued_token && session.user_id) {
    const token = session.issued_token;

    // Immediately consume & wipe issued_token so it can only be retrieved once
    await admin
      .from("cli_auth_sessions")
      .update({ status: "consumed", issued_token: null })
      .eq("code", code);

    const { data: profile } = await admin
      .from("profiles")
      .select("username, avatar_url, is_verified")
      .eq("id", session.user_id)
      .maybeSingle();

    return NextResponse.json({
      status: "approved",
      token,
      username: profile?.username ?? "marimowiz_user",
      avatar_url: profile?.avatar_url ?? null,
      is_verified: Boolean(profile?.is_verified),
    });
  }

  return NextResponse.json({ status: "expired" });
}
