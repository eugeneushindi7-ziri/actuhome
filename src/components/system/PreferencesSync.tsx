"use client";

import { useEffect } from "react";
import { applyPreferences, readPreferences, usePreferences } from "@/lib/preferences";

/** Garde la page alignée sur les préférences (changement de thème système, autre onglet). */
export function PreferencesSync() {
  const prefs = usePreferences();
  useEffect(() => {
    // Lit la valeur réelle : au premier rendu, le hook renvoie encore les valeurs par défaut.
    applyPreferences(readPreferences());
  }, [prefs]);
  return null;
}
