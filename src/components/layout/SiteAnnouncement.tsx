"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Info, Megaphone, TriangleAlert, Wrench, X } from "lucide-react";
import type { SiteSettings } from "@/lib/site-settings";

const DISMISS_KEY = "actuhome:announcement-dismissed";

function hashText(text: string): string {
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return String(hash);
}

const TONES = {
  info: { bar: "bg-[#1E3A5F] text-white", icon: Info, link: "bg-white/15 hover:bg-white/25 text-white" },
  promo: {
    bar: "bg-[#F3E9D2] text-[#0F1E3A]",
    icon: Megaphone,
    link: "bg-[#0F1E3A] hover:bg-[#1E3A5F] text-white",
  },
  warning: { bar: "bg-amber-500 text-[#0F172A]", icon: TriangleAlert, link: "bg-[#0F172A]/10 hover:bg-[#0F172A]/20 text-[#0F172A]" },
} as const;

/** Bandeau d'information défini par l'administrateur (masquable par le visiteur). */
export function SiteAnnouncement({ announcement }: { announcement: SiteSettings["announcement"] }) {
  const [dismissed, setDismissed] = useState(true);
  const key = hashText(`${announcement.text}|${announcement.linkUrl}`);

  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(DISMISS_KEY) === key);
    } catch {
      setDismissed(false);
    }
  }, [key]);

  if (!announcement.enabled || !announcement.text || dismissed) return null;
  const tone = TONES[announcement.tone] ?? TONES.info;
  const Icon = tone.icon;
  const external = announcement.linkUrl.startsWith("http");

  return (
    <div className={`${tone.bar} animate-fade-in`} role="region" aria-label="Annonce ActuHome">
      <div className="mx-auto flex max-w-7xl items-center gap-2.5 px-3 py-2 sm:px-6">
        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-xs font-semibold leading-5 sm:text-sm">{announcement.text}</p>
        {announcement.linkUrl && (
          external ? (
            <a
              href={announcement.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-3 text-xs font-bold ${tone.link}`}
            >
              {announcement.linkLabel || "En savoir plus"} <ArrowRight className="h-3.5 w-3.5" />
            </a>
          ) : (
            <Link
              prefetch={false}
              href={announcement.linkUrl}
              className={`inline-flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-3 text-xs font-bold ${tone.link}`}
            >
              {announcement.linkLabel || "En savoir plus"} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )
        )}
        <button
          type="button"
          onClick={() => {
            setDismissed(true);
            try {
              window.localStorage.setItem(DISMISS_KEY, key);
            } catch {
              // stockage indisponible : le bandeau reviendra au prochain chargement
            }
          }}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hover:bg-black/10"
          aria-label="Masquer l'annonce"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

/** Écran affiché aux visiteurs quand l'administrateur active le mode maintenance. */
export function MaintenanceScreen({ message, supportEmail }: { message: string; supportEmail: string }) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-6 py-16 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#1E3A5F] text-white shadow-lg shadow-[#1E3A5F]/25">
        <Wrench className="h-8 w-8" />
      </div>
      <h1 className="mt-6 text-2xl font-extrabold text-[#0F172A]">Maintenance en cours</h1>
      <p className="mt-3 text-sm leading-6 text-[#475569]">{message}</p>
      {supportEmail && (
        <a href={`mailto:${supportEmail}`} className="mt-6 text-sm font-bold text-[#1E3A5F] underline">
          {supportEmail}
        </a>
      )}
    </div>
  );
}
