"use client";

import { useState } from "react";

interface FrogWizardIconProps {
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * High-res crisp pixel-art Frog Wizard mascot.
 * Automatically renders `/assets/frog-wizard.png` if the user drops a custom
 * sprite into `web/public/assets/frog-wizard.png`, falling back seamlessly to
 * our built-in 32x32 crispEdges pixel SVG mascot.
 */
export function FrogWizardIcon({
  size = 40,
  className = "",
  alt = "MarimoWiz Pixel Frog Wizard",
}: FrogWizardIconProps) {
  const [useFallbackSvg, setUseFallbackSvg] = useState(false);

  if (!useFallbackSvg) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#050a0f] ring-1 ring-[#34d399]/35 shadow-[0_0_16px_rgba(52,211,153,0.16)] ${className}`}
        style={{ width: size, height: size }}
      >
        <img
          src="/assets/frog-wizard.png"
          alt={alt}
          width={size}
          height={size}
          onError={() => setUseFallbackSvg(true)}
          className="pixelated h-full w-full scale-[1.24] select-none object-cover"
        />
      </span>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      shapeRendering="crispEdges"
      role="img"
      aria-label={alt}
      className={`select-none shrink-0 ${className}`}
    >
      {/* Subtle nocturnal aura behind Marimo moss orb */}
      <rect x="24" y="5" width="6" height="6" fill="#34d399" fillOpacity="0.18" />
      <rect x="25" y="6" width="4" height="4" fill="#34d399" fillOpacity="0.32" />

      {/* Firefly sparkles */}
      <rect x="3" y="5" width="1" height="1" fill="#fbbf24" />
      <rect x="29" y="3" width="1" height="1" fill="#fde68a" />
      <rect x="22" y="2" width="1" height="1" fill="#a3e635" />

      {/* Pointed Midnight-Indigo Wizard Hat */}
      <rect x="14" y="1" width="3" height="1" fill="#4338ca" />
      <rect x="13" y="2" width="4" height="1" fill="#312e81" />
      <rect x="12" y="3" width="6" height="1" fill="#312e81" />
      <rect x="11" y="4" width="7" height="1" fill="#1e1b4b" />
      <rect x="10" y="5" width="9" height="1" fill="#1e1b4b" />
      <rect x="9" y="6" width="11" height="2" fill="#312e81" />
      <rect x="8" y="8" width="13" height="2" fill="#1e1b4b" />
      {/* Gold star & hat band */}
      <rect x="14" y="5" width="1" height="1" fill="#fbbf24" />
      <rect x="13" y="6" width="3" height="1" fill="#fde68a" />
      <rect x="14" y="7" width="1" height="1" fill="#fbbf24" />
      <rect x="17" y="4" width="1" height="1" fill="#fde68a" />
      <rect x="8" y="9" width="13" height="1" fill="#fbbf24" />
      {/* Wide Hat Brim */}
      <rect x="5" y="10" width="19" height="2" fill="#312e81" />
      <rect x="6" y="11" width="17" height="1" fill="#1e1b4b" />
      <rect x="5" y="10" width="19" height="1" fill="#4f46e5" fillOpacity="0.65" />

      {/* Frog Eye Bumps */}
      <rect x="8" y="12" width="4" height="3" fill="#10b981" />
      <rect x="17" y="12" width="4" height="3" fill="#10b981" />
      {/* Crisp Amber/Gold Eyes + Dark Pupils */}
      <rect x="9" y="13" width="2" height="2" fill="#fef08a" />
      <rect x="10" y="13" width="1" height="2" fill="#0b1117" />
      <rect x="9" y="13" width="1" height="1" fill="#ffffff" />

      <rect x="18" y="13" width="2" height="2" fill="#fef08a" />
      <rect x="19" y="13" width="1" height="2" fill="#0b1117" />
      <rect x="18" y="13" width="1" height="1" fill="#ffffff" />

      {/* Frog Head & Face */}
      <rect x="7" y="15" width="15" height="5" fill="#10b981" />
      <rect x="8" y="15" width="13" height="2" fill="#34d399" />
      <rect x="6" y="16" width="1" height="3" fill="#059669" />
      <rect x="22" y="16" width="1" height="3" fill="#059669" />
      {/* Cute Rosy Cheeks & Calm Smile */}
      <rect x="8" y="18" width="2" height="1" fill="#f472b6" fillOpacity="0.7" />
      <rect x="19" y="18" width="2" height="1" fill="#f472b6" fillOpacity="0.7" />
      <rect x="11" y="18" width="7" height="1" fill="#064e3b" />
      <rect x="10" y="17" width="1" height="1" fill="#064e3b" />
      <rect x="18" y="17" width="1" height="1" fill="#064e3b" />
      {/* Cream Chin */}
      <rect x="10" y="19" width="9" height="1" fill="#d1fae5" />

      {/* Midnight Wizard Cloak & Gold Clasp */}
      <rect x="6" y="20" width="17" height="9" fill="#1e1b4b" />
      <rect x="7" y="20" width="15" height="2" fill="#312e81" />
      <rect x="13" y="20" width="3" height="2" fill="#fbbf24" />
      <rect x="14" y="21" width="1" height="1" fill="#fef08a" />
      {/* Emerald Belly / Tunic Peak */}
      <rect x="12" y="22" width="5" height="6" fill="#0f766e" />
      <rect x="13" y="23" width="3" height="5" fill="#14b8a6" fillOpacity="0.6" />
      {/* Cloak Gold Hem & Stars */}
      <rect x="6" y="28" width="17" height="1" fill="#fbbf24" />
      <rect x="9" y="25" width="1" height="1" fill="#fde68a" />
      <rect x="20" y="24" width="1" height="1" fill="#fde68a" />

      {/* Frog Feet Peeking Out */}
      <rect x="8" y="29" width="4" height="2" fill="#10b981" />
      <rect x="17" y="29" width="4" height="2" fill="#10b981" />
      <rect x="7" y="30" width="1" height="1" fill="#34d399" />
      <rect x="21" y="30" width="1" height="1" fill="#34d399" />

      {/* Right Hand Holding Staff */}
      <rect x="23" y="21" width="3" height="2" fill="#34d399" />

      {/* Gnarled Wizard Staff */}
      <rect x="26" y="11" width="2" height="19" fill="#78350f" />
      <rect x="26" y="12" width="1" height="17" fill="#92400e" />
      <rect x="25" y="10" width="4" height="1" fill="#78350f" />
      <rect x="25" y="9" width="1" height="1" fill="#92400e" />
      <rect x="28" y="9" width="1" height="1" fill="#92400e" />

      {/* Glowing Spherical Marimo Moss-Ball Orb */}
      <rect x="26" y="6" width="2" height="4" fill="#10b981" />
      <rect x="25" y="7" width="4" height="2" fill="#10b981" />
      <rect x="26" y="7" width="2" height="2" fill="#34d399" />
      <rect x="26" y="7" width="1" height="1" fill="#a7f3d0" />
    </svg>
  );
}
