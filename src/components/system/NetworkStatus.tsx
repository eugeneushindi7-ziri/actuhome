"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

/**
 * Enregistre le service worker (cache hors connexion) et affiche un bandeau discret
 * quand le réseau est coupé : l'application continue avec les dernières données.
 */
export function NetworkStatus() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      const register = () => {
        navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
          // Navigateur ancien ou mode privé : l'application fonctionne sans cache.
        });
      };
      if (document.readyState === "complete") register();
      else window.addEventListener("load", register, { once: true });
    }
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  if (!offline) return null;
  return (
    <div
      role="status"
      className="fixed top-[calc(env(safe-area-inset-top)+0.5rem)] left-1/2 z-[60] -translate-x-1/2 animate-fade-up"
    >
      <div className="flex items-center gap-2 rounded-full bg-[#0F172A]/90 px-4 py-2 text-xs font-semibold text-white shadow-lg backdrop-blur">
        <WifiOff className="h-3.5 w-3.5" />
        Hors connexion · dernières données affichées
      </div>
    </div>
  );
}
