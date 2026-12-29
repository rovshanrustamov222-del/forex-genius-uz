import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const TELEGRAM_BOT_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ADMIN_TELEGRAM_CHAT_ID = (Deno.env.get('ADMIN_TELEGRAM_CHAT_ID') ?? '').trim();

const NON_VIP_START_MESSAGE =
  "🔒 Signal faqat VIP foydalanuvchilar uchun.\nVIP olish uchun ilovaga kiring: FOREX GENIUS UZ\nVIP narxi: 149,000 so'm";

interface SubscriberRow {
  chat_id: string | number;
  telegram_chat_id?: string | null;
  username?: string | null;
  first_name?: string | null;
  is_vip?: boolean | null;
  vip_until?: string | null;
  is_admin?: boolean | null;
}

function isVipActive(sub: SubscriberRow | null, chatIdStr: string, nowMs = Date.now()): boolean {
  if (ADMIN_TELEGRAM_CHAT_ID && chatIdStr === ADMIN_TELEGRAM_CHAT_ID) return true;
  if (!sub) return false;
  if (sub.is_admin === true) return true;
  if (sub.is_vip !== true) return false;
  if (!sub.vip_until) return false;
  const expiresAt = new Date(sub.vip_until).getTime();
  return !Number.isNaN(expiresAt) && expiresAt > nowMs;
}

async function sendTelegramMessage(chatId: string | number, text: string): Promise<void> {
  if (!TELEGRAM_BOT_TOKEN) return;
  await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
    }),
  });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const update = await req.json();
    const message = update?.message;
    const chat = message?.chat;
    const text = String(message?.text ?? '').trim();

    if (!chat?.id) {
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const chatIdStr = String(chat.id);
    const username = chat.username ?? message?.from?.username ?? null;
    const firstName = chat.first_name ?? message?.from?.first_name ?? null;

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Fetch existing subscriber so /start NEVER overwrites is_vip, vip_until, or is_admin
    const { data: existing } = await supabase
      .from('telegram_subscribers')
      .select('chat_id, telegram_chat_id, is_vip, vip_until, is_admin')
      .eq('chat_id', chatIdStr)
      .maybeSingle();

    if (existing) {
      await supabase
        .from('telegram_subscribers')
        .update({
          telegram_chat_id: chatIdStr,
          username,
          first_name: firstName,
        })
        .eq('chat_id', chatIdStr);
    } else {
      await supabase.from('telegram_subscribers').insert({
        chat_id: chatIdStr,
        telegram_chat_id: chatIdStr,
        username,
        first_name: firstName,
        is_vip: false,
        vip_until: null,
        is_admin: ADMIN_TELEGRAM_CHAT_ID ? chatIdStr === ADMIN_TELEGRAM_CHAT_ID : false,
      });
    }

    // Handle /start: save chat_id, do NOT send any signal automatically
    if (text.startsWith('/start')) {
      const hasActiveAccess = isVipActive(existing as SubscriberRow | null, chatIdStr);

      if (!hasActiveAccess) {
        console.log(`BLOCKED non-VIP ${chatIdStr}`);
        await sendTelegramMessage(chatIdStr, NON_VIP_START_MESSAGE);
      } else {
        await sendTelegramMessage(
          chatIdStr,
          '✅ VIP holatingiz faol. Yangi RAZGON signallari kelganda avtomatik yuboriladi.'
        );
      }
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('telegram-bot webhook error:', err);
    return new Response(JSON.stringify({ ok: false }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
