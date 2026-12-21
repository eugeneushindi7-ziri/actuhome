/* ActuHome — service worker : chargement rapide et usage avec une connexion faible. */
const VERSION = "v7";
const STATIC_CACHE = `actuhome-static-${VERSION}`;
const PAGE_CACHE = `actuhome-pages-${VERSION}`;
const MEDIA_CACHE = `actuhome-media-${VERSION}`;
const DATA_CACHE = `actuhome-data-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [OFFLINE_URL, "/placeholder-property.svg", "/actuhome-logo.svg", "/actuhome-icone-192.png", "/favicon-32.png"];
const MAX_MEDIA_ENTRIES = 250;
const NETWORK_TIMEOUT_MS = 4500;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("actuhome-") && !key.endsWith(VERSION))
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  if (keys.length > max) {
    await Promise.all(keys.slice(0, keys.length - max).map((key) => cache.delete(key)));
  }
}

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
}

/** Réseau d'abord (avec délai max), puis copie locale. */
async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const response = await Promise.race([fetch(request), timeout(NETWORK_TIMEOUT_MS)]);
    if (response && response.ok) cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    // Le réseau est lent mais pas coupé : on laisse une seconde chance sans délai.
    try {
      const response = await fetch(request);
      if (response && response.ok) cache.put(request, response.clone());
      return response;
    } catch {
      if (fallbackUrl) {
        const fallback = await caches.match(fallbackUrl);
        if (fallback) return fallback;
      }
      return Response.error();
    }
  }
}

/** Copie locale immédiate, actualisée en arrière-plan. */
async function staleWhileRevalidate(request, cacheName, max) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response && (response.ok || response.type === "opaque")) {
        cache.put(request, response.clone()).then(() => max && trimCache(cacheName, max));
      }
      return response;
    })
    .catch(() => cached);
  return cached || network;
}

/** Fichiers immuables (JS/CSS versionnés, polices) : cache d'abord. */
async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Téléchargements (application Android) : toujours depuis le réseau, jamais mis en cache.
  if (url.origin === self.location.origin && url.pathname.startsWith("/downloads/")) return;

  // Pages HTML : réseau d'abord, copie locale ou page hors connexion sinon.
  if (request.mode === "navigate") {
    event.respondWith(networkFirst(request, PAGE_CACHE, OFFLINE_URL));
    return;
  }

  if (url.origin === self.location.origin) {
    // Jamais de cache pour l'authentification, les paiements et les envois.
    if (
      url.pathname.startsWith("/api/auth") ||
      url.pathname.startsWith("/api/payments") ||
      url.pathname.startsWith("/api/uploads") ||
      url.pathname.startsWith("/api/webhooks") ||
      url.pathname.startsWith("/api/admin")
    ) {
      return;
    }
    if (url.pathname.startsWith("/_next/static/") || /\.(?:woff2?|svg|jpg|png|webp|ico)$/.test(url.pathname)) {
      event.respondWith(cacheFirst(request, STATIC_CACHE));
      return;
    }
    if (url.pathname.startsWith("/api/tiles/")) {
      event.respondWith(staleWhileRevalidate(request, MEDIA_CACHE, MAX_MEDIA_ENTRIES));
      return;
    }
    if (url.pathname.startsWith("/api/media/")) {
      event.respondWith(cacheFirst(request, MEDIA_CACHE));
      return;
    }
    if (url.pathname === "/api/bootstrap") {
      event.respondWith(networkFirst(request, DATA_CACHE));
      return;
    }
    return;
  }

  // Photos stockées (Vercel Blob) et tuiles de carte : affichage instantané depuis le cache.
  const isVideo = /\.(?:mp4|mov|webm|3gp)$/i.test(url.pathname) || request.destination === "video";
  if (isVideo || request.headers.has("range")) return;
  if (
    url.hostname.endsWith(".public.blob.vercel-storage.com") ||
    url.hostname === "tile.openstreetmap.org" ||
    url.hostname.endsWith(".tile.openstreetmap.org") ||
    url.hostname === "ui-avatars.com"
  ) {
    event.respondWith(staleWhileRevalidate(request, MEDIA_CACHE, MAX_MEDIA_ENTRIES));
    return;
  }
  if (url.hostname === "fonts.gstatic.com" || url.hostname === "fonts.googleapis.com") {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
  }
});


/* Notifications push en temps réel (nouveaux biens publiés). */
self.addEventListener("push", (event) => {
  if (!event.data) return;
  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: "ActuHome", body: event.data.text() };
  }
  const title = data.title || "Nouveau bien sur ActuHome";
  const options = {
    body: data.body || "Un nouveau bien immobilier vient d'être publié.",
    icon: data.icon || "/actuhome-icone-192.png?v=2",
    badge: data.badge || "/favicon-32.png?v=2",
    tag: data.tag || "actuhome-new-property",
    data: { url: data.url || "/" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(targetUrl).catch(() => undefined);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
