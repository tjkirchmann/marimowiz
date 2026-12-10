import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getSupabasePublicConfig } from "./env";
import type { ProfileSummary } from "@/types/marimowiz";

export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const cfg = getSupabasePublicConfig();
  if (!cfg) return null;

  const cookieStore = await cookies();
  return createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Server Components cannot mutate cookies directly; middleware handles refresh.
        }
      },
    },
  });
}

export async function getCurrentUserProfile(): Promise<{
  userId: string;
  profile: ProfileSummary;
} | null> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, avatar_url, is_verified, is_admin, created_at")
    .eq("id", user.id)
    .maybeSingle();

  if (profile) {
    return { userId: user.id, profile: profile as ProfileSummary };
  }

  const fallbackUsername =
    (user.user_metadata?.user_name as string | undefined) ||
    (user.user_metadata?.preferred_username as string | undefined) ||
    `user_${user.id.slice(0, 8)}`;

  return {
    userId: user.id,
    profile: {
      id: user.id,
      username: fallbackUsername,
      avatar_url: (user.user_metadata?.avatar_url as string | undefined) ?? null,
      is_verified: false,
      is_admin: false,
    },
  };
}
