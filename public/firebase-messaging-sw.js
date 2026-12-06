/* eslint-disable */
// Handles PWA push notifications, click routing, and app-shell caching.

// SDK version, kept in sync with package.json > firebase.
const FIREBASE_VERSION = "11.10.0";

self.addEventListener("push", handlePushEvent);
self.addEventListener("notificationclick", handleNotificationClick);

// Written from .env by scripts/write-firebase-sw-config.js.
try {
  importScripts("/firebase-config.js");
} catch (e) {
  self.FIREBASE_CONFIG = null;
}

if (self.FIREBASE_CONFIG) {
  importScripts(
    `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app-compat.js`
  );
  importScripts(
    `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-messaging-compat.js`
  );
  firebase.initializeApp(self.FIREBASE_CONFIG);
  firebase.messaging();
}

// Notification types (mirror of utils/types/shared-types.ts)
const NotificationType = {
  NEWS: "NEWS",
  EVENTS: "EVENTS",
  POWER_OUTAGES: "POWER_OUTAGES",
  ECOPUNTOS: "ECOPUNTOS",
};

// Appwrite Messaging sends the push; FCM delivers it here when no page is active.
function handlePushEvent(event) {
  let payload;
  try {
    payload = event.data ? event.data.json() : null;
  } catch (e) {
    payload = null;
  }
  if (!payload) {
    return;
  }
  event.stopImmediatePropagation();
  event.waitUntil(handlePushPayload(payload));
}

async function handlePushPayload(payload) {
  const normalized = {
    notification: payload.notification || {},
    data: payload.data || {},
  };
  const allClients = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  const visibleClients = allClients.filter(
    (client) => client.visibilityState === "visible"
  );
  if (visibleClients.length) {
    visibleClients.forEach((client) =>
      client.postMessage({type: "HUELLA_PUSH_MESSAGE", payload: normalized})
    );
    return;
  }

  const title =
    normalized.notification.title || normalized.data.title || "Litorama";
  const body = normalized.notification.body || normalized.data.body || "";
  const clickData = {
    type:
      normalized.data.type || normalized.data["gcm.notification.type"] || "",
    mapId: normalized.data.mapId || normalized.data.itemId || "",
    mapTypes: normalized.data.mapTypes || normalized.data.filterTypes || "",
  };

  return self.registration.showNotification(title, {
    body,
    icon: "/icons/notification-icon-192.png",
    badge: "/icons/notification-badge-96.png",
    data: clickData,
    tag: normalized.data.type || "litorama",
  });
}

// Notification tap
function handleNotificationClick(event) {
  event.stopImmediatePropagation();
  event.notification.close();
  event.waitUntil(
    openNotificationTarget(
      (event.notification && event.notification.data) || {}
    )
  );
}

async function openNotificationTarget(data) {
  const clickData = (data && data.FCM_MSG && data.FCM_MSG.data) || data;
  const path = buildTargetUrl(clickData);
  const targetUrl = new URL(path || "/", self.location.origin).href;

  const allClients = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  // Reuse an existing PWA tab/window when available.
  for (const client of allClients) {
    if (client.url.startsWith(self.location.origin)) {
      if (client.navigate && client.url !== targetUrl) {
        await client.navigate(targetUrl);
      }
      if ("focus" in client) {
        await client.focus();
      }
      return;
    }
  }
  if (self.clients.openWindow) {
    await self.clients.openWindow(targetUrl);
  }
}

function buildTargetUrl(data) {
  const type = data.type;
  if (!type) return "/";
  switch (type) {
    case NotificationType.NEWS:
      return "/home";
    case NotificationType.EVENTS:
    case NotificationType.POWER_OUTAGES:
    case NotificationType.ECOPUNTOS: {
      const params = new URLSearchParams();
      const mapId = data.mapId || data.itemId;
      const mapTypes = data.mapTypes || data.filterTypes;
      if (mapId) params.set("itemId", mapId);
      if (mapTypes) params.set("filterTypes", mapTypes);
      const qs = params.toString();
      return qs ? `/map?${qs}` : "/map";
    }
    default:
      return "/";
  }
}

// fetch handler (installability + basic offline)
const SHELL_CACHE = "huella-eco-shell-v3";
const SHELL_ASSETS = ["/", "/index.html", "/manifest.json", "/icons/icon-192.png", "/icons/notification-icon-192.png", "/icons/notification-badge-96.png"];

// Avoid caching development bundles, whose URLs are reused by Metro.
const IS_DEV_HOST =
  /^(localhost|127\.0\.0\.1|\[?::1\]?)$/.test(self.location.hostname) ||
  /\.local$/.test(self.location.hostname) ||
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(self.location.hostname);

self.addEventListener("install", (event) => {
  if (!IS_DEV_HOST) {
    event.waitUntil(
      caches.open(SHELL_CACHE).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
    );
  }
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        // On dev hosts drop every cache, including SHELL_CACHE leftovers.
        Promise.all(
          keys
            .filter((k) => IS_DEV_HOST || k !== SHELL_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  if (IS_DEV_HOST) return;
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  // Cache same-origin only; Appwrite/Firebase calls go to the network.
  if (url.origin !== self.location.origin) return;

  // HTML navigation: network-first with cached index.html fallback.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          const copy = resp.clone();
          caches.open(SHELL_CACHE).then((c) => c.put("/index.html", copy)).catch(() => {});
          return resp;
        })
        .catch(() => caches.match("/index.html").then((r) => r || caches.match("/")))
    );
    return;
  }

  // Static assets: cache-first.
  event.respondWith(
    caches.match(req).then(
      (cached) =>
        cached ||
        fetch(req).then((resp) => {
          if (resp && resp.status === 200) {
            const copy = resp.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return resp;
        })
    )
  );
});
