"use client";

import React, { useEffect, useRef, useState } from "react";
import { DynamicMap } from "@/components/map/DynamicMap";

/**
 * Carte chargée seulement quand elle approche de l'écran : la bibliothèque de carte (Leaflet)
 * et les tuiles ne ralentissent plus l'ouverture de la page.
 */
export function LazyMap(props: React.ComponentProps<typeof DynamicMap>) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || visible) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "300px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div ref={ref} className="h-full w-full">
      {visible ? (
        <DynamicMap {...props} />
      ) : (
        <div className="flex h-full min-h-[260px] w-full items-center justify-center rounded-2xl bg-slate-100 text-xs font-semibold text-[#64748B]">
          Carte
        </div>
      )}
    </div>
  );
}
