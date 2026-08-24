// Alarm Clock service worker.
//
// Responsibilities:
//  - Receive alarm pushes from the server (works with every browser window
//    closed) and show a full-attention notification.
//  - If the app is open in a visible tab, hand the alarm to the page instead
//    so the full-screen ringing UI with sound is used.
//  - Handle notification actions: Snooze (server-side re-fire) and Dismiss.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  if (data.type !== 'alarm') return;
  event.waitUntil(handleAlarm(data));
});

async function handleAlarm(data) {
  // A visible app window handles ringing itself (full UI + audio).
  const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clientList) {
    if (client.visibilityState === 'visible') {
      client.postMessage({ type: 'alarm', ...data });
      return;
    }
  }

  // No visible window: show a persistent, noisy notification.
  const canSnooze = data.maxSnoozeCount == null || (data.snoozeCount || 0) < data.maxSnoozeCount;
  const actions = [];
  if (canSnooze) actions.push({ action: 'snooze', title: `Snooze ${data.snoozeDurationMin}m` });
  actions.push({ action: 'dismiss', title: 'Dismiss' });

  await self.registration.showNotification(data.label ? `⏰ ${data.label}` : '⏰ Alarm', {
    body: `${data.time || ''}${canSnooze ? '' : ' — snooze limit reached'}`,
    tag: `alarm-${data.alarmId}`, // dedupes with any notification the page shows
    requireInteraction: true,
    silent: false,
    vibrate: [500, 250, 500, 250, 800],
    data,
    actions,
  });
}

self.addEventListener('notificationclick', (event) => {
  const data = event.notification.data || {};
  const action = event.action;
  event.notification.close();

  event.waitUntil(
    (async () => {
      try {
        if (action === 'snooze') {
          // Server schedules the re-fire; works with the app fully closed.
          await fetch(`/api/alarms/${data.alarmId}/snooze`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ count: data.snoozeCount || 0 }),
          });
          return;
        }
        // Dismiss (button or plain tap): cancel pending snoozes server-side.
        await fetch(`/api/alarms/${data.alarmId}/dismiss`, { method: 'POST' });
      } catch {
        // Offline or server unreachable - nothing else we can do here.
      }

      // Plain tap (no explicit action): open/focus the app, which shows the
      // ringing screen for this alarm.
      if (action !== 'dismiss') {
        const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        if (clientList.length > 0) {
          clientList[0].postMessage({ type: 'ring', alarmId: data.alarmId });
          return clientList[0].focus();
        }
        return self.clients.openWindow(`/?ring=${data.alarmId}`);
      }
    })()
  );
});
