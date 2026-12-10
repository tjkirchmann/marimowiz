import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { getCurrentUserProfile } from "@/lib/supabase/server";
import { getSiteUrl, isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "MarimoWiz — Socratic Interactive Marimo Lessons",
    template: "%s · MarimoWiz",
  },
  description:
    "Interactive Marimo notebooks paired with blocking Socratic warm-ups, deterministic ElevenLabs voiceover choreography, and verified primary sources.",
  openGraph: {
    title: "MarimoWiz — Socratic Interactive Marimo Lessons",
    description:
      "Learn deeply with Socratic intuition checks, pure Marimo Python visuals, and scrubbable voiceover lessons.",
    type: "website",
    siteName: "MarimoWiz",
  },
  twitter: {
    card: "summary_large_image",
    title: "MarimoWiz — Socratic Interactive Marimo Lessons",
    description:
      "Interactive Marimo notebooks with Socratic warm-ups, scrubbable voiceover, and primary sources.",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const userCtx = await getCurrentUserProfile();
  const supabaseEnabled = isSupabaseConfigured();

  return (
    <html lang="en" className="dark">
      <body className="font-sans antialiased">
        <AppShell profile={userCtx?.profile ?? null} supabaseEnabled={supabaseEnabled}>
          {children}
        </AppShell>
      </body>
    </html>
  );
}
