import { NocturnalPondCanvas } from "@/components/NocturnalPondCanvas";
import { TopNavBar } from "@/components/TopNavBar";
import type { ProfileSummary } from "@/types/marimowiz";

interface AppShellProps {
  profile: ProfileSummary | null;
  supabaseEnabled: boolean;
  children: React.ReactNode;
}

export function AppShell({ profile, supabaseEnabled, children }: AppShellProps) {
  return (
    <div className="relative min-h-screen w-full overflow-x-clip">
      <NocturnalPondCanvas />
      <div className="relative z-10 flex min-h-screen flex-col">
        <TopNavBar profile={profile} supabaseEnabled={supabaseEnabled} />
        <main className="mx-auto flex w-full max-w-[960px] flex-1 flex-col border-x border-[#1e2d3b] bg-[#0b1117]/88 px-4 py-6 backdrop-blur-md sm:px-8 sm:py-8">
          {children}
        </main>
        <footer className="mx-auto w-full max-w-[960px] border-x border-t border-[#1e2d3b] bg-[#0b1117]/88 px-4 py-4 text-xs text-[#869eb0] backdrop-blur-md sm:px-8">
          <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
            <span className="font-mono text-[11px]">
              MarimoWiz · Pure Marimo Python · Private Socratic Warm-up · Primary Sources
            </span>
            <span className="font-mono text-[11px] text-[#34d399]/80">
              ~/.marimowiz/ · Zero Repo Pollution
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
