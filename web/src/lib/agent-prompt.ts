export function buildPullLessonPrompt(slug: string): string {
  return `Use the marimowiz MCP server to pull and open lesson "${slug}" and start the Socratic warm-up with me.`;
}

export function buildCustomTopicPrompt(query: string): string {
  const cleaned = query.trim() || "how Postgres Row-Level Security & MVCC work";
  return `Use the marimowiz MCP server to run a Socratic warm-up and build an interactive Marimo lesson about "${cleaned}" with timed visuals and primary sources.`;
}

export function buildShareToXUrl(params: { title: string; slug: string; origin?: string }): string {
  const base = (params.origin || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(
    /\/+$/,
    ""
  );
  const lessonUrl = `${base}/lesson/${encodeURIComponent(params.slug)}`;
  const text = `Learning "${params.title}" interactively on MarimoWiz — Socratic Marimo visuals + scrubbable voiceover`;
  const qs = new URLSearchParams({ text, url: lessonUrl });
  return `https://twitter.com/intent/tweet?${qs.toString()}`;
}

export function formatDurationMs(ms: number): string {
  const safe = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}
