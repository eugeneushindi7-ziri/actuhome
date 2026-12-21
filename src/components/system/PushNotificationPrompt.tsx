"use client";

import { useEffect, useState } from "react";
import { Bell, X } from "lucide-react";

const DISMISS_KEY = "actuhome_push_dismissed_at";
const DISMISS_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

async function syncSubscription(registration: ServiceWorkerRegistration, publicKey: string) {
  const existing = await registration.pushManager.getSubscription();
  const sub =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    }));

  const json = sub.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return;

  await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
    }),
  });
}

export function PushNotificationPrompt() {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [publicKey, setPublicKey] = useState<string | null>(null);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window) ||
      !("Notification" in window)
    ) {
      return;
    }

    let cancelled = false;

    const init = async () => {
      try {
        const res = await fetch("/api/push/subscribe", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { publicKey?: string | null };
        if (!data.publicKey || cancelled) return;
        setPublicKey(data.publicKey);

        const reg = await navigator.serviceWorker.register("/sw.js");
        if (Notification.permission === "granted") {
          await syncSubscription(reg, data.publicKey);
          return;
        }
        if (Notification.permission === "denied") return;

        const dismissedAt = Number(window.localStorage.getItem(DISMISS_KEY) ?? "0");
        if (Number.isFinite(dismissedAt) && Date.now() - dismissedAt < DISMISS_DAYS_MS) {
          return;
        }
        if (!cancelled) setVisible(true);
      } catch {
        // Silencieux si le navigateur bloque le service worker ou les notifications.
      }
    };

    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!visible || !publicKey) return null;

  const handleEnable = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        const reg = await navigator.serviceWorker.ready;
        await syncSubscription(reg, publicKey);
      }
      setVisible(false);
    } catch {
      setVisible(false);
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors.
    }
    setVisible(false);
  };

  return (
    <div className="fixed bottom-20 left-4 right-4 z-50 mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xl sm:bottom-5 sm:left-auto sm:right-5">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#0B1F3A] text-white">
          <Bell className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-[#0F172A]">Alertes nouveaux biens</p>
          <p className="mt-0.5 text-xs text-[#475569]">
            Recevez une notification en temps réel dès qu’un bien est publié sur ActuHome.
          </p>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleEnable}
              className="rounded-lg bg-[#F5821F] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#D9620B] disabled:opacity-60 cursor-pointer"
            >
              {busy ? "Activation…" : "Activer"}
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#64748B] hover:bg-slate-100 cursor-pointer"
            >
              Plus tard
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Fermer"
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
