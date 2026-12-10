import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LessonDetailClient } from "@/components/LessonDetailClient";
import { fetchLessonBySlug, fetchUserInteractions } from "@/lib/lessons-data";
import { getCurrentUserProfile } from "@/lib/supabase/server";
import { getSiteUrl } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const lesson = await fetchLessonBySlug(slug);
  if (!lesson) {
    return { title: "Lesson Not Found" };
  }

  const authorHandle = lesson.author?.username ? `@${lesson.author.username}` : "MarimoWiz";
  const siteUrl = getSiteUrl();
  const url = `${siteUrl}/lesson/${encodeURIComponent(lesson.slug)}`;
  const ogTitle = `${lesson.title} (${lesson.mode.toUpperCase()})`;
  const ogDescription = `${lesson.description} · By ${authorHandle} on MarimoWiz.`;

  return {
    title: lesson.title,
    description: ogDescription,
    openGraph: {
      title: ogTitle,
      description: ogDescription,
      url,
      type: "article",
      siteName: "MarimoWiz",
    },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description: ogDescription,
    },
  };
}

export default async function LessonPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const [lesson, userCtx] = await Promise.all([
    fetchLessonBySlug(slug),
    getCurrentUserProfile(),
  ]);

  if (!lesson) {
    notFound();
  }

  const interactions = userCtx
    ? await fetchUserInteractions(userCtx.userId)
    : { likedIds: [], savedIds: [] };

  return (
    <LessonDetailClient
      lesson={lesson}
      initialLiked={interactions.likedIds.includes(lesson.id)}
      initialSaved={interactions.savedIds.includes(lesson.id)}
      isSignedIn={Boolean(userCtx)}
    />
  );
}
