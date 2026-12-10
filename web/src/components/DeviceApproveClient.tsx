"use client";

import { useState } from "react";
import { CheckCircle2, Github, ShieldCheck, Terminal } from "lucide-react";
import { FrogWizardIcon } from "@/components/FrogWizardIcon";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { ProfileSummary } from "@/types/marimowiz";

interface DeviceApproveClientProps {
  initialCode: string;
  profile: ProfileSummary | null;
  supabaseEnabled: boolean;
}

export function DeviceApproveClient({
  initialCode,
  profile,
  supabaseEnabled,
}: DeviceApproveClientProps) {
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [status, setStatus] = useState<"idle" | "approving" | "approved" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSignIn = async () => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) {
      setErrorMsg("Configure Supabase env vars in web/.env.local to enable GitHub OAuth.");
      return;
    }
    const nextPath = code ? `/device?code=${encodeURIComponent(code)}` : "/device";
    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`;
    await supabase.auth.signInWithOAuth({
      provider: "github",
      options: { redirectTo },
    });
  };

  const handleApprove = async () => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      setErrorMsg("Enter the device code displayed by your coding agent (e.g. MARA-7K2P).");
      return;
    }
    setStatus("approving");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/device/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setStatus("error");
        setErrorMsg(data.error || "Failed to approve device code.");
        return;
      }
      setStatus("approved");
    } catch {
      setStatus("error");
      setErrorMsg("Network error while approving coding agent.");
    }
  };

  return (
    <div className="mx-auto my-8 w-full max-w-md rounded-2xl border border-[#1e2d3b] bg-[#111a23] p-6">
      <div className="flex flex-col items-center text-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-xl border border-[#1e2d3b] bg-[#0b1117]">
          <FrogWizardIcon size={46} />
        </div>
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-[#34d399]">
          <Terminal className="h-3.5 w-3.5" />
          MCP Device Authorization
        </span>
        <h1 className="mt-1.5 text-lg font-bold text-[#edf4f7]">Connect Your Coding Agent</h1>
        <p className="mt-1 text-xs text-[#869eb0]">
          Verify the code shown in Codex, Claude Desktop, or Antigravity to mint a local <code className="font-mono text-[#34d399]">mw_</code> token in <code className="font-mono">~/.marimowiz/auth.json</code>.
        </p>
      </div>

      {status === "approved" ? (
        <div className="mt-6 rounded-xl border border-[#34d399]/50 bg-[#34d399]/12 p-5 text-center">
          <CheckCircle2 className="mx-auto h-9 w-9 text-[#34d399]" />
          <p className="mt-2.5 text-sm font-semibold text-[#edf4f7]">
            Approved — you can close this tab and return to Codex.
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#a7f3d0]">
            Device code {code} authorized for @{profile?.username}.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="device-code"
              className="block font-mono text-[11px] uppercase tracking-wider text-[#869eb0]"
            >
              Device Code
            </label>
            <input
              id="device-code"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="MARA-7K2P"
              className="mt-1.5 w-full rounded-lg border border-[#1e2d3b] bg-[#0b1117] px-3 py-3 text-center font-mono text-xl font-bold tracking-[0.2em] text-[#34d399] placeholder:text-[#869eb0]/40 focus:border-[#34d399] focus:outline-none"
            />
          </div>

          {profile ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-lg border border-[#1e2d3b] bg-[#0b1117] px-3 py-2.5">
                <div className="flex items-center gap-2.5">
                  {profile.avatar_url && (
                    <img
                      src={profile.avatar_url}
                      alt={profile.username}
                      className="h-7 w-7 rounded-full border border-[#1e2d3b] object-cover"
                    />
                  )}
                  <div className="text-left">
                    <p className="font-mono text-xs font-semibold text-[#edf4f7]">
                      @{profile.username}
                    </p>
                    <p className="text-[10px] text-[#869eb0]">Signed in via GitHub</p>
                  </div>
                </div>
                <ShieldCheck className="h-4 w-4 text-[#34d399]" />
              </div>

              <button
                type="button"
                onClick={handleApprove}
                disabled={status === "approving" || !code.trim()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#34d399]/60 bg-[#34d399]/20 px-4 py-2.5 font-mono text-xs font-semibold text-[#34d399] transition-colors hover:bg-[#34d399]/30 disabled:opacity-50"
              >
                {status === "approving" ? "Approving..." : "Approve Coding Agent"}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#34d399]/50 bg-[#34d399]/18 px-4 py-2.5 font-mono text-xs font-semibold text-[#34d399] transition-colors hover:bg-[#34d399]/28"
            >
              <Github className="h-4 w-4" />
              Sign in with GitHub to approve
            </button>
          )}

          {!supabaseEnabled && (
            <p className="text-center font-mono text-[11px] text-[#fbbf24]">
              Add Supabase keys in web/.env.local to activate device login.
            </p>
          )}
          {errorMsg && (
            <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-center text-xs text-rose-300">
              {errorMsg}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
