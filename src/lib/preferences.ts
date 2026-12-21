"use client";

import { useSyncExternalStore } from "react";
import { PREFERENCES_STORAGE_KEY } from "@/lib/preferences-boot";

/**
 * Préférences d'affichage de l'utilisateur, gardées sur l'appareil.
 * Elles sont appliquées sur <html> (data-accent, data-text, data-motion) avant le premier
 * affichage par PREFERENCES_BOOT_SCRIPT. Le thème est toujours clair (décision du propriétaire) :
 * aucune préférence, aucun réglage système ne peut l'assombrir.
 */
export type ThemePreference = "light";
export type AccentPreference = "navy" | "emerald" | "violet" | "terracotta";
export type TextSizePreference = "normal" | "large";
export type MotionPreference = "full" | "reduced";

export type Preferences = {
  theme: ThemePreference;
  accent: AccentPreference;
  textSize: TextSizePreference;
  motion: MotionPreference;
  /** Ville affichée par défaut sur l'accueil ("" = toutes). */
  city: string;
  /** Devise proposée par défaut pour le budget. */
  currency: "USD" | "CDF";
};

export const DEFAULT_PREFERENCES: Preferences = {
  theme: "light",
  accent: "navy",
  textSize: "normal",
  motion: "full",
  city: "",
  currency: "USD",
};

export const ACCENTS: Record<AccentPreference, { label: string; color: string }> = {
  navy: { label: "Bleu ActuHome", color: "#1E3A5F" },
  emerald: { label: "Émeraude", color: "#047857" },
  violet: { label: "Violet", color: "#5B3FA8" },
  terracotta: { label: "Terracotta", color: "#B4532A" },
};

const STORAGE_KEY = PREFERENCES_STORAGE_KEY;
const listeners = new Set<() => void>();
let cached: Preferences | null = null;

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

export function normalizePreferences(input: unknown): Preferences {
  const raw = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  return {
    // Ancienne préférence « sombre » ou « système » ignorée : thème clair pour tous.
    theme: "light",
    accent: oneOf(raw.accent, ["navy", "emerald", "violet", "terracotta"] as const, DEFAULT_PREFERENCES.accent),
    textSize: oneOf(raw.textSize, ["normal", "large"] as const, DEFAULT_PREFERENCES.textSize),
    motion: oneOf(raw.motion, ["full", "reduced"] as const, DEFAULT_PREFERENCES.motion),
    city: typeof raw.city === "string" ? raw.city.slice(0, 80) : "",
    currency: oneOf(raw.currency, ["USD", "CDF"] as const, DEFAULT_PREFERENCES.currency),
  };
}

export function readPreferences(): Preferences {
  if (typeof window === "undefined") return DEFAULT_PREFERENCES;
  if (cached) return cached;
  try {
    cached = normalizePreferences(JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}"));
  } catch {
    cached = DEFAULT_PREFERENCES;
  }
  return cached;
}

/** Toujours clair : les préférences système du navigateur ou du téléphone sont ignorées. */
export function resolveTheme(theme: ThemePreference = "light"): "light" {
  return theme;
}

/** Applique les préférences sur la page (attributs lus par globals.css). */
export function applyPreferences(prefs: Preferences) {
  const root = document.documentElement;
  root.dataset.theme = "light";
  root.dataset.accent = prefs.accent;
  root.dataset.text = prefs.textSize;
  root.dataset.motion = prefs.motion;
  root.style.colorScheme = "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", ACCENTS[prefs.accent].color);
}

let transitionTimer: number | undefined;

export function savePreferences(patch: Partial<Preferences>) {
  const previous = readPreferences();
  const next = normalizePreferences({ ...previous, ...patch });
  if (
    next.accent !== previous.accent &&
    next.motion === "full" &&
    !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    // Fondu des couleurs pendant le changement de couleur principale.
    const root = document.documentElement;
    root.classList.add("theme-transition");
    window.clearTimeout(transitionTimer);
    transitionTimer = window.setTimeout(() => root.classList.remove("theme-transition"), 450);
  }
  cached = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // navigation privée : les préférences restent actives pour cette visite
  }
  applyPreferences(next);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    cached = null;
    applyPreferences(readPreferences());
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, readPreferences, () => DEFAULT_PREFERENCES);
}
