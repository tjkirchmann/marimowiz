import { HomeHeroClient } from "@/components/HomeHeroClient";
import { getRepoSlug } from "@/lib/supabase/env";

export default function HomePage() {
  return <HomeHeroClient repoSlug={getRepoSlug()} />;
}
