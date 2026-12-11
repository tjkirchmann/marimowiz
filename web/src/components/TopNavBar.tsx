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
      setAuthHint("Add Supabase keys in web/.env.local to enable GitHub sign-in.");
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
    <header className="sticky top-0 z-40 h-14 w-full">
      <div className="mx-auto flex h-full max-w-[960px] items-center justify-between gap-4 border-x border-b border-[#232830] bg-[#0c0e11]/94 px-5 backdrop-blur-md sm:px-8">
        {/* Left: Calm OpenCode-inspired Brand + Navigation */}
        <div className="flex items-center gap-7">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-[#fafafa] transition-opacity hover:opacity-90"
          >
            <FrogWizardIcon size={28} />
            <span className="font-sans text-[15px] font-semibold tracking-[-0.015em] text-[#fafafa]">
              MarimoWiz
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="flex h-14 items-center gap-5">
            {TABS.map((tab) => {
              const isActive =
                tab.href === "/"
                  ? pathname === "/"
                  : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  className={`relative flex h-full items-center font-sans text-sm transition-colors ${
                    isActive
                      ? "font-medium text-[#fafafa]"
                      : "text-[#7d8590] hover:text-[#d0d7de]"
                  }`}
                >
                  {tab.label}
                  {isActive && (
                    <span className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[#fafafa]" />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Minimal GitHub Avatar or Calm Sign-In */}
        <div className="relative flex items-center" ref={menuRef}>
          {profile ? (
            <>
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="relative flex h-8 w-8 items-center justify-center rounded-full border border-[#2a303a] bg-[#14171c] transition-colors hover:border-[#4b5362] focus:outline-none"
                aria-label={`Account menu for ${profile.username}`}
              >
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={profile.username}
                    className="h-full w-full rounded-full object-cover"
                  />
                ) : (
                  <User className="h-4 w-4 text-[#8f96a3]" />
                )}
                {profile.is_verified && (
                  <span
                    title="Verified"
                    className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0c0e11] bg-[#34d399]"
                  />
                )}
              </button>

              {menuOpen && (
                <div className="absolute right-0 top-10 w-52 rounded-md border border-[#232830] bg-[#14171c] p-1.5 shadow-2xl">
                  <div className="border-b border-[#232830] px-2.5 py-2">
                    <p className="truncate text-xs font-medium text-[#fafafa]">
                      @{profile.username}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#7d8590]">
                      {profile.is_admin
                        ? "Admin"
                        : profile.is_verified
                          ? "Verified Educator"
                          : "Member"}
                    </p>
                  </div>

                  <div className="mt-1 space-y-0.5">
                    <Link
                      href="/profile"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded px-2.5 py-1.5 text-xs text-[#d0d7de] hover:bg-[#1d2229] hover:text-[#fafafa]"
                    >
                      <User className="h-3.5 w-3.5 text-[#7d8590]" />
                      Profile
                    </Link>
                    <Link
                      href="/device"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2 rounded px-2.5 py-1.5 text-xs text-[#d0d7de] hover:bg-[#1d2229] hover:text-[#fafafa]"
                    >
                      <Terminal className="h-3.5 w-3.5 text-[#7d8590]" />
                      Connect Assistant
                    </Link>
                    {profile.is_admin && (
                      <Link
                        href="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2 rounded px-2.5 py-1.5 text-xs text-[#d0d7de] hover:bg-[#1d2229] hover:text-[#fafafa]"
                      >
                        <Shield className="h-3.5 w-3.5 text-[#34d399]" />
                        Admin Console
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="flex w-full items-center gap-2 rounded px-2.5 py-1.5 text-left text-xs text-[#7d8590] hover:bg-[#1d2229] hover:text-[#fafafa]"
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
              className="inline-flex h-8 items-center gap-2 rounded-[4px] border border-[#2a303a] bg-[#14171c] px-3 font-sans text-xs font-medium text-[#fafafa] transition-colors hover:border-[#3e4654] hover:bg-[#1c2028] disabled:opacity-50"
              title={
                supabaseEnabled
                  ? "Sign in with GitHub"
                  : "Configure Supabase env vars to enable GitHub sign-in"
              }
            >
              <Github className="h-3.5 w-3.5 text-[#a1a8b3]" />
              <span className="hidden sm:inline">Sign in</span>
            </button>
          )}

          {authHint && (
            <div className="absolute right-0 top-11 z-50 w-72 rounded-md border border-[#2a303a] bg-[#14171c] p-3 text-xs text-[#d0d7de] shadow-xl">
              {authHint}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
