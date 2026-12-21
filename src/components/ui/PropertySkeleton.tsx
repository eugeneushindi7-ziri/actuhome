"use client";

import React from "react";

export function StoryTraySkeleton() {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="mb-3 h-4 w-20 rounded bg-slate-200 animate-pulse" />
      <div className="flex gap-2 overflow-hidden">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div key={idx} className="h-[188px] w-[108px] shrink-0 rounded-xl bg-slate-200 animate-pulse" />
        ))}
      </div>
    </div>
  );
}

export function PropertyCardSkeleton() {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
      <div className="p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-slate-200 animate-pulse" />
        <div className="flex-1 space-y-2">
          <div className="w-36 h-3.5 bg-slate-200 rounded animate-pulse" />
          <div className="w-24 h-3 bg-slate-100 rounded animate-pulse" />
        </div>
      </div>
      <div className="h-64 sm:h-72 bg-slate-200 animate-pulse" />
      <div className="p-4 space-y-3">
        <div className="w-40 h-6 bg-slate-200 rounded animate-pulse" />
        <div className="w-3/4 h-4 bg-slate-200 rounded animate-pulse" />
        <div className="w-1/2 h-3.5 bg-slate-100 rounded animate-pulse" />
        <div className="pt-2 flex items-center justify-between gap-3">
          <div className="flex gap-2">
            <div className="w-10 h-10 rounded-xl bg-slate-100 animate-pulse" />
            <div className="w-10 h-10 rounded-xl bg-slate-100 animate-pulse" />
          </div>
          <div className="flex-1 h-10 rounded-xl bg-slate-200 animate-pulse" />
        </div>
      </div>
    </div>
  );
}
