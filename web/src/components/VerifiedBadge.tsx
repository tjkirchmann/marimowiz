import { BadgeCheck } from "lucide-react";

export function VerifiedBadge({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <span title="Verified Educator" className="inline-flex items-center text-[#34d399]">
      <BadgeCheck className={className} />
    </span>
  );
}
