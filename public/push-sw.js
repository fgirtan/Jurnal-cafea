// Alarmele de întreținere: serverul trimite o notificare (Web Push), service worker-ul o arată,
// iar apăsarea pe ea deschide aplicația la pagina potrivită. Încărcat din sw.js (importScripts).
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Jurnal de cafea';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      tag: data.tag || 'jurnal-cafea',
      renotify: true, // aceeași alarmă, a doua zi: sună din nou
      icon: 'icons/icon-192.png',
      badge: 'icons/icon-192.png',
      vibrate: [200, 100, 200],
      data: { url: data.url || '#/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '#/', self.registration.scope).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((c) => c.url.startsWith(self.registration.scope));
      if (open) {
        open.postMessage({ type: 'open', url });
        await open.focus().catch(() => {});
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
