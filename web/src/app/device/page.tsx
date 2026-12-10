import type { Metadata } from "next";
import { DeviceApproveClient } from "@/components/DeviceApproveClient";
import { getCurrentUserProfile } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  title: "Connect Coding Agent",
  description: "Approve your MarimoWiz MCP device login code using GitHub OAuth.",
};

export const dynamic = "force-dynamic";

export default async function DevicePage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const [{ code }, userCtx] = await Promise.all([searchParams, getCurrentUserProfile()]);

  return (
    <DeviceApproveClient
      initialCode={typeof code === "string" ? code : ""}
      profile={userCtx?.profile ?? null}
      supabaseEnabled={isSupabaseConfigured()}
    />
  );
}
