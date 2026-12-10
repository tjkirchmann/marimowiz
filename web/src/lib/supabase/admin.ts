import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminConfig } from "./env";

let adminClient: SupabaseClient | null = null;

export function createSupabaseAdminClient(): SupabaseClient | null {
  const cfg = getSupabaseAdminConfig();
  if (!cfg) return null;
  if (!adminClient) {
    adminClient = createClient(cfg.url, cfg.serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return adminClient;
}
