// Network-first Service Worker for JobPulse PWA + Web Push Notifications
const CACHE_NAME = 'jobpulse-v5';
const DEFAULT_NOTIFICATION_PATH = '/?filter=pendiente';

function resolveNotificationTargetUrl(rawUrl, origin) {
  const fallback = `${origin}${DEFAULT_NOTIFICATION_PATH}`;
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  try {
    const resolved = new URL(rawUrl, origin);
    if (resolved.origin !== origin) return fallback;
    return resolved.href;
  } catch {
    return fallback;
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.addAll([
          '/manifest.json',
          '/icon-192.png?v=5',
          '/icon-512.png?v=5',
          '/icon-1024.png?v=5',
          '/icon-512-maskable.png?v=5',
          '/icon-1024-maskable.png?v=5',
          '/apple-touch-icon.png',
        ])
      )
      .catch(() => {})
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.pathname.startsWith('/api/')) return;
  event.respondWith(
    fetch(event.request).catch(async () => {
      const cached = await caches.match(event.request);
      return cached || Response.error();
    })
  );
});

self.addEventListener('push', (event) => {
  const origin = self.location.origin;
  let payload = {
    title: 'JobPulse · Tienes novedades',
    body: 'Revisa tus vacantes pendientes y mantén tus postulaciones al día.',
    url: resolveNotificationTargetUrl(DEFAULT_NOTIFICATION_PATH, origin),
    tag: 'jobpulse-general',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          ...payload,
          ...parsed,
          icon: parsed.icon || '/icon-192.png',
          badge: parsed.badge || '/icon-192.png',
          url: resolveNotificationTargetUrl(parsed.url, origin),
        };
      }
    } catch {
      try {
        const text = event.data.text();
        if (text) payload.body = text;
      } catch {}
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      tag: payload.tag,
      renotify: true,
      vibrate: [120, 60, 120],
      data: { url: payload.url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const origin = self.location.origin;
  const rawUrl =
    event.notification && event.notification.data && event.notification.data.url;
  const targetUrl = resolveNotificationTargetUrl(rawUrl, origin);

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      const sameOriginClients = clientList.filter((client) => {
        try {
          return new URL(client.url).origin === origin;
        } catch {
          return false;
        }
      });

      const preferredClient =
        sameOriginClients.find((c) => c.focused || c.visibilityState === 'visible') ||
        sameOriginClients[0];

      if (preferredClient && 'focus' in preferredClient) {
        try {
          await preferredClient.focus();
          if (preferredClient.url !== targetUrl && 'navigate' in preferredClient) {
            await preferredClient.navigate(targetUrl).catch(() => {});
          }
          return;
        } catch {
          // Frozen/background PWA window failed to focus — fall through to openWindow
        }
      }

      if (self.clients.openWindow) {
        try {
          await self.clients.openWindow(targetUrl);
        } catch {
          await self.clients.openWindow(`${origin}/`);
        }
      }
    })()
  );
});
