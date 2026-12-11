import type { Metadata } from "next";
import { ForYouClient } from "@/components/ForYouClient";
import { getCurrentUserProfile } from "@/lib/supabase/server";
import { fetchForYouLessons, fetchUserInteractions } from "@/lib/lessons-data";

export const metadata: Metadata = {
  title: "For You",
  description: "Explore community interactive lessons on MarimoWiz.",
};

export const dynamic = "force-dynamic";

export default async function ForYouPage() {
  const userCtx = await getCurrentUserProfile();
  const [{ lessons, source }, interactions] = await Promise.all([
    fetchForYouLessons(userCtx?.userId ?? null),
    userCtx ? fetchUserInteractions(userCtx.userId) : Promise.resolve({ likedIds: [], savedIds: [] }),
  ]);

  return (
    <ForYouClient
      initialLessons={lessons}
      initialLikedIds={interactions.likedIds}
      initialSavedIds={interactions.savedIds}
      isSignedIn={Boolean(userCtx)}
      dataSource={source}
    />
  );
}
