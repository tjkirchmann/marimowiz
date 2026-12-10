import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getSiteUrl } from "@/lib/supabase/env";
import { generateDeviceCode, generateDeviceSecret } from "@/lib/crypto";

export async function POST(request: NextRequest) {
  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase service role is not configured on the Web Hub." },
      { status: 503 }
    );
  }

  const secret = generateDeviceSecret();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  // Retry a few times in the rare event of a human-readable code collision
  let code = "";
  let inserted = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    code = generateDeviceCode();
    const { error } = await admin.from("cli_auth_sessions").insert({
      code,
      secret,
      status: "pending",
      expires_at: expiresAt,
    });
    if (!error) {
      inserted = true;
      break;
    }
  }

  if (!inserted) {
    return NextResponse.json(
      { error: "Failed to initialize device login session." },
      { status: 500 }
    );
  }

  const origin = new URL(request.url).origin;
  const siteUrl = getSiteUrl(origin);
  const verifyUrl = `${siteUrl}/device?code=${encodeURIComponent(code)}`;

  return NextResponse.json({
    code,
    secret,
    verify_url: verifyUrl,
  });
}
