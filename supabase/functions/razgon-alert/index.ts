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

const XAU_MOVE_THRESHOLD = 3.0;
const XAU_TRIGGER_OFFSET = 0.3;
const XAU_SL_OFFSET = 1.2;
const XAU_TP_OFFSET = 1.8;
const COOLDOWN_MS = 15 * 60 * 1000;

async function fetchLiveXauAnd5mMove(): Promise<{ price: number; move5m: number } | null> {
  let currentPrice: number | null = null;
  try {
    const goldRes = await fetch('https://api.gold-api.com/price/XAU', {
      signal: AbortSignal.timeout(6000),
    });
    if (goldRes.ok) {
      const goldJson: any = await goldRes.json().catch(() => null);
      const p = parseFloat(String(goldJson?.price));
      if (Number.isFinite(p) && p > 0) currentPrice = Number(p.toFixed(2));
    }
  } catch {
    // fallback below
  }

  try {
    const yahooRes = await fetch(
      'https://query1.finance.yahoo.com/v8/finance/chart/GC%3DF?interval=1m&range=1d',
      { signal: AbortSignal.timeout(7000) }
    );
    if (yahooRes.ok) {
      const yJson: any = await yahooRes.json().catch(() => null);
      const closesRaw: any[] = yJson?.chart?.result?.[0]?.indicators?.quote?.[0]?.close ?? [];
      const closes = closesRaw
        .map((c) => Number(c))
        .filter((c) => Number.isFinite(c) && c > 0);
      if (closes.length >= 6) {
        const lastClose = closes[closes.length - 1];
        const ref5m = closes[closes.length - 6];
        return {
          price: currentPrice ?? Number(lastClose.toFixed(2)),
          move5m: Number((lastClose - ref5m).toFixed(2)),
        };
      }
    }
  } catch {
    // unavailable
  }

  return currentPrice ? { price: currentPrice, move5m: 0 } : null;
}

async function runAutomaticCronRazgonCheck() {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const market = await fetchLiveXauAnd5mMove();
  if (!market) {
    return { ok: false, skipped: true, senderVersion: SENDER_VERSION, error: 'XAUUSD unavailable' };
  }

  const absMove = Math.abs(market.move5m);
  if (absMove < XAU_MOVE_THRESHOLD * 0.6) {
    return {
      ok: true,
      triggered: false,
      senderVersion: SENDER_VERSION,
      lastCheckTime: new Date().toISOString(),
      price: market.price,
      move5m: market.move5m,
    };
  }

  const direction: 'BUY' | 'SELL' = market.move5m >= 0 ? 'BUY' : 'SELL';
  const isReadyNow = absMove >= XAU_MOVE_THRESHOLD;
  const triggerPrice = Number(
    (direction === 'BUY' ? market.price + XAU_TRIGGER_OFFSET : market.price - XAU_TRIGGER_OFFSET).toFixed(2)
  );
  const sl = Number(
    (direction === 'BUY' ? market.price - XAU_SL_OFFSET : market.price + XAU_SL_OFFSET).toFixed(2)
  );
  const tp = Number(
    (direction === 'BUY' ? market.price + XAU_TP_OFFSET : market.price - XAU_TP_OFFSET).toFixed(2)
  );
  const confidence = isReadyNow
    ? Math.min(95, Math.round(70 + ((absMove - XAU_MOVE_THRESHOLD) / XAU_MOVE_THRESHOLD) * 20))
    : Math.min(79, Math.round(60 + (absMove / XAU_MOVE_THRESHOLD) * 15));

  // Duplicate guard: same pair + direction already sent within 15 min
  const sinceIso = new Date(Date.now() - COOLDOWN_MS).toISOString();
  const { data: recentRows } = await supabase
    .from('forex_alerts')
    .select('id, created_at')
    .eq('pair', 'XAUUSD')
    .eq('direction', direction)
    .eq('vip_sent', true)
    .gte('created_at', sinceIso)
    .limit(1);

  if (Array.isArray(recentRows) && recentRows.length > 0) {
    return {
      ok: true,
      triggered: false,
      duplicate: true,
      senderVersion: SENDER_VERSION,
      lastSignalId: String(recentRows[0].id),
      price: market.price,
      move5m: market.move5m,
    };
  }

  const header = isReadyNow
    ? `🚀 RAZGON BOSHLANDI | XAUUSD ${direction}`
    : `🚀 RAZGON OGOHLANTIRISH (~3 daqiqa) | XAUUSD ${direction}`;
  const formattedSignalText = [
    header,
    `Narx: ${market.price.toFixed(2)} (5m: ${market.move5m >= 0 ? '+' : ''}${market.move5m.toFixed(2)})`,
    `Trigger: ${triggerPrice.toFixed(2)}`,
    `SL: ${sl.toFixed(2)}`,
    `TP: ${tp.toFixed(2)}`,
    `Ishonch: ${confidence}%`,
  ].join('\n');

  const sendResult = await broadcastRazgonSignalToVipOnly(formattedSignalText);

  const { data: inserted } = await supabase
    .from('forex_alerts')
    .insert({
      pair: 'XAUUSD',
      direction,
      trigger_price: triggerPrice,
      confidence,
      vip_sent: true,
    })
    .select('id')
    .limit(1);

  return {
    ok: true,
    triggered: true,
    lastSignalId: inserted?.[0]?.id ? String(inserted[0].id) : null,
    price: market.price,
    move5m: market.move5m,
    ...sendResult,
  };
}

Deno.serve(async (req) => {
  try {
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const signalText = String(body?.message ?? body?.text ?? '').trim();

    if (!signalText || body?.auto === true) {
      const cronResult = await runAutomaticCronRazgonCheck();
      return new Response(JSON.stringify(cronResult), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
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
