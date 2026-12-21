"use client";

import React, { useEffect, useRef, useState } from "react";

/**
 * Affiche une valeur chiffrée (« 1 234 », « 3,2 % ») en comptant depuis zéro.
 * Le texte non numérique est conservé ; sans animation si l'utilisateur l'a désactivée.
 */
export function AnimatedNumber({ value, duration = 800 }: { value: string; duration?: number }) {
  const match = value.match(/^(\D*)([\d\s  ]+(?:[.,]\d+)?)(.*)$/);
  const target = match ? Number(match[2].replace(/[\s  ]/g, "").replace(",", ".")) : NaN;
  const decimals = match && /[.,](\d+)/.test(match[2]) ? match[2].split(/[.,]/)[1].length : 0;
  const [current, setCurrent] = useState<number | null>(null);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    if (!Number.isFinite(target)) return;
    const reduced =
      document.documentElement.dataset.motion === "reduced" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || target === 0) {
      setCurrent(target);
      return;
    }
    const start = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCurrent(target * eased);
      if (progress < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, [target, duration]);

  if (!match || !Number.isFinite(target)) return <>{value}</>;
  const shown = (current ?? 0).toLocaleString("fr-FR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return (
    <span className="tabular-nums" aria-label={value}>
      {match[1]}
      {shown}
      {match[3]}
    </span>
  );
}
