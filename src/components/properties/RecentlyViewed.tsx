"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { History, X } from "lucide-react";
import { useActuHome } from "@/context/ActuHomeContext";
import { clearRecentlyViewed, useLocalList } from "@/lib/local-lists";
import { firstPropertyImage } from "@/lib/media-placeholders";
import { formatPrice } from "@/lib/whatsapp";
import type { Property } from "@/types/actuhome";

/** Bandeau défilant des biens consultés récemment sur cet appareil. */
export function RecentlyViewed({ title = "Vus récemment", limit = 10 }: { title?: string; limit?: number }) {
  const { data } = useActuHome();
  const ids = useLocalList("recent");
  const properties = useMemo(
    () =>
      ids
        .map((id) => data?.properties.find((p) => p.id === id))
        .filter((p): p is Property => Boolean(p && p.status === "active"))
        .slice(0, limit),
    [ids, data?.properties, limit]
  );

  if (properties.length === 0) return null;

  return (
    <section aria-label={title} className="animate-fade-up rounded-2xl border border-slate-200/80 bg-white p-3.5">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-bold text-[#0F172A]">
          <History className="h-4 w-4 text-[#1E3A5F]" /> {title}
        </h2>
        <button
          type="button"
          onClick={clearRecentlyViewed}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-[#64748B] hover:bg-slate-50 hover:text-[#0F172A]"
        >
          <X className="h-3 w-3" /> Effacer
        </button>
      </div>
      <ul className="no-scrollbar -mx-1 flex snap-x gap-2.5 overflow-x-auto px-1 pb-0.5 stagger">
        {properties.map((p) => (
          <li key={p.id} className="w-36 shrink-0 snap-start">
            <Link prefetch={false} href={`/biens/${p.id}`} className="group block">
              <div className="relative overflow-hidden rounded-xl bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  loading="lazy"
                  decoding="async"
                  src={firstPropertyImage(p.images)}
                  alt=""
                  className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-110"
                />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-2 pb-1.5 pt-5 text-[11px] font-extrabold tabular-nums text-white">
                  {formatPrice(p.price, p.pricePeriod, p.currency)}
                </span>
              </div>
              <p className="mt-1.5 line-clamp-2 text-xs font-semibold leading-4 text-[#0F172A] group-hover:text-[#1E3A5F]">{p.title}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
