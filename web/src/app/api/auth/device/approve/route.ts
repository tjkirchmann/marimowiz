import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { generateCliToken, sha256Hex } from "@/lib/crypto";

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const admin = createSupabaseAdminClient();

  if (!supabase || !admin) {
    return NextResponse.json(
      { error: "Supabase is not configured on this server." },
      { status: 503 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in with GitHub first." }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as { code?: string };
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!code) {
    return NextResponse.json({ error: "Missing device code." }, { status: 400 });
  }

  const { data: session, error: sessionError } = await admin
    .from("cli_auth_sessions")
    .select("code, status, expires_at")
    .eq("code", code)
    .maybeSingle();

  if (sessionError || !session) {
    return NextResponse.json({ error: "Device code not found." }, { status: 404 });
  }

  if (new Date(session.expires_at).getTime() < Date.now()) {
    return NextResponse.json(
      { error: "Device code expired. Run device_login again in your coding agent." },
      { status: 410 }
    );
  }

  if (session.status !== "pending") {
    return NextResponse.json(
      { error: `Device code is already ${session.status}.` },
      { status: 409 }
    );
  }

  const rawToken = generateCliToken();
  const tokenHash = sha256Hex(rawToken);

  const { error: tokenInsertError } = await admin.from("cli_tokens").insert({
    user_id: user.id,
    token_hash: tokenHash,
  });

  if (tokenInsertError) {
    return NextResponse.json(
      { error: "Failed to mint CLI token." },
      { status: 500 }
    );
  }

  const { error: updateError } = await admin
    .from("cli_auth_sessions")
    .update({
      user_id: user.id,
      issued_token: rawToken,
      status: "approved",
    })
    .eq("code", code)
    .eq("status", "pending");

  if (updateError) {
    return NextResponse.json(
      { error: "Failed to approve device session." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
