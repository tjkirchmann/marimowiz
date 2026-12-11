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
  copiedLabel = "Copied",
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

  // Calm OpenCode-style monochrome buttons (zero yellow)
  const styles =
    variant === "ghost"
      ? "border-[#2a303a] bg-[#14171c] text-[#d0d7de] hover:border-[#3e4654] hover:bg-[#1c2028] hover:text-[#fafafa]"
      : "border-[#fafafa] bg-[#fafafa] text-[#0c0e11] hover:border-[#e2e2e6] hover:bg-[#e2e2e6]";

  const sizing = size === "md" ? "h-9 px-3.5 text-xs" : "h-8 px-3 text-xs";

  return (
    <button
      type="button"
      onClick={handleCopy}
      className={`inline-flex items-center justify-center gap-1.5 rounded-[4px] border font-sans font-medium transition-colors ${styles} ${sizing} ${className}`}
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
