/**
 * Optional Telegram trigger. Points at a webhook (e.g. the `telegram-notify` Supabase Edge Function).
 * Failed sends are queued and retried when the phone is back online.
 */
const KEY = 'sslc.telegram';
const QUEUE = 'sslc.notifyQueue';

export const getWebhook = (): string =>
  localStorage.getItem(KEY) ?? (import.meta.env.VITE_TELEGRAM_WEBHOOK_URL as string | undefined) ?? '';

export function setWebhook(url: string) {
  if (url.trim()) localStorage.setItem(KEY, url.trim());
  else localStorage.removeItem(KEY);
}

async function post(url: string, text: string) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, app: 'sslc-buddy', at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error(`webhook ${res.status}`);
}

function queue(text: string) {
  const q: string[] = JSON.parse(localStorage.getItem(QUEUE) ?? '[]');
  q.push(text);
  localStorage.setItem(QUEUE, JSON.stringify(q.slice(-50)));
}

export async function notify(text: string) {
  const url = getWebhook();
  if (!url) return;
  if (!navigator.onLine) return queue(text);
  try {
    await post(url, text);
  } catch {
    queue(text);
  }
}

export async function flushQueue() {
  const url = getWebhook();
  if (!url) return;
  const q: string[] = JSON.parse(localStorage.getItem(QUEUE) ?? '[]');
  if (!q.length) return;
  localStorage.removeItem(QUEUE);
  for (const t of q) await notify(t);
}

export async function testWebhook() {
  const url = getWebhook();
  if (!url) throw new Error('No webhook set');
  await post(url, '✅ SSLC Buddy test message: notifications are working.');
}
