"use client";

import { useMemo } from "react";
import { useActuHome } from "@/context/ActuHomeContext";
import { DEFAULT_SITE_SETTINGS, normalizeSiteSettings, type SiteSettings } from "@/lib/site-settings";

/** Réglages du site (définis par l'administrateur), avec repli sur les valeurs par défaut. */
export function useSiteSettings(): SiteSettings {
  const { data } = useActuHome();
  const raw = data?.settings;
  return useMemo(() => (raw ? normalizeSiteSettings(raw) : DEFAULT_SITE_SETTINGS), [raw]);
}
