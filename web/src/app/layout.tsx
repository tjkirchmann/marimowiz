import type { Metadata } from "next";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { getCurrentUserProfile } from "@/lib/supabase/server";
import { getSiteUrl, isSupabaseConfigured } from "@/lib/supabase/env";

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  title: {
    default: "MarimoWiz | Learn by Playing",
    template: "%s | MarimoWiz",
  },
  description:
    "Turn long AI answers into short, playable interactive lessons built with your assistant, and share what clicked.",
  openGraph: {
    title: "MarimoWiz | Learn by Playing",
    description:
      "Short interactive lessons with guided visuals, calm narration, and real sources.",
    type: "website",
    siteName: "MarimoWiz",
  },
  twitter: {
    card: "summary_large_image",
    title: "MarimoWiz | Learn by Playing",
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
