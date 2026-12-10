import type { PrimarySource, SocraticQuestion } from "@/types/marimowiz";

const VALID_KINDS = new Set<SocraticQuestion["kind"]>([
  "scale",
  "choice",
  "short_text",
  "code_predict",
]);

/**
 * Strictly allowlists sanitized Socratic question fields so no private user
 * answers or local session notes can ever leak into Supabase.
 */
export function sanitizeSocraticQuestions(input: unknown): SocraticQuestion[] {
  if (!Array.isArray(input)) return [];
  const out: SocraticQuestion[] = [];
  for (let i = 0; i < input.length; i++) {
    const raw = input[i];
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const prompt = typeof item.prompt === "string" ? item.prompt.trim() : "";
    if (!prompt) continue;

    const kind: SocraticQuestion["kind"] = VALID_KINDS.has(
      item.kind as SocraticQuestion["kind"]
    )
      ? (item.kind as SocraticQuestion["kind"])
      : "short_text";

    const q: SocraticQuestion = {
      id: typeof item.id === "string" && item.id.trim() ? item.id.trim() : `q${i + 1}`,
      prompt,
      kind,
    };

    if (typeof item.round === "number" && Number.isFinite(item.round)) {
      q.round = Math.max(1, Math.floor(item.round));
    }
    if (Array.isArray(item.options)) {
      const opts = item.options
        .filter((o): o is string => typeof o === "string" && o.trim().length > 0)
        .map((o) => o.trim())
        .slice(0, 8);
      if (opts.length > 0) q.options = opts;
    }
    if (
      Array.isArray(item.scale_labels) &&
      item.scale_labels.length === 2 &&
      typeof item.scale_labels[0] === "string" &&
      typeof item.scale_labels[1] === "string"
    ) {
      q.scale_labels = [item.scale_labels[0].trim(), item.scale_labels[1].trim()];
    }
    if (typeof item.hint === "string" && item.hint.trim()) {
      q.hint = item.hint.trim();
    }

    out.push(q);
  }
  return out;
}

export function sanitizePrimarySources(input: unknown): PrimarySource[] {
  if (!Array.isArray(input)) return [];
  const out: PrimarySource[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const item = raw as Record<string, unknown>;
    const title = typeof item.title === "string" ? item.title.trim() : "";
    const url = typeof item.url === "string" ? item.url.trim() : "";
    if (!title || !url) continue;
    if (!/^https?:\/\//i.test(url)) continue;

    out.push({
      title,
      author_or_org:
        typeof item.author_or_org === "string" && item.author_or_org.trim()
          ? item.author_or_org.trim()
          : "Primary Source",
      url,
      ...(typeof item.note === "string" && item.note.trim() ? { note: item.note.trim() } : {}),
    });
  }
  return out;
}
