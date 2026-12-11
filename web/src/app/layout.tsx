import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { getCurrentUserProfile } from "@/lib/supabase/server";
import { getSiteUrl, isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "MarimoWiz — Learn Anything by Playing With It",
    template: "%s · MarimoWiz",
  },
  description:
    "Turn confusing AI text walls into short, playable interactive lessons built with your AI assistant.",
  openGraph: {
    title: "MarimoWiz — Learn Anything by Playing With It",
    description:
      "Two quick warm-up questions, playable interactive slides, calm guided narration, and real sources.",
    type: "website",
    siteName: "MarimoWiz",
  },
  twitter: {
    card: "summary_large_image",
    title: "MarimoWiz — Learn Anything by Playing With It",
    description:
      "Turn long AI answers into short, playable interactive lessons you actually remember.",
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
