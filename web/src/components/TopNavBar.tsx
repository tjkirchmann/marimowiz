"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Github, LogOut, Shield, Terminal, User } from "lucide-react";
import { FrogWizardIcon } from "@/components/FrogWizardIcon";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { ProfileSummary } from "@/types/marimowiz";

interface TopNavBarProps {
  profile: ProfileSummary | null;
  supabaseEnabled: boolean;
}

const TABS = [
  { href: "/", label: "Home" },
  { href: "/for-you", label: "For You" },
  { href: "/profile", label: "Profile" },
];

export function TopNavBar({ profile, supabaseEnabled }: TopNavBarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authHint, setAuthHint] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  const handleGitHubSignIn = async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setAuthHint("Add NEXT_PUBLIC_SUPABASE_URL & ANON_KEY in web/.env.local to enable GitHub OAuth.");
      setTimeout(() => setAuthHint(null), 4500);
      return;
    }
    setAuthBusy(true);
    const nextPath = pathname && pathname !== "/" ? pathname : "/";
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
    await supabase.auth.signInWithOAuth({
      provider: "github",
      options: { redirectTo },
    });
    setAuthBusy(false);
  };

  const handleSignOut = async () => {
    setMenuOpen(false);
    await fetch("/auth/signout", { method: "POST" });
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-40 h-14 w-full border-b border-[#1e2d3b] bg-[#0b1117]/90 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-2 px-3 sm:px-5">
        {/* Left: Pixel Frog Wizard + MarimoWiz Wordmark */}
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-[#edf4f7] transition-opacity hover:opacity-95"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-[#1e2d3b] bg-[#111a23] transition-colors group-hover:border-[#34d399]/60">
            <FrogWizardIcon size={28} />
          </div>
          <span className="font-mono text-sm font-semibold tracking-tight sm:text-base">
            Marimo<span className="text-[#34d399]">Wiz</span>
          </span>
        </Link>

        {/* Center: 3 Primary Tabs (Home | For You | Profile) */}
        <nav aria-label="Primary navigation" className="flex items-center gap-1">
          {TABS.map((tab) => {
            const isActive =
              tab.href === "/"
                ? pathname === "/"
                : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`relative rounded-md px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm ${
                  isActive
                    ? "bg-[#111a23] text-[#edf4f7] border border-[#1e2d3b]"
                    : "text-[#869eb0] hover:bg-[#111a23]/60 hover:text-[#edf4f7] border border-transparent"
                }`}
              >
                {tab.label}
                {isActive && (
                  <span className="absolute inset-x-2 -bottom-[11px] h-[2px] rounded-full bg-[#34d399]" />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right: Circular GitHub Avatar or Sign in with GitHub */}
        <div className="relative flex items-center" ref={menuRef}>
          {profile ? (
            <>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#1e2d3b] bg-[#111a23] transition-colors hover:border-[#34d399]/70 focus:outline-none"
                aria-label={`Account menu for ${profile.username}`}
              >
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.username}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  <User className="h-4 w-4 text-[#869eb0]" />
                )}
                {profile.is_verified && (
                  <span
                    title="Verified Educator"
                    className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[#0b1117] bg-[#34d399]"
                  />
                )}
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-11 w-56 rounded-lg border border-[#1e2d3b] bg-[#111a23] p-1.5 shadow-2xl">
                  <div className="border-b border-[#1e2d3b] px-2.5 py-2">
                    <p className="truncate font-mono text-xs font-semibold text-[#edf4f7]">
                      @{profile.username}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#869eb0]">
                      {profile.is_admin
                        ? "Admin · Verified"
                        : profile.is_verified
                          ? "Verified Educator"
                          : "GitHub Member"}
                    </p>
                  </div>

                  <div className="mt-1 space-y-0.5">
                    <Link
                      href="/profile"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-[#edf4f7] hover:bg-[#1a2633]"
                    >
                      <User className="h-3.5 w-3.5 text-[#869eb0]" />
                      Profile
                    </Link>
                    <Link
                      href="/device"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-[#edf4f7] hover:bg-[#1a2633]"
                    >
                      <Terminal className="h-3.5 w-3.5 text-[#34d399]" />
                      Connect Coding Agent
                    </Link>
                    {profile.is_admin && (
                      <Link
                        href="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-[#fbbf24] hover:bg-[#1a2633]"
                      >
                        <Shield className="h-3.5 w-3.5" />
                        Admin Console
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs text-[#869eb0] hover:bg-[#1a2633] hover:text-[#edf4f7]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign out
                    </button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={handleGitHubSignIn}
              disabled={authBusy}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#1e2d3b] bg-[#111a23] px-2.5 py-1.5 text-xs font-medium text-[#edf4f7] transition-colors hover:border-[#34d399]/60 hover:bg-[#16222e] disabled:opacity-50 sm:px-3"
              title={
                supabaseEnabled
                  ? "Sign in with GitHub OAuth"
                  : "Configure Supabase env vars to activate GitHub OAuth"
              }
            >
              <Github className="h-3.5 w-3.5 text-[#34d399]" />
              <span className="hidden sm:inline">Sign in with GitHub</span>
              <span className="sm:hidden">Sign in</span>
            </button>
          )}

          {authHint && (
            <div className="absolute right-0 top-12 z-50 w-72 rounded-lg border border-[#fbbf24]/40 bg-[#111a23] p-3 text-xs text-[#edf4f7] shadow-xl">
              {authHint}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
