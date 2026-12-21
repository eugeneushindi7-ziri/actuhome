"use client";

import React from "react";

export function WhatsAppIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12.031 2C6.506 2 2.01 6.495 2.01 12.021c0 1.765.462 3.487 1.339 5.004L2 22l5.106-1.339a9.97 9.97 0 0 0 4.924 1.298h.004c5.524 0 10.02-4.496 10.02-10.021C22.054 6.495 17.556 2 12.031 2Zm5.838 14.186c-.246.693-1.425 1.326-1.973 1.404-.502.075-1.137.107-1.835-.115-.423-.135-.966-.315-1.662-.615-2.923-1.263-4.832-4.205-4.978-4.399-.145-.194-1.189-1.582-1.189-3.018 0-1.436.752-2.141 1.019-2.433.267-.292.583-.365.777-.365.194 0 .389.002.559.01.179.009.42-.068.657.501.246.591.835 2.038.908 2.184.073.146.122.316.024.51-.097.194-.146.316-.291.486-.146.17-.307.38-.438.51-.146.146-.298.304-.128.596.17.292.756 1.246 1.622 2.018 1.114.993 2.053 1.301 2.345 1.447.292.146.462.122.632-.073.17-.194.729-.851.923-1.143.194-.292.389-.243.656-.146.267.097 1.699.801 1.991.947.292.146.486.219.559.34.073.122.073.705-.173 1.398Z" />
    </svg>
  );
}

interface WhatsAppButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label?: string;
  compact?: boolean;
}

export function WhatsAppButton({
  label = "Discuter sur WhatsApp",
  compact = false,
  className = "",
  ...props
}: WhatsAppButtonProps) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] hover:bg-[#1EBE57] active:scale-[0.99] text-white font-semibold shadow-sm transition-all cursor-pointer ${
        compact ? "px-3.5 py-2 text-xs sm:text-sm" : "px-4 py-2.5 text-sm"
      } ${className}`}
      {...props}
    >
      <WhatsAppIcon className={compact ? "w-4 h-4 shrink-0" : "w-4 h-4 shrink-0"} />
      <span>{label}</span>
    </button>
  );
}
