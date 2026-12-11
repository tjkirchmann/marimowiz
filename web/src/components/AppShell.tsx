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
        <main className="mx-auto flex w-full max-w-[960px] flex-1 flex-col border-x border-[#232830] bg-[#0c0e11]/90 px-5 py-7 backdrop-blur-md sm:px-8 sm:py-8">
          {children}
        </main>
        <footer className="mx-auto w-full max-w-[960px] border-x border-t border-[#232830] bg-[#0c0e11]/90 px-5 py-4 text-xs text-[#7d8590] backdrop-blur-md sm:px-8">
          <div className="flex flex-col items-start justify-between gap-2 sm:flex-row sm:items-center">
            <span className="font-sans text-xs text-[#a1a8b3]">MarimoWiz</span>
            <span className="font-sans text-xs text-[#7d8590]">
              Learn by playing. Share what finally made it click.
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
