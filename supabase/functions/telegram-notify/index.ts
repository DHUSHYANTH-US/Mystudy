// Supabase Edge Function: forwards SSLC Buddy alerts to your Telegram chat.
// Deploy:  supabase functions deploy telegram-notify --no-verify-jwt
// Secrets: supabase secrets set TELEGRAM_BOT_TOKEN=... TELEGRAM_CHAT_ID=...
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors });

  const token = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const chatId = Deno.env.get('TELEGRAM_CHAT_ID');
  if (!token || !chatId) return new Response('Telegram secrets missing', { status: 500, headers: cors });

  const body = await req.json().catch(() => ({}));
  const text = String(body.text ?? 'SSLC Buddy update').slice(0, 3500);

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  return new Response(await res.text(), { status: res.status, headers: { ...cors, 'Content-Type': 'application/json' } });
});
