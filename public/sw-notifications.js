/* Service worker notification handlers for Beikostzeit daily 11:00 AM meal reminders */

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/?tab=today';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('navigate' in client && client.url.indexOf('tab=today') === -1) {
            return client.navigate(targetUrl).catch(() => client);
          }
          return client;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});

self.addEventListener('message', (event) => {
  const payload = event.data;
  if (!payload || payload.type !== 'SHOW_DAILY_MEAL_NOTIFICATION') return;

  const title = payload.title || 'Beikostzeit · Today’s Meal';
  const body = payload.body || 'Open Beikostzeit to check today’s food plan.';
  const tag = payload.tag || 'beikostzeit-daily-meal';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag,
      renotify: true,
      data: { url: '/?tab=today' },
    })
  );
});
