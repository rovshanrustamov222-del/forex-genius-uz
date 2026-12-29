-- Adds VIP expiration & admin bypass columns to public.telegram_subscribers
-- Run this in Supabase SQL Editor for project ytnkqvbvcedmfoiqlchg

ALTER TABLE public.telegram_subscribers
  ADD COLUMN IF NOT EXISTS telegram_chat_id text,
  ADD COLUMN IF NOT EXISTS vip_until timestamptz,
  ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;

-- Backfill telegram_chat_id from chat_id for existing rows
UPDATE public.telegram_subscribers
SET telegram_chat_id = chat_id::text
WHERE telegram_chat_id IS NULL AND chat_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_telegram_subscribers_vip_active
  ON public.telegram_subscribers (is_vip, vip_until)
  WHERE is_vip = true;

-- Optional: mark your admin Telegram chat_id so admin always receives signals unlimited
-- UPDATE public.telegram_subscribers SET is_admin = true WHERE chat_id = 'YOUR_ADMIN_CHAT_ID';
