import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const TELEGRAM_BOT_TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const ADMIN_TELEGRAM_CHAT_ID = (Deno.env.get('ADMIN_TELEGRAM_CHAT_ID') ?? '').trim();

export interface TelegramSubscriberRow {
  chat_id: string | number;
  telegram_chat_id?: string | null;
  is_vip?: boolean | null;
  vip_until?: string | null;
  is_admin?: boolean | null;
}

/**
 * CRITICAL RULE:
 * - Admin always receives RAZGON signals unlimited.
 * - Regular users receive RAZGON signals ONLY when is_vip = true AND vip_until > now().
 * - Non-VIP and expired VIP users are skipped completely.
 */
export function canReceiveRazgonSignal(
  sub: TelegramSubscriberRow,
  nowMs = Date.now()
): boolean {
  const chatIdStr = String(sub.telegram_chat_id ?? sub.chat_id ?? '').trim();
  if (!chatIdStr) return false;

  if (ADMIN_TELEGRAM_CHAT_ID && chatIdStr === ADMIN_TELEGRAM_CHAT_ID) {
    return true;
  }
  if (sub.is_admin === true) {
    return true;
  }
  if (sub.is_vip !== true) {
    return false;
  }
  if (!sub.vip_until) {
    return false;
  }
  const expiresAt = new Date(sub.vip_until).getTime();
  return !Number.isNaN(expiresAt) && expiresAt > nowMs;
}

async function sendTelegramSignal(chatId: string, text: string): Promise<boolean> {
  if (!TELEGRAM_BOT_TOKEN) return false;
  const res = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
    }),
  });
  return res.ok;
}

/**
 * Keeps your existing RAZGON signal text format (Trigger, SL, TP, Ishonch %) untouched.
 * Call this helper inside your existing razgon-alert function right before broadcasting,
 * or invoke this endpoint with `{ message: formattedSignalText }`.
 */
const SENDER_VERSION = 'VIP-ONLY v2';

export async function broadcastRazgonSignalToVipOnly(formattedSignalText: string) {
  const lastSendTime = new Date().toISOString();
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data: subscribers, error } = await supabase
    .from('telegram_subscribers')
    .select('chat_id, telegram_chat_id, is_vip, vip_until, is_admin');

  if (error) {
    throw new Error(error.message);
  }

  const nowMs = Date.now();
  const rows = (subscribers ?? []) as TelegramSubscriberRow[];
  const sentChatIds = new Set<string>();

  let vipActive = 0;
  let blocked = 0;
  let sent = 0;

  for (const sub of rows) {
    const chatIdStr = String(sub.telegram_chat_id ?? sub.chat_id ?? '').trim();
    if (!chatIdStr) continue;

    if (!canReceiveRazgonSignal(sub, nowMs)) {
      blocked++;
      console.log(`BLOCKED non-VIP ${chatIdStr}`);
      continue;
    }

    vipActive++;
    if (sentChatIds.has(chatIdStr)) continue;
    sentChatIds.add(chatIdStr);

    const ok = await sendTelegramSignal(chatIdStr, formattedSignalText);
    if (ok) sent++;
  }

  // Always ensure ADMIN_TELEGRAM_CHAT_ID receives the signal unlimited, even if not in table
  if (ADMIN_TELEGRAM_CHAT_ID && !sentChatIds.has(ADMIN_TELEGRAM_CHAT_ID)) {
    const ok = await sendTelegramSignal(ADMIN_TELEGRAM_CHAT_ID, formattedSignalText);
    if (ok) sent++;
  }

  return {
    senderVersion: SENDER_VERSION,
    lastSendTime,
    total: rows.length,
    vipActive,
    blocked,
    sent,
  };
}

Deno.serve(async (req) => {
  try {
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const signalText = String(body?.message ?? body?.text ?? '').trim();

    if (!signalText) {
      return new Response(
        JSON.stringify({ ok: false, senderVersion: SENDER_VERSION, error: 'Missing formatted signal message text' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const result = await broadcastRazgonSignalToVipOnly(signalText);
    return new Response(JSON.stringify({ ok: true, ...result }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    console.error('razgon-alert error:', err);
    return new Response(JSON.stringify({ ok: false, senderVersion: SENDER_VERSION, error: String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
