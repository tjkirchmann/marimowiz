"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

interface CopyButtonProps {
  text: string;
  label?: string;
  copiedLabel?: string;
  variant?: "primary" | "gold" | "ghost";
  size?: "sm" | "md";
  className?: string;
}

export function CopyButton({
  text,
  label = "Copy Agent Prompt",
  copiedLabel = "Copied!",
  variant = "primary",
  size = "sm",
  className = "",
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const styles =
    variant === "gold"
      ? "border-[#fbbf24]/50 bg-[#fbbf24]/15 text-[#fde68a] hover:bg-[#fbbf24]/25 hover:border-[#fbbf24]"
      : variant === "ghost"
        ? "border-[#1e2d3b] bg-[#0b1117] text-[#edf4f7] hover:border-[#34d399]/60 hover:bg-[#14202b]"
        : "border-[#34d399]/45 bg-[#34d399]/12 text-[#34d399] hover:bg-[#34d399]/22 hover:border-[#34d399]";

  const sizing = size === "md" ? "px-3.5 py-2 text-xs" : "px-2.5 py-1.5 text-xs";

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex items-center justify-center gap-1.5 rounded-md border font-mono font-medium transition-colors ${styles} ${sizing} ${className}`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span>{copiedLabel}</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 shrink-0" />
          <span>{label}</span>
        </>
      )}
    </button>
  );
}
