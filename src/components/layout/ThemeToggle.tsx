"use client";

import React from "react";
import Link from "next/link";
import { Scale } from "lucide-react";
import { useLocalList } from "@/lib/local-lists";

/** Pastille flottante : rappelle les biens à comparer (au-dessus des barres fixes du bas). */
export function CompareTray({ raised }: { raised: boolean }) {
  const ids = useLocalList("compare");
  if (ids.length === 0) return null;
  return (
    <Link
      prefetch={false}
      href="/comparer"
      className={`fixed left-1/2 z-[45] -translate-x-1/2 animate-pop-in inline-flex h-11 items-center gap-2 rounded-full bg-[#0F172A] px-4 text-sm font-bold text-white shadow-[0_18px_40px_-12px_rgba(15,23,42,0.55)] ring-1 ring-white/10 hover:bg-[#1E3A5F] ${
        raised ? "bottom-[calc(5.75rem+env(safe-area-inset-bottom))] md:bottom-6" : "bottom-[calc(6rem+env(safe-area-inset-bottom))] md:bottom-6"
      }`}
    >
      <Scale className="h-4 w-4 text-[#E9C980]" />
      Comparer
      <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-white/15 px-1.5 text-xs tabular-nums">{ids.length}</span>
    </Link>
  );
}
