"use client";

import React from "react";

interface VerifiedBadgeProps {
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
}

export function VerifiedBadge({ size = "sm", showLabel = false }: VerifiedBadgeProps) {
  const px = size === "lg" ? 20 : size === "md" ? 17 : 15;

  return (
    <span
      className="inline-flex items-center gap-1 shrink-0"
      title="Compte vérifié par ActuHome (Badge Bleu)"
    >
      <svg
        width={px}
        height={px}
        viewBox="0 0 24 24"
        fill="none"
        aria-label="Badge Bleu vérifié"
        className="shrink-0"
      >
        <path
          d="M12 2L14.8 4.1L18.3 3.9L19.5 7.2L22.3 9.3L21.5 12.7L22.3 16.1L19.5 18.2L18.3 21.5L14.8 21.3L12 23.4L9.2 21.3L5.7 21.5L4.5 18.2L1.7 16.1L2.5 12.7L1.7 9.3L4.5 7.2L5.7 3.9L9.2 4.1L12 2Z"
          fill="#1877F2"
        />
        <path
          d="M8.5 12.5L10.8 14.8L15.8 9.8"
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showLabel && (
        <span className="text-xs font-semibold text-[#1877F2]">Vérifié</span>
      )}
    </span>
  );
}
