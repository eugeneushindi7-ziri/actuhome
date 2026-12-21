"use client";

import { useSyncExternalStore } from "react";

/**
 * Listes d'identifiants gardées sur l'appareil (sans compte) :
 * biens vus récemment et sélection du comparateur.
 */
type ListName = "recent" | "compare";

const STORAGE_KEYS: Record<ListName, string> = {
  recent: "actuhome:recently-viewed",
  compare: "actuhome:compare",
};
export const LIST_LIMITS: Record<ListName, number> = { recent: 12, compare: 3 };

const EMPTY: string[] = [];
const cache: Partial<Record<ListName, string[]>> = {};
const listeners = new Set<() => void>();

function read(name: ListName): string[] {
  if (typeof window === "undefined") return EMPTY;
  if (cache[name]) return cache[name]!;
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEYS[name]) || "[]");
    cache[name] = Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string").slice(0, LIST_LIMITS[name]) : [];
  } catch {
    cache[name] = [];
  }
  return cache[name]!;
}

function write(name: ListName, ids: string[]) {
  cache[name] = ids;
  try {
    window.localStorage.setItem(STORAGE_KEYS[name], JSON.stringify(ids));
  } catch {
    // stockage plein ou navigation privée : la liste reste en mémoire
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    const name = (Object.keys(STORAGE_KEYS) as ListName[]).find((key) => STORAGE_KEYS[key] === event.key);
    if (!name) return;
    delete cache[name];
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useLocalList(name: ListName): string[] {
  return useSyncExternalStore(subscribe, () => read(name), () => EMPTY);
}

/** Place le bien en tête des « vus récemment ». */
export function rememberViewed(id: string) {
  const current = read("recent").filter((item) => item !== id);
  write("recent", [id, ...current].slice(0, LIST_LIMITS.recent));
}

export function clearRecentlyViewed() {
  write("recent", []);
}

/** Ajoute ou retire un bien du comparateur. Retourne false si la liste est pleine. */
export function toggleCompare(id: string): boolean {
  const current = read("compare");
  if (current.includes(id)) {
    write("compare", current.filter((item) => item !== id));
    return true;
  }
  if (current.length >= LIST_LIMITS.compare) return false;
  write("compare", [...current, id]);
  return true;
}

export function removeFromCompare(id: string) {
  write("compare", read("compare").filter((item) => item !== id));
}

export function clearCompare() {
  write("compare", []);
}
