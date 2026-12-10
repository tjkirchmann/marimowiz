import Link from "next/link";
import { FrogWizardIcon } from "@/components/FrogWizardIcon";

export default function NotFound() {
  return (
    <div className="mx-auto my-12 max-w-md rounded-2xl border border-[#1e2d3b] bg-[#111a23] p-6 text-center">
      <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-xl border border-[#1e2d3b] bg-[#0b1117]">
        <FrogWizardIcon size={54} />
      </div>
      <p className="font-mono text-xs text-[#34d399]">404 · POND RIPPLE NOT FOUND</p>
      <h1 className="mt-1.5 text-lg font-bold text-[#edf4f7]">Lesson or Page Not Found</h1>
      <p className="mt-1.5 text-xs text-[#869eb0]">
        That lesson may have been unpublished, or the link has a typo.
      </p>
      <div className="mt-5 flex justify-center gap-2">
        <Link
          href="/"
          className="rounded-md border border-[#34d399]/50 bg-[#34d399]/15 px-3.5 py-2 font-mono text-xs text-[#34d399] hover:bg-[#34d399]/25"
        >
          Go Home
        </Link>
        <Link
          href="/for-you"
          className="rounded-md border border-[#1e2d3b] bg-[#0b1117] px-3.5 py-2 font-mono text-xs text-[#edf4f7] hover:border-[#34d399]/50"
        >
          Browse For You
        </Link>
      </div>
    </div>
  );
}
