"use client";

import dynamic from "next/dynamic";

export const DynamicMap = dynamic(
  () => import("./InteractiveMap").then((m) => m.InteractiveMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[260px] rounded-2xl bg-slate-200 animate-pulse flex items-center justify-center text-xs font-semibold text-[#64748B]">
        Chargement de la carte interactive...
      </div>
    ),
  }
);
