// Client-side push setup: registers the service worker and subscribes this
// browser/device to alarm pushes from the server.

async function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const arr = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
  return arr;
}

/**
 * Register the service worker and subscribe to push (permission must already
 * be granted). Returns the notification permission state.
 */
export async function setupPush() {
  if (!('serviceWorker' in navigator)) return 'unsupported';
  // Keep the worker fresh: registering is cheap and picks up new versions.
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;

  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission !== 'granted') return Notification.permission;
  if (!('PushManager' in window)) return 'unsupported';

  const res = await fetch('/api/push/vapid-public-key');
  if (!res.ok) throw new Error('Could not fetch push key');
  const { publicKey } = await res.json();

  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });

  await fetch('/api/push/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: sub.toJSON() }),
  });
  return 'granted';
}
