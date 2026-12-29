import { createClient, SupabaseClient } from '@supabase/supabase-js';

export const SUPABASE_URL = "https://ytnkqvbvcedmfoiqlchg.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_VESKAwPOKau9LKPmdR7vew_wF3w7dQ6";

export const ADMIN_PHONE_DIGITS = '998941709193';
export const ADMIN_PHONE_CANONICAL = '+998941709193';
export const DEFAULT_SUPPORT_PHONE = '+998 94 170 91 93';
const DEFAULT_ADMIN_PASSWORD = 'admin123';

const LS_USERS_KEY = 'forex_local_users_v1';
const LS_SETTINGS_KEY = 'forex_app_settings_v1';
const LS_SIGNALS_KEY = 'forex_server_signals_v1';
const LS_BROADCAST_KEY = 'forex_broadcast_v1';
const LS_ADMIN_PASS_KEY = 'forex_admin_pass_v1';
const LS_ALERT_SETTINGS_KEY = 'forex_razgon_alert_settings_v1';
const LS_RAZGON_ALERTS_LOG_KEY = 'forex_razgon_alerts_log_v1';
const LS_RAZGON_TRADES_KEY = 'forex_depozit_razgon_trades_v1';

export const isSupabaseConfigured =
  Boolean(SUPABASE_URL) &&
  Boolean(SUPABASE_ANON_KEY) &&
  /^https?:\/\//i.test(SUPABASE_URL);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

export interface AppUser {
  id?: string | number;
  phone: string;
  password?: string;
  name: string;
  email?: string | null;
  telegram?: string | null;
  is_vip: boolean;
  vip_until: string | null;
  is_admin: boolean;
  is_blocked: boolean;
  analyses_today: number;
  razgon_alert?: boolean;
  created_at?: string;
}

export interface BroadcastMessage {
  id: number;
  title: string;
  text: string;
  audience: 'Hammaga' | 'VIP' | 'FREE';
  createdAt: string;
}

export interface AppSettings {
  id?: number;
  vip_1oy: string;
  vip_3oy: string;
  vip_1yil: string;
  free_limit: number;
  robot_name: string;
  maintenance: boolean;
  support_phone: string;
  robot_global_active: boolean;
  robot_default_strategy: string;
  robot_default_interval: string;
  card_number: string;
  card_owner: string;
  payment_telegram: string;
  telegram_username?: string;
  telegram_verification: boolean;
  broadcast: BroadcastMessage | null;
}

export interface StoredSignal {
  id?: string | number;
  phone: string;
  pair: string;
  signal: string;
  entry: string;
  stop_loss: string;
  take_profit: string;
  strategy: string;
  reason: string;
  confidence?: number | null;
  source?: string;
  created_at?: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  id: 1,
  vip_1oy: "99,000 so'm",
  vip_3oy: "249,000 so'm",
  vip_1yil: "799,000 so'm",
  free_limit: 3,
  robot_name: 'GENIUS ROBOT PRO',
  maintenance: false,
  support_phone: DEFAULT_SUPPORT_PHONE,
  robot_global_active: true,
  robot_default_strategy: 'SMC / ICT',
  robot_default_interval: '15 daqiqa',
  card_number: '',
  card_owner: '',
  payment_telegram: '@Misterio9193',
  telegram_username: '@Misterio9193',
  telegram_verification: true,
  broadcast: null,
};

export function parseIntPrice(raw: string | number | null | undefined, fallback = 99000): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  const n = parseInt(digits, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function formatUzsPrice(raw: string | number | null | undefined, fallback = "99,000 so'm"): string {
  if (raw === null || raw === undefined || raw === '') return fallback;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return `${raw.toLocaleString('en-US')} so'm`;
  }
  const s = String(raw).trim();
  if (/^\d+$/.test(s)) {
    return `${Number(s).toLocaleString('en-US')} so'm`;
  }
  return s;
}

export function normalizePhoneDigits(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 9) {
    return '998' + digits;
  }
  if (digits.startsWith('998') && digits.length >= 12) {
    return digits.slice(0, 12);
  }
  return digits;
}

export function normalizePhone(raw: string): string {
  const digits = normalizePhoneDigits(raw);
  return digits ? `+${digits}` : '';
}

export function formatPhoneDisplay(raw: string): string {
  const digits = normalizePhoneDigits(raw);
  if (digits.length === 12 && digits.startsWith('998')) {
    return `+998 ${digits.slice(3, 5)} ${digits.slice(5, 8)} ${digits.slice(8, 10)} ${digits.slice(10, 12)}`;
  }
  return raw;
}

export function isAdminPhone(raw: string): boolean {
  return normalizePhoneDigits(raw) === ADMIN_PHONE_DIGITS;
}

export function isEffectiveVip(user: Partial<AppUser>): boolean {
  if (user.is_admin) return true;
  if (!user.is_vip) return false;
  if (!user.vip_until) return true;
  const ts = new Date(user.vip_until).getTime();
  if (Number.isNaN(ts)) return true;
  return ts > Date.now();
}

export function getAdminPassword(): string {
  try {
    return localStorage.getItem(LS_ADMIN_PASS_KEY) || DEFAULT_ADMIN_PASSWORD;
  } catch {
    return DEFAULT_ADMIN_PASSWORD;
  }
}

export function setAdminPasswordLocal(newPass: string): void {
  try {
    localStorage.setItem(LS_ADMIN_PASS_KEY, newPass);
  } catch {
    // ignore storage errors
  }
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage errors
  }
}

function getLocalUsers(): AppUser[] {
  const users = readLocalJson<AppUser[]>(LS_USERS_KEY, []);
  return Array.isArray(users) ? users : [];
}

function saveLocalUsers(users: AppUser[]): void {
  writeLocalJson(LS_USERS_KEY, users);
}

function getLocalSignals(): StoredSignal[] {
  const signals = readLocalJson<StoredSignal[]>(LS_SIGNALS_KEY, []);
  return Array.isArray(signals) ? signals : [];
}

function saveLocalSignals(signals: StoredSignal[]): void {
  writeLocalJson(LS_SIGNALS_KEY, signals.slice(0, 300));
}

export async function checkServerConnection(): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { error } = await supabase.from('forex_settings').select('id').eq('id', 1).limit(1);
    return !error;
  } catch {
    return false;
  }
}

// 1. Load forex_settings id=1 on app start
export async function fetchSettings(): Promise<{ settings: AppSettings; serverConnected: boolean }> {
  const localSettings = readLocalJson<Partial<AppSettings>>(LS_SETTINGS_KEY, {});
  const localBroadcast = readLocalJson<BroadcastMessage | null>(LS_BROADCAST_KEY, null);
  const mergedLocal: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...localSettings,
    broadcast: localSettings.broadcast !== undefined ? localSettings.broadcast : localBroadcast,
  };

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('forex_settings')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (!error && data) {
        const resolvedTelegram =
          data.telegram_username !== undefined && data.telegram_username !== null && String(data.telegram_username).trim()
            ? String(data.telegram_username).trim()
            : data.payment_telegram !== undefined && data.payment_telegram !== null && String(data.payment_telegram).trim()
            ? String(data.payment_telegram).trim()
            : mergedLocal.telegram_username || mergedLocal.payment_telegram || '@Misterio9193';

        const remote: AppSettings = {
          ...mergedLocal,
          id: Number(data.id ?? 1),
          vip_1oy: formatUzsPrice(data.vip_1oy, mergedLocal.vip_1oy),
          vip_3oy: formatUzsPrice(data.vip_3oy, mergedLocal.vip_3oy),
          vip_1yil: formatUzsPrice(data.vip_1yil, mergedLocal.vip_1yil),
          free_limit:
            data.free_limit !== undefined && data.free_limit !== null
              ? Number(data.free_limit)
              : mergedLocal.free_limit,
          robot_name: data.robot_name ?? mergedLocal.robot_name,
          maintenance:
            data.maintenance !== undefined && data.maintenance !== null
              ? Boolean(data.maintenance)
              : mergedLocal.maintenance,
          card_number:
            data.card_number !== undefined && data.card_number !== null
              ? String(data.card_number)
              : mergedLocal.card_number || '',
          card_owner:
            data.card_owner !== undefined && data.card_owner !== null
              ? String(data.card_owner)
              : mergedLocal.card_owner || '',
          payment_telegram: resolvedTelegram,
          telegram_username: resolvedTelegram,
          telegram_verification:
            data.telegram_verification !== undefined && data.telegram_verification !== null
              ? Boolean(data.telegram_verification)
              : mergedLocal.telegram_verification !== undefined
              ? Boolean(mergedLocal.telegram_verification)
              : true,
        };
        writeLocalJson(LS_SETTINGS_KEY, remote);
        return { settings: remote, serverConnected: true };
      }
      if (!error) {
        return { settings: mergedLocal, serverConnected: true };
      }
    } catch {
      // fall through to local fallback
    }
  }
  return { settings: mergedLocal, serverConnected: false };
}

// Update / upsert forex_settings id=1
export async function saveSettings(
  partial: Partial<AppSettings>
): Promise<{ settings: AppSettings; serverConnected: boolean; error?: string }> {
  const current = readLocalJson<Partial<AppSettings>>(LS_SETTINGS_KEY, {});
  const resolvedTg =
    (partial.telegram_username ?? partial.payment_telegram ?? current.telegram_username ?? current.payment_telegram ?? '@Misterio9193').trim() ||
    '@Misterio9193';

  const next: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...current,
    ...partial,
    id: 1,
    payment_telegram: resolvedTg,
    telegram_username: resolvedTg,
  };
  writeLocalJson(LS_SETTINGS_KEY, next);
  if (partial.broadcast !== undefined) {
    writeLocalJson(LS_BROADCAST_KEY, partial.broadcast);
  }

  let serverConnected = false;
  let lastError: string | undefined;

  if (!supabase) {
    return { settings: next, serverConnected: false, error: 'Supabase ulanmagan' };
  }

  try {
    const basePayload = {
      id: 1,
      vip_1oy: parseIntPrice(next.vip_1oy, 99000),
      vip_3oy: parseIntPrice(next.vip_3oy, 249000),
      vip_1yil: parseIntPrice(next.vip_1yil, 799000),
      free_limit: Number(next.free_limit) || 3,
      robot_name: next.robot_name,
      maintenance: Boolean(next.maintenance),
    };

    const cardFields = {
      card_number: (next.card_number || '').trim(),
      card_owner: (next.card_owner || '').trim(),
    };

    const candidates: Array<Record<string, any>> = [
      {
        ...basePayload,
        ...cardFields,
        telegram_username: resolvedTg,
        payment_telegram: resolvedTg,
        telegram_verification: Boolean(next.telegram_verification),
      },
      {
        ...basePayload,
        ...cardFields,
        telegram_username: resolvedTg,
      },
      {
        ...basePayload,
        ...cardFields,
        payment_telegram: resolvedTg,
      },
      {
        id: 1,
        ...cardFields,
        telegram_username: resolvedTg,
      },
    ];

    for (const payload of candidates) {
      const { error } = await supabase
        .from('forex_settings')
        .upsert(payload, { onConflict: 'id' });
      if (!error) {
        serverConnected = true;
        lastError = undefined;
        break;
      }
      lastError = error.message || 'Saqlashda xatolik';
    }
  } catch (err: any) {
    serverConnected = false;
    lastError = err?.message ? String(err.message) : 'Tarmoq xatosi';
  }

  return { settings: next, serverConnected, error: serverConnected ? undefined : lastError };
}

// 2. Register into forex_users {phone, password, name, telegram}
export async function registerUser(params: {
  name: string;
  phone: string;
  password: string;
  telegram?: string;
}): Promise<{ ok: boolean; user?: AppUser; error?: string; serverConnected: boolean }> {
  const canonicalPhone = normalizePhone(params.phone);
  const digits = normalizePhoneDigits(params.phone);
  const cleanName = params.name.trim() || 'Trader';
  const cleanPass = params.password;
  const cleanTg = params.telegram ? params.telegram.trim() : '';

  if (digits.length < 9) {
    return { ok: false, error: "Telefon raqamni to'liq kiriting", serverConnected: false };
  }
  if (cleanPass.length < 4) {
    return { ok: false, error: "Parol kamida 4 ta belgidan iborat bo'lsin", serverConnected: false };
  }

  let serverConnected = false;

  if (supabase) {
    try {
      const variants = Array.from(new Set([canonicalPhone, digits, digits.slice(-9)]));
      const { data: existing, error: checkErr } = await supabase
        .from('forex_users')
        .select('id,phone')
        .in('phone', variants)
        .limit(1);

      if (!checkErr) {
        serverConnected = true;
        if (existing && existing.length > 0) {
          return { ok: false, error: "Bu raqam allaqachon ro'yxatdan o'tgan", serverConnected: true };
        }

        const newRow = {
          phone: canonicalPhone,
          password: cleanPass,
          name: cleanName,
          telegram: cleanTg || null,
          is_vip: false,
          vip_until: null,
          is_admin: false,
          is_blocked: false,
          analyses_today: 0,
          razgon_alert: false,
        };

        const { data: inserted, error: insertErr } = await supabase
          .from('forex_users')
          .insert([newRow])
          .select('*')
          .limit(1);

        if (insertErr) {
          if (insertErr.code === '23505' || /duplicate|unique/i.test(insertErr.message)) {
            return { ok: false, error: "Bu raqam allaqachon ro'yxatdan o'tgan", serverConnected: true };
          }
          serverConnected = false;
        } else {
          const created: AppUser = (inserted && inserted[0]) || {
            ...newRow,
            created_at: new Date().toISOString(),
          };
          const local = getLocalUsers().filter((u) => normalizePhoneDigits(u.phone) !== digits);
          saveLocalUsers([created, ...local]);
          return { ok: true, user: created, serverConnected: true };
        }
      }
    } catch {
      serverConnected = false;
    }
  }

  // Fallback to localStorage only if server unreachable
  const localUsers = getLocalUsers();
  if (localUsers.some((u) => normalizePhoneDigits(u.phone) === digits)) {
    return { ok: false, error: "Bu raqam allaqachon ro'yxatdan o'tgan", serverConnected };
  }

  const newLocalUser: AppUser = {
    id: Date.now(),
    phone: canonicalPhone,
    password: cleanPass,
    name: cleanName,
    telegram: cleanTg || null,
    is_vip: false,
    vip_until: null,
    is_admin: false,
    is_blocked: false,
    analyses_today: 0,
    razgon_alert: false,
    created_at: new Date().toISOString(),
  };
  saveLocalUsers([newLocalUser, ...localUsers]);
  return { ok: true, user: newLocalUser, serverConnected };
}

// 3. Login from forex_users (normalizes +998941709193 / 998941709193 / 941709193 -> +998...)
export async function loginUser(params: {
  phone: string;
  password: string;
}): Promise<{ ok: boolean; user?: AppUser; error?: string; serverConnected: boolean }> {
  const canonicalPhone = normalizePhone(params.phone);
  const digits = normalizePhoneDigits(params.phone);
  const cleanPass = params.password;

  if (digits.length < 9) {
    return { ok: false, error: "Telefon raqamni to'liq kiriting", serverConnected: false };
  }

  const adminLogin = isAdminPhone(canonicalPhone);
  let serverConnected = false;

  if (supabase) {
    try {
      const variants = Array.from(new Set([canonicalPhone, digits, digits.slice(-9)]));
      const { data: rows, error } = await supabase
        .from('forex_users')
        .select('*')
        .in('phone', variants)
        .limit(1);

      if (!error) {
        serverConnected = true;
        if (rows && rows.length > 0) {
          const found = rows[0] as AppUser;
          const passMatches = found.password === cleanPass;

          if (!passMatches) {
            return { ok: false, error: "Telefon raqam yoki parol noto'g'ri", serverConnected: true };
          }
          if (found.is_blocked && !found.is_admin && !adminLogin) {
            return { ok: false, error: 'Akkauntingiz bloklangan', serverConnected: true };
          }

          const effectiveIsAdmin = Boolean(found.is_admin);
          const effectiveVip = effectiveIsAdmin || isEffectiveVip(found);
          const normalizedUser: AppUser = {
            ...found,
            phone: normalizePhone(found.phone),
            name: found.name || (effectiveIsAdmin ? 'Admin' : 'Trader'),
            telegram: found.telegram || '',
            is_admin: effectiveIsAdmin,
            is_vip: effectiveVip,
            razgon_alert: Boolean(found.razgon_alert),
          };
          return { ok: true, user: normalizedUser, serverConnected: true };
        }
        // Connected and phone not found
        return { ok: false, error: "Telefon raqam yoki parol noto'g'ri", serverConnected: true };
      }
    } catch {
      serverConnected = false;
    }
  }

  // Offline/local fallback when Supabase is unreachable
  if (adminLogin && cleanPass === getAdminPassword()) {
    return {
      ok: true,
      user: {
        phone: ADMIN_PHONE_CANONICAL,
        name: 'Admin',
        telegram: '@Misterio9193',
        is_vip: true,
        vip_until: null,
        is_admin: true,
        is_blocked: false,
        analyses_today: 0,
        razgon_alert: false,
        created_at: new Date().toISOString(),
      },
      serverConnected: false,
    };
  }

  const localUsers = getLocalUsers();
  const localFound = localUsers.find((u) => normalizePhoneDigits(u.phone) === digits);
  if (localFound) {
    if (localFound.password !== cleanPass) {
      return { ok: false, error: "Telefon raqam yoki parol noto'g'ri", serverConnected: false };
    }
    if (localFound.is_blocked) {
      return { ok: false, error: 'Akkauntingiz bloklangan', serverConnected: false };
    }
    return {
      ok: true,
      user: { ...localFound, is_vip: isEffectiveVip(localFound) },
      serverConnected: false,
    };
  }

  return { ok: false, error: "Telefon raqam yoki parol noto'g'ri", serverConnected: false };
}

// 4. Admin panel users CRUD on forex_users
export async function fetchUsers(): Promise<{ users: AppUser[]; serverConnected: boolean }> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('forex_users')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        const mapped: AppUser[] = data.map((row: any) => ({
          id: row.id,
          phone: normalizePhone(row.phone || ''),
          name: row.name || 'Trader',
          email: row.email || '',
          telegram: row.telegram || '',
          is_vip: Boolean(row.is_vip),
          vip_until: row.vip_until || null,
          is_admin: Boolean(row.is_admin),
          is_blocked: Boolean(row.is_blocked),
          analyses_today: Number(row.analyses_today || 0),
          razgon_alert: Boolean(row.razgon_alert),
          created_at: row.created_at || '',
        }));
        saveLocalUsers(mapped);
        return { users: mapped, serverConnected: true };
      }
    } catch {
      // fall through
    }
  }
  return { users: getLocalUsers(), serverConnected: false };
}

export async function updateUserVip(phone: string, days: number | null): Promise<{ ok: boolean; serverConnected: boolean }> {
  const canonicalPhone = normalizePhone(phone);
  const digits = normalizePhoneDigits(phone);
  const isVip = days !== null && days > 0;
  const vipUntil = isVip ? new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString() : null;

  let serverConnected = false;
  if (supabase) {
    try {
      const { error } = await supabase
        .from('forex_users')
        .update({ is_vip: isVip, vip_until: vipUntil })
        .eq('phone', canonicalPhone);
      if (!error) serverConnected = true;
    } catch {
      serverConnected = false;
    }
  }

  const localUsers = getLocalUsers();
  const updated = localUsers.map((u) =>
    normalizePhoneDigits(u.phone) === digits ? { ...u, is_vip: isVip, vip_until: vipUntil } : u
  );
  saveLocalUsers(updated);
  return { ok: true, serverConnected };
}

export async function toggleBlockUser(phone: string, blocked: boolean): Promise<{ ok: boolean; serverConnected: boolean }> {
  const canonicalPhone = normalizePhone(phone);
  const digits = normalizePhoneDigits(phone);

  let serverConnected = false;
  if (supabase) {
    try {
      const { error } = await supabase
        .from('forex_users')
        .update({ is_blocked: blocked })
        .eq('phone', canonicalPhone);
      if (!error) serverConnected = true;
    } catch {
      serverConnected = false;
    }
  }

  const localUsers = getLocalUsers();
  const updated = localUsers.map((u) =>
    normalizePhoneDigits(u.phone) === digits ? { ...u, is_blocked: blocked } : u
  );
  saveLocalUsers(updated);
  return { ok: true, serverConnected };
}

export async function deleteUser(phone: string): Promise<{ ok: boolean; serverConnected: boolean }> {
  const canonicalPhone = normalizePhone(phone);
  const digits = normalizePhoneDigits(phone);

  let serverConnected = false;
  if (supabase) {
    try {
      const { error } = await supabase
        .from('forex_users')
        .delete()
        .eq('phone', canonicalPhone);
      if (!error) serverConnected = true;
    } catch {
      serverConnected = false;
    }
  }

  const localUsers = getLocalUsers().filter((u) => normalizePhoneDigits(u.phone) !== digits);
  saveLocalUsers(localUsers);
  return { ok: true, serverConnected };
}

export async function updateAdminPassword(newPassword: string): Promise<{ ok: boolean; serverConnected: boolean }> {
  setAdminPasswordLocal(newPassword);
  let serverConnected = false;
  if (supabase) {
    try {
      const { error } = await supabase
        .from('forex_users')
        .update({ password: newPassword })
        .eq('phone', ADMIN_PHONE_CANONICAL);
      if (!error) serverConnected = true;
    } catch {
      serverConnected = false;
    }
  }
  return { ok: true, serverConnected };
}

export async function incrementUserAnalysesToday(phone: string, newCount: number): Promise<void> {
  const canonicalPhone = normalizePhone(phone);
  const digits = normalizePhoneDigits(phone);

  if (supabase && canonicalPhone) {
    try {
      await supabase
        .from('forex_users')
        .update({ analyses_today: newCount })
        .eq('phone', canonicalPhone);
    } catch {
      // ignore
    }
  }

  const localUsers = getLocalUsers();
  const updated = localUsers.map((u) =>
    normalizePhoneDigits(u.phone) === digits ? { ...u, analyses_today: newCount } : u
  );
  saveLocalUsers(updated);
}

// 6. Save every chart analysis and robot signal into forex_signals
export async function saveSignal(sig: StoredSignal): Promise<{ ok: boolean; serverConnected: boolean }> {
  const record: StoredSignal = {
    ...sig,
    phone: normalizePhone(sig.phone || ''),
    created_at: sig.created_at || new Date().toISOString(),
  };

  let serverConnected = false;
  if (supabase) {
    try {
      const parsedConf =
        record.confidence !== undefined && record.confidence !== null
          ? parseFloat(String(record.confidence).replace(/[^0-9.]/g, ''))
          : NaN;
      const dbPayload: Record<string, any> = {
        phone: record.phone,
        pair: record.pair,
        signal: record.signal,
        entry: record.entry,
        stop_loss: record.stop_loss,
        take_profit: record.take_profit,
        strategy: record.strategy,
        reason: record.reason,
        confidence: Number.isFinite(parsedConf) ? Math.round(parsedConf) : null,
      };
      const { data, error } = await supabase.from('forex_signals').insert([dbPayload]).select('*').limit(1);
      if (!error) {
        serverConnected = true;
        if (data && data[0]?.id !== undefined) {
          record.id = data[0].id;
        }
      }
    } catch {
      serverConnected = false;
    }
  }

  if (record.id === undefined) {
    record.id = Date.now();
  }
  const existingLocal = getLocalSignals();
  saveLocalSignals([record, ...existingLocal]);
  return { ok: true, serverConnected };
}

export async function fetchAllSignals(): Promise<{ signals: StoredSignal[]; serverConnected: boolean }> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('forex_signals')
        .select('*')
        .order('created_at', { ascending: false });

      if (!error && Array.isArray(data)) {
        return { signals: data as StoredSignal[], serverConnected: true };
      }
    } catch {
      // fall through
    }
  }
  return { signals: getLocalSignals(), serverConnected: false };
}

export async function deleteSignal(id: string | number): Promise<{ ok: boolean; serverConnected: boolean }> {
  let serverConnected = false;
  if (supabase) {
    try {
      const { error } = await supabase.from('forex_signals').delete().eq('id', id);
      if (!error) serverConnected = true;
    } catch {
      serverConnected = false;
    }
  }
  const localSignals = getLocalSignals().filter((s) => String(s.id) !== String(id));
  saveLocalSignals(localSignals);
  return { ok: true, serverConnected };
}

// Depozit Razgon trades (localStorage + forex_signals)
export interface RazgonTradeRecord {
  id: number;
  date: string;
  pair: string;
  type: 'win' | 'loss';
  amount: number;
  prevBalance: number;
  newBalance: number;
  note?: string;
}

export function getLocalRazgonTrades(): RazgonTradeRecord[] {
  const rows = readLocalJson<RazgonTradeRecord[]>(LS_RAZGON_TRADES_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

export function saveLocalRazgonTrades(trades: RazgonTradeRecord[]): void {
  writeLocalJson(LS_RAZGON_TRADES_KEY, trades.slice(0, 200));
}

export async function saveRazgonTrade(
  phone: string,
  trade: RazgonTradeRecord
): Promise<{ ok: boolean; serverConnected: boolean }> {
  const existing = getLocalRazgonTrades();
  saveLocalRazgonTrades([trade, ...existing]);

  let serverConnected = false;
  if (supabase) {
    try {
      const dbPayload = {
        phone: normalizePhone(phone || ''),
        pair: `RAZGON-${trade.pair}`,
        signal: trade.type === 'win' ? 'YUTUQ' : 'ZARAR',
        entry: trade.prevBalance.toFixed(2),
        stop_loss: trade.type === 'loss' ? trade.amount.toFixed(2) : '0.00',
        take_profit: trade.newBalance.toFixed(2),
        strategy: 'Depozit Razgon',
        reason: `${trade.type === 'win' ? '+' : '-'}$${trade.amount.toFixed(2)} | Balans: $${trade.prevBalance.toFixed(2)} -> $${trade.newBalance.toFixed(2)}${trade.note ? ` (${trade.note})` : ''}`,
        confidence: null,
      };
      const { error } = await supabase.from('forex_signals').insert([dbPayload]);
      if (!error) serverConnected = true;
    } catch {
      serverConnected = false;
    }
  }
  return { ok: true, serverConnected };
}

// 7. Razgon Ogohlantirish settings (update forex_users.razgon_alert & forex_users.telegram)
export interface RazgonAlertSettings {
  enabled: boolean;
  pairs: string[];
  warningMinutes: 1 | 3 | 5;
  minConfidence: 70 | 75 | 80 | 85;
  inAppBanner: boolean;
  sound: boolean;
  telegram: boolean;
  telegramUsername: string;
}

export const DEFAULT_RAZGON_ALERT_SETTINGS: RazgonAlertSettings = {
  enabled: false,
  pairs: ['XAUUSD', 'BTCUSD'],
  warningMinutes: 3,
  minConfidence: 75,
  inAppBanner: true,
  sound: true,
  telegram: false,
  telegramUsername: '',
};

export function getLocalRazgonAlertSettings(): RazgonAlertSettings {
  const saved = readLocalJson<Partial<RazgonAlertSettings>>(LS_ALERT_SETTINGS_KEY, {});
  return {
    ...DEFAULT_RAZGON_ALERT_SETTINGS,
    ...saved,
    pairs: Array.isArray(saved.pairs) && saved.pairs.length > 0 ? saved.pairs : DEFAULT_RAZGON_ALERT_SETTINGS.pairs,
  };
}

export async function saveRazgonAlertSettings(
  phone: string,
  settings: RazgonAlertSettings
): Promise<{ ok: boolean; serverConnected: boolean }> {
  writeLocalJson(LS_ALERT_SETTINGS_KEY, settings);

  let serverConnected = false;
  if (supabase && phone) {
    try {
      const canonicalPhone = normalizePhone(phone);
      const { error } = await supabase
        .from('forex_users')
        .update({
          razgon_alert: Boolean(settings.enabled),
          telegram: settings.telegramUsername.trim() || null,
        })
        .eq('phone', canonicalPhone);
      if (!error) {
        serverConnected = true;
      }
    } catch {
      serverConnected = false;
    }
  }
  return { ok: true, serverConnected };
}

// 7. Save every razgon alert into forex_alerts {phone, telegram, pair, direction, trigger_price, confidence}
export interface RazgonAlertRecord {
  id?: string | number;
  phone: string;
  telegram?: string;
  pair: string;
  direction: string;
  trigger_price: string;
  confidence: number;
  status?: string;
  created_at?: string;
}

export function getLocalRazgonAlerts(): RazgonAlertRecord[] {
  const rows = readLocalJson<RazgonAlertRecord[]>(LS_RAZGON_ALERTS_LOG_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

export async function saveRazgonAlert(
  alert: RazgonAlertRecord
): Promise<{ ok: boolean; serverConnected: boolean }> {
  const record: RazgonAlertRecord = {
    ...alert,
    id: alert.id ?? Date.now(),
    phone: normalizePhone(alert.phone || ''),
    telegram: alert.telegram ? alert.telegram.trim() : '',
    created_at: alert.created_at || new Date().toISOString(),
  };

  const local = getLocalRazgonAlerts();
  writeLocalJson(LS_RAZGON_ALERTS_LOG_KEY, [record, ...local].slice(0, 150));

  let serverConnected = false;
  if (supabase) {
    try {
      const dbPayload = {
        phone: record.phone,
        telegram: record.telegram || null,
        pair: record.pair,
        direction: record.direction,
        trigger_price: record.trigger_price,
        confidence: Number(record.confidence) || 0,
      };
      const { error } = await supabase.from('forex_alerts').insert([dbPayload]);
      if (!error) serverConnected = true;
    } catch {
      serverConnected = false;
    }
  }
  return { ok: true, serverConnected };
}

export async function fetchAllAlerts(): Promise<{ alerts: RazgonAlertRecord[]; serverConnected: boolean }> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('forex_alerts')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        return { alerts: data as RazgonAlertRecord[], serverConnected: true };
      }
    } catch {
      // fall through
    }
  }
  return { alerts: getLocalRazgonAlerts(), serverConnected: false };
}

export async function createVipPaymentRequest(params: {
  phone: string;
  telegram?: string;
  tarif: string;
  amount: number;
}): Promise<{ ok: boolean; serverConnected: boolean; alert: RazgonAlertRecord }> {
  const normalizedPhone = normalizePhone(params.phone || '');
  const cleanTg = params.telegram ? params.telegram.trim() : '';
  const alert: RazgonAlertRecord = {
    id: Date.now(),
    phone: normalizedPhone,
    telegram: cleanTg,
    pair: params.tarif,
    direction: 'VIP_TOLOV',
    trigger_price: String(params.amount),
    confidence: 100,
    status: 'KUTILMOQDA',
    created_at: new Date().toISOString(),
  };

  let serverConnected = false;
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('forex_alerts')
        .insert([
          {
            phone: normalizedPhone,
            telegram: cleanTg || null,
            pair: params.tarif,
            direction: 'VIP_TOLOV',
            trigger_price: String(params.amount),
            confidence: 100,
          },
        ])
        .select('*')
        .limit(1);
      if (!error) {
        serverConnected = true;
        if (data && data[0]?.id !== undefined) {
          alert.id = data[0].id;
        }
      }
    } catch {
      serverConnected = false;
    }
  }

  const local = getLocalRazgonAlerts();
  writeLocalJson(LS_RAZGON_ALERTS_LOG_KEY, [alert, ...local].slice(0, 200));
  return { ok: true, serverConnected, alert };
}

export async function fetchVipPayments(): Promise<{ payments: RazgonAlertRecord[]; serverConnected: boolean }> {
  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('forex_alerts')
        .select('*')
        .eq('direction', 'VIP_TOLOV')
        .order('created_at', { ascending: false });
      if (!error && Array.isArray(data)) {
        return { payments: data as RazgonAlertRecord[], serverConnected: true };
      }
    } catch {
      // fall through
    }
  }
  const local = getLocalRazgonAlerts().filter((a) => String(a.direction || '').toUpperCase() === 'VIP_TOLOV');
  return { payments: local, serverConnected: false };
}

export async function deleteForexAlert(id: string | number): Promise<{ ok: boolean; serverConnected: boolean }> {
  const local = getLocalRazgonAlerts().filter((a) => String(a.id) !== String(id));
  writeLocalJson(LS_RAZGON_ALERTS_LOG_KEY, local);

  let serverConnected = false;
  if (supabase) {
    try {
      const { error } = await supabase.from('forex_alerts').delete().eq('id', id);
      if (!error) serverConnected = true;
    } catch {
      serverConnected = false;
    }
  }
  return { ok: true, serverConnected };
}

export async function checkPhoneExists(
  phone: string
): Promise<{ exists: boolean; serverConnected: boolean }> {
  const canonicalPhone = normalizePhone(phone);
  const digits = normalizePhoneDigits(phone);
  const variants = Array.from(new Set([canonicalPhone, digits, digits.slice(-9)]));

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('forex_users')
        .select('id,phone')
        .in('phone', variants)
        .limit(1);
      if (!error) {
        return { exists: Boolean(data && data.length > 0), serverConnected: true };
      }
    } catch {
      // fall through to local check
    }
  }

  const localUsers = getLocalUsers();
  const existsLocally = localUsers.some((u) => {
    const uDigits = normalizePhoneDigits(u.phone);
    return uDigits === digits || uDigits.slice(-9) === digits.slice(-9);
  });
  return { exists: existsLocally, serverConnected: false };
}

export async function createTelegramVerification(params: {
  phone: string;
  telegram: string;
  code: string;
}): Promise<{ ok: boolean; id?: string | number; serverConnected: boolean }> {
  const normalizedPhone = normalizePhone(params.phone);
  const cleanTg = params.telegram.trim();
  const tgWithAt = cleanTg ? (cleanTg.startsWith('@') ? cleanTg : `@${cleanTg}`) : '';

  let serverConnected = false;
  let insertedId: string | number | undefined;

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from('forex_alerts')
        .insert([
          {
            phone: normalizedPhone,
            telegram: tgWithAt || null,
            pair: 'TELEGRAM',
            direction: 'TASDIQLASH',
            trigger_price: params.code,
            confidence: 0,
          },
        ])
        .select('id')
        .limit(1);

      if (!error) {
        serverConnected = true;
        if (data && data[0]?.id !== undefined) {
          insertedId = data[0].id;
        }
      }
    } catch {
      serverConnected = false;
    }
  }

  return { ok: true, id: insertedId, serverConnected };
}

export async function checkTelegramVerificationStatus(params: {
  id?: string | number;
  phone: string;
  code: string;
}): Promise<{ verified: boolean; serverConnected: boolean }> {
  if (!supabase) return { verified: false, serverConnected: false };

  try {
    let query = supabase
      .from('forex_alerts')
      .select('id,confidence,direction,trigger_price');

    if (params.id !== undefined) {
      query = query.eq('id', params.id);
    } else {
      query = query
        .eq('direction', 'TASDIQLASH')
        .eq('phone', normalizePhone(params.phone))
        .eq('trigger_price', params.code)
        .order('created_at', { ascending: false });
    }

    const { data, error } = await query.limit(1);
    if (!error && Array.isArray(data) && data.length > 0) {
      return { verified: Number(data[0].confidence) === 1, serverConnected: true };
    }
    return { verified: false, serverConnected: !error };
  } catch {
    return { verified: false, serverConnected: false };
  }
}

// 8. Google OAuth helpers
const LS_GOOGLE_PHONE_MAP_KEY = 'forex_google_phone_map_v1';
export const GOOGLE_DISABLED_UZ_MSG =
  "Google kirishda xato, qayta urinib ko'ring";
export const GOOGLE_AUTH_ERROR_UZ_MSG =
  "Google kirishda xato, qayta urinib ko'ring";

export function hasSavedPhone(phone: string | null | undefined): boolean {
  const raw = String(phone || '').trim();
  if (!raw || raw.includes('@')) return false;
  const digits = normalizePhoneDigits(raw);
  return digits.length >= 9 && digits !== '998';
}

function getGooglePhoneMap(): Record<string, string> {
  return readLocalJson<Record<string, string>>(LS_GOOGLE_PHONE_MAP_KEY, {});
}

function saveGooglePhoneMap(email: string, phone: string): void {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !phone) return;
  const map = getGooglePhoneMap();
  map[cleanEmail] = phone;
  writeLocalJson(LS_GOOGLE_PHONE_MAP_KEY, map);
}

export async function signInWithGoogle(): Promise<{ ok: boolean; error?: string }> {
  if (!supabase) {
    return { ok: false, error: GOOGLE_AUTH_ERROR_UZ_MSG };
  }
  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });

    if (error) {
      return { ok: false, error: GOOGLE_AUTH_ERROR_UZ_MSG };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: GOOGLE_AUTH_ERROR_UZ_MSG };
  }
}

export async function signOutSupabaseAuth(): Promise<void> {
  if (!supabase) return;
  try {
    await supabase.auth.signOut();
  } catch {
    // ignore signOut errors
  }
}

export async function findUserByGoogleEmail(
  email: string
): Promise<{ user: AppUser | null; blocked?: boolean; serverConnected: boolean }> {
  const cleanEmail = email.trim().toLowerCase();
  const safeEmail = cleanEmail.replace(/[,()]/g, '');
  if (!cleanEmail) return { user: null, serverConnected: false };

  let serverConnected = false;
  if (supabase) {
    try {
      let queryRes = await supabase
        .from('forex_users')
        .select('*')
        .or(`email.eq.${safeEmail},phone.eq.${safeEmail},telegram.ilike.%${safeEmail}%`)
        .limit(1);

      // Fallback if forex_users does not have an email column
      if (queryRes.error) {
        queryRes = await supabase
          .from('forex_users')
          .select('*')
          .or(`phone.eq.${safeEmail},telegram.ilike.%${safeEmail}%`)
          .limit(1);
      }

      if (!queryRes.error) {
        serverConnected = true;
        if (queryRes.data && queryRes.data.length > 0) {
          const found = queryRes.data[0] as AppUser;
          if (found.is_blocked && !found.is_admin) {
            return { user: null, blocked: true, serverConnected: true };
          }
          return {
            user: {
              ...found,
              is_admin: Boolean(found.is_admin),
              is_vip: Boolean(found.is_admin) || isEffectiveVip(found),
              razgon_alert: Boolean(found.razgon_alert),
            },
            serverConnected: true,
          };
        }

        // Check mapped phone if user linked with phone + separate telegram username
        const mappedPhone = getGooglePhoneMap()[cleanEmail];
        if (mappedPhone) {
          const { data: phoneRows, error: phoneErr } = await supabase
            .from('forex_users')
            .select('*')
            .eq('phone', mappedPhone)
            .limit(1);
          if (!phoneErr && phoneRows && phoneRows.length > 0) {
            const found = phoneRows[0] as AppUser;
            if (found.is_blocked && !found.is_admin) {
              return { user: null, blocked: true, serverConnected: true };
            }
            return {
              user: {
                ...found,
                is_admin: Boolean(found.is_admin),
                is_vip: Boolean(found.is_admin) || isEffectiveVip(found),
                razgon_alert: Boolean(found.razgon_alert),
              },
              serverConnected: true,
            };
          }
        }

        return { user: null, serverConnected: true };
      }
    } catch {
      serverConnected = false;
    }
  }

  const localUsers = getLocalUsers();
  const mappedPhone = getGooglePhoneMap()[cleanEmail];
  const localMatch = localUsers.find((u) => {
    const em = String(u.email || '').trim().toLowerCase();
    const p = String(u.phone || '').trim().toLowerCase();
    const tg = String(u.telegram || '').trim().toLowerCase();
    return (
      em === cleanEmail ||
      p === cleanEmail ||
      tg.includes(cleanEmail) ||
      (mappedPhone && p === mappedPhone.toLowerCase())
    );
  });
  if (localMatch) {
    return {
      user: {
        ...localMatch,
        is_vip: Boolean(localMatch.is_admin) || isEffectiveVip(localMatch),
      },
      serverConnected,
    };
  }
  return { user: null, serverConnected };
}

export async function registerGoogleUser(params: {
  name: string;
  email: string;
  phone: string;
  telegram: string;
}): Promise<{ ok: boolean; user?: AppUser; error?: string; serverConnected: boolean }> {
  const cleanEmail = params.email.trim().toLowerCase();
  const safeEmail = cleanEmail.replace(/[,()]/g, '');
  const cleanName = params.name.trim() || cleanEmail.split('@')[0] || 'Trader';
  const digits = normalizePhoneDigits(params.phone);
  if (digits.length < 9 || digits === '998') {
    return { ok: false, error: "Telefon raqamni to'liq kiriting", serverConnected: false };
  }
  const storedPhone = normalizePhone(params.phone);

  // Strip @ automatically and save only username
  const cleanTgUsername = params.telegram.trim().replace(/@+/g, '').trim();

  let serverConnected = false;
  if (supabase) {
    try {
      const variants = Array.from(new Set([storedPhone, digits, digits.slice(-9)]));
      const { data: existing, error: checkErr } = await supabase
        .from('forex_users')
        .select('*')
        .in('phone', variants)
        .limit(1);

      if (!checkErr) {
        serverConnected = true;
        if (existing && existing.length > 0) {
          const existingUser = existing[0] as AppUser;
          if (existingUser.is_blocked && !existingUser.is_admin) {
            return {
              ok: false,
              error: 'Akkauntingiz bloklangan',
              serverConnected: true,
            };
          }

          // Link Google email to the existing profile; keep role, VIP, balance/analyses, password unchanged
          const nextTelegram = cleanTgUsername || existingUser.telegram || null;
          const extendedUpdate: Record<string, any> = {
            email: cleanEmail,
            ...(cleanTgUsername ? { telegram: cleanTgUsername } : {}),
          };

          const updateByTarget = (payload: Record<string, any>) =>
            existingUser.id !== undefined && existingUser.id !== null
              ? supabase!.from('forex_users').update(payload).eq('id', existingUser.id).select('*').limit(1)
              : supabase!.from('forex_users').update(payload).eq('phone', existingUser.phone).select('*').limit(1);

          let updateRes = await updateByTarget(extendedUpdate);
          if (updateRes.error && cleanTgUsername) {
            // Fallback if email column does not exist in forex_users
            updateRes = await updateByTarget({ telegram: cleanTgUsername });
          }

          const updatedRow =
            !updateRes.error && updateRes.data && updateRes.data.length > 0
              ? (updateRes.data[0] as AppUser)
              : existingUser;

          const linkedUser: AppUser = {
            ...existingUser,
            ...updatedRow,
            email: (updatedRow.email as string) || cleanEmail,
            telegram: cleanTgUsername || updatedRow.telegram || nextTelegram,
            is_admin: Boolean(existingUser.is_admin),
            is_vip: Boolean(existingUser.is_admin) || isEffectiveVip(existingUser),
            vip_until: existingUser.vip_until ?? null,
            analyses_today: Number(existingUser.analyses_today || 0),
            password: existingUser.password,
            razgon_alert: Boolean(existingUser.razgon_alert),
          };

          saveGooglePhoneMap(cleanEmail, linkedUser.phone);
          const local = getLocalUsers().filter(
            (u) => normalizePhoneDigits(u.phone) !== normalizePhoneDigits(linkedUser.phone)
          );
          saveLocalUsers([linkedUser, ...local]);
          return { ok: true, user: linkedUser, serverConnected: true };
        }
      }

      // If an earlier Google record exists without a phone (e.g. phone === cleanEmail), update it
      let emailLookup = await supabase
        .from('forex_users')
        .select('*')
        .or(`email.eq.${safeEmail},phone.eq.${safeEmail},telegram.ilike.%${safeEmail}%`)
        .limit(1);

      if (emailLookup.error) {
        emailLookup = await supabase
          .from('forex_users')
          .select('*')
          .or(`phone.eq.${safeEmail},telegram.ilike.%${safeEmail}%`)
          .limit(1);
      }

      const existingByEmail = emailLookup.data;
      if (existingByEmail && existingByEmail.length > 0 && !hasSavedPhone(existingByEmail[0].phone)) {
        const targetRow = existingByEmail[0] as AppUser;
        const updateTarget = (payload: Record<string, any>) =>
          targetRow.id !== undefined && targetRow.id !== null
            ? supabase!.from('forex_users').update(payload).eq('id', targetRow.id).select('*').limit(1)
            : supabase!.from('forex_users').update(payload).eq('phone', targetRow.phone).select('*').limit(1);

        let updateRes = await updateTarget({
          phone: storedPhone,
          name: cleanName,
          email: cleanEmail,
          telegram: cleanTgUsername || null,
        });

        if (updateRes.error) {
          updateRes = await updateTarget({
            phone: storedPhone,
            name: cleanName,
            telegram: cleanTgUsername || null,
          });
        }

        if (!updateRes.error) {
          serverConnected = true;
          const updatedUser: AppUser = (updateRes.data && updateRes.data[0]) || {
            ...targetRow,
            phone: storedPhone,
            name: cleanName,
            email: cleanEmail,
            telegram: cleanTgUsername || null,
          };
          saveGooglePhoneMap(cleanEmail, updatedUser.phone);
          const local = getLocalUsers().filter(
            (u) => u.phone !== targetRow.phone && u.phone !== updatedUser.phone
          );
          saveLocalUsers([updatedUser, ...local]);
          return { ok: true, user: updatedUser, serverConnected: true };
        }
      }

      const newRowBase = {
        phone: storedPhone,
        password: 'google',
        name: cleanName,
        telegram: cleanTgUsername || null,
        is_vip: false,
        vip_until: null,
        is_admin: false,
        is_blocked: false,
        analyses_today: 0,
        razgon_alert: false,
      };

      let insertRes = await supabase
        .from('forex_users')
        .insert([{ ...newRowBase, email: cleanEmail }])
        .select('*')
        .limit(1);

      if (insertRes.error && insertRes.error.code !== '23505' && !/duplicate|unique/i.test(insertRes.error.message)) {
        insertRes = await supabase
          .from('forex_users')
          .insert([newRowBase])
          .select('*')
          .limit(1);
      }

      if (!insertRes.error) {
        serverConnected = true;
        const created: AppUser = (insertRes.data && insertRes.data[0]) || {
          ...newRowBase,
          email: cleanEmail,
          created_at: new Date().toISOString(),
        };
        saveGooglePhoneMap(cleanEmail, created.phone);
        const local = getLocalUsers().filter((u) => u.phone !== created.phone);
        saveLocalUsers([created, ...local]);
        return { ok: true, user: created, serverConnected: true };
      }
    } catch {
      serverConnected = false;
    }
  }

  // Fallback to localStorage if offline
  const localUsers = getLocalUsers();
  const existingLocal = localUsers.find((u) => normalizePhoneDigits(u.phone) === digits);
  if (existingLocal) {
    const linkedLocal: AppUser = {
      ...existingLocal,
      email: cleanEmail,
      telegram: cleanTgUsername || existingLocal.telegram || null,
      is_vip: Boolean(existingLocal.is_admin) || isEffectiveVip(existingLocal),
    };
    saveGooglePhoneMap(cleanEmail, linkedLocal.phone);
    saveLocalUsers([
      linkedLocal,
      ...localUsers.filter((u) => normalizePhoneDigits(u.phone) !== digits && u.phone !== cleanEmail),
    ]);
    return { ok: true, user: linkedLocal, serverConnected };
  }

  const newLocalUser: AppUser = {
    id: Date.now(),
    phone: storedPhone,
    password: 'google',
    name: cleanName,
    email: cleanEmail,
    telegram: cleanTgUsername || null,
    is_vip: false,
    vip_until: null,
    is_admin: false,
    is_blocked: false,
    analyses_today: 0,
    razgon_alert: false,
    created_at: new Date().toISOString(),
  };
  saveGooglePhoneMap(cleanEmail, storedPhone);
  saveLocalUsers([newLocalUser, ...localUsers.filter((u) => u.phone !== storedPhone && u.phone !== cleanEmail)]);
  return { ok: true, user: newLocalUser, serverConnected };
}

// 9. Telegram VIP subscribers management (table: telegram_subscribers_all)
export interface TelegramSubscriber {
  chat_id: string | number;
  telegram_chat_id?: string | number | null;
  username?: string | null;
  first_name?: string | null;
  is_vip: boolean;
  vip_until?: string | null;
  is_admin?: boolean;
  created_at?: string;
}

export function isTelegramVipExpired(sub: Partial<TelegramSubscriber> | null | undefined, nowMs = Date.now()): boolean {
  if (!sub || typeof sub !== 'object') return false;
  if (sub.is_admin) return false;
  if (!sub.vip_until) return false;
  const ts = new Date(sub.vip_until).getTime();
  if (Number.isNaN(ts)) return false;
  return ts <= nowMs;
}

/**
 * STRICT Telegram signal eligibility rule:
 * - Admin always receives signals unlimited.
 * - Everyone else MUST have is_vip === true AND vip_until > now().
 */
export function isTelegramVipActive(sub: Partial<TelegramSubscriber> | null | undefined, nowMs = Date.now()): boolean {
  if (!sub || typeof sub !== 'object') return false;
  if (sub.is_admin) return true;
  if (!sub.is_vip) return false;
  if (!sub.vip_until) return false;
  const ts = new Date(sub.vip_until).getTime();
  if (Number.isNaN(ts)) return false;
  return ts > nowMs;
}

export async function fetchTelegramSubscribers(): Promise<{
  subscribers: TelegramSubscriber[];
  serverConnected: boolean;
  hasVipUntilColumn: boolean;
  error?: string;
}> {
  if (!supabase) {
    return {
      subscribers: [],
      serverConnected: false,
      hasVipUntilColumn: true,
      error: 'Supabase ulanmagan',
    };
  }
  try {
    let queryRes = await supabase
      .from('telegram_subscribers_all')
      .select('*')
      .order('created_at', { ascending: false });

    // Fallback if created_at column does not exist or ordering fails
    if (queryRes.error && /created_at|column|order/i.test(queryRes.error.message || '')) {
      queryRes = await supabase.from('telegram_subscribers_all').select('*');
    }

    const { data, error } = queryRes;

    if (error) {
      return {
        subscribers: [],
        serverConnected: false,
        hasVipUntilColumn: true,
        error: error.message || "telegram_subscribers_all so'rovida xato",
      };
    }

    const rows = Array.isArray(data) ? data.filter((r) => r && typeof r === 'object') : [];
    const hasVipUntilColumn =
      rows.length === 0 || Object.prototype.hasOwnProperty.call(rows[0], 'vip_until');

    const mapped: TelegramSubscriber[] = rows.map((row: any, idx: number) => ({
      chat_id: row?.chat_id ?? row?.telegram_chat_id ?? `unknown-${idx}`,
      telegram_chat_id: row?.telegram_chat_id ?? row?.chat_id ?? null,
      username: row?.username ?? null,
      first_name: row?.first_name ?? null,
      is_vip: Boolean(row?.is_vip),
      vip_until: row?.vip_until ?? null,
      is_admin: Boolean(row?.is_admin),
      created_at: row?.created_at ? String(row.created_at) : '',
    }));
    return { subscribers: mapped, serverConnected: true, hasVipUntilColumn };
  } catch (err: any) {
    return {
      subscribers: [],
      serverConnected: false,
      hasVipUntilColumn: true,
      error: err?.message ? String(err.message) : 'Tarmoq xatosi',
    };
  }
}

export async function updateTelegramSubscriberVip(
  chatId: string | number,
  isVip: boolean,
  days = 30
): Promise<{
  ok: boolean;
  serverConnected: boolean;
  vipUntil?: string | null;
  missingVipUntilColumn?: boolean;
  error?: string;
}> {
  if (!supabase) {
    return { ok: false, serverConnected: false, error: 'Supabase ulanmagan' };
  }
  const safeDays = Math.max(1, Math.round(Number(days) || 30));
  const vipUntil = isVip
    ? new Date(Date.now() + safeDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  try {
    const { error } = await supabase
      .from('telegram_subscribers_all')
      .update({ is_vip: Boolean(isVip), vip_until: vipUntil })
      .eq('chat_id', chatId);

    if (!error) {
      return { ok: true, serverConnected: true, vipUntil };
    }

    // Fallback if vip_until column has not been added to telegram_subscribers_all yet
    if (/vip_until|column/i.test(error.message || '')) {
      const { error: fallbackErr } = await supabase
        .from('telegram_subscribers_all')
        .update({ is_vip: Boolean(isVip) })
        .eq('chat_id', chatId);

      if (fallbackErr) {
        return { ok: false, serverConnected: false, error: fallbackErr.message };
      }
      return {
        ok: true,
        serverConnected: true,
        vipUntil,
        missingVipUntilColumn: true,
      };
    }

    return { ok: false, serverConnected: false, error: error.message };
  } catch (err: any) {
    return {
      ok: false,
      serverConnected: false,
      error: err?.message ? String(err.message) : 'Tarmoq xatosi',
    };
  }
}

export async function syncTelegramSubscriberVipByUsername(
  telegramUsername: string | null | undefined,
  isVip: boolean,
  days = 30
): Promise<{ ok: boolean; matched: number; error?: string }> {
  if (!supabase) return { ok: false, matched: 0, error: 'Supabase ulanmagan' };
  const cleanHandle = String(telegramUsername || '')
    .trim()
    .replace(/^https?:\/\/t\.me\//i, '')
    .replace(/^@+/, '')
    .split(/[/?#]/)[0]
    .trim();

  if (!cleanHandle) return { ok: true, matched: 0 };

  const safeDays = Math.max(1, Math.round(Number(days) || 30));
  const vipUntil = isVip
    ? new Date(Date.now() + safeDays * 24 * 60 * 60 * 1000).toISOString()
    : null;

  try {
    const { data, error } = await supabase
      .from('telegram_subscribers_all')
      .update({ is_vip: Boolean(isVip), vip_until: vipUntil })
      .ilike('username', cleanHandle)
      .select('chat_id');

    if (error) {
      return { ok: false, matched: 0, error: error.message };
    }
    return { ok: true, matched: Array.isArray(data) ? data.length : 0 };
  } catch (err: any) {
    return {
      ok: false,
      matched: 0,
      error: err?.message ? String(err.message) : 'Tarmoq xatosi',
    };
  }
}

export interface TelegramSendItemResult {
  chat_id: string;
  username: string | null;
  ok: boolean;
  status: number;
  description?: string;
  message_id?: number;
}

export interface TelegramSendLog {
  senderVersion: string;
  lastSendTime: string | null;
  source: 'test' | 'razgon' | 'warning' | null;
  total: number;
  vipEligible: number;
  sent: number;
  failed: number;
  blocked: number;
  blockedChatIds: string[];
  telegramResponse: string | null;
}

export interface AutoSenderStatus {
  enabled: boolean;
  lastCheckTime: string | null;
  lastSignalTime: string | null;
  lastSignalId: string | null;
  lastSignalDirection: 'BUY' | 'SELL' | null;
  lastPrice: number | null;
  lastMove5m: number | null;
  sent: number;
  blocked: number;
  note: string;
  senderVersion: string;
}

export interface TelegramBotStatusResult {
  configured: boolean;
  source: 'env' | 'runtime' | 'none';
  botUsername?: string;
  senderVersion?: string;
  lastSendLog?: TelegramSendLog;
  autoSender?: AutoSenderStatus;
  error?: string;
}

export async function getTelegramBotStatus(): Promise<TelegramBotStatusResult> {
  try {
    const res = await fetch('/api/telegram/status', {
      headers: { Accept: 'application/json' },
    });
    const parsed = await res.json().catch(() => null);
    if (!res.ok || !parsed) {
      return {
        configured: false,
        source: 'none',
        error: parsed?.error || `HTTP ${res.status}`,
      };
    }
    return {
      configured: Boolean(parsed.configured),
      source: parsed.source === 'env' || parsed.source === 'runtime' ? parsed.source : 'none',
      botUsername: typeof parsed.botUsername === 'string' ? parsed.botUsername : undefined,
      senderVersion: typeof parsed.senderVersion === 'string' ? parsed.senderVersion : 'VIP-ONLY v2',
      lastSendLog: parsed.lastSendLog && typeof parsed.lastSendLog === 'object' ? parsed.lastSendLog : undefined,
      autoSender: parsed.autoSender && typeof parsed.autoSender === 'object' ? parsed.autoSender : undefined,
      error: typeof parsed.error === 'string' ? parsed.error : undefined,
    };
  } catch (err: any) {
    return {
      configured: false,
      source: 'none',
      error: err?.message ? String(err.message) : 'Server ulanmadi',
    };
  }
}

export async function updateAutoRazgonSender(params: {
  enabled?: boolean;
  checkNow?: boolean;
}): Promise<{ ok: boolean; autoSender?: AutoSenderStatus; lastSendLog?: TelegramSendLog; error?: string }> {
  try {
    const res = await fetch('/api/telegram/auto-sender', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const parsed = await res.json().catch(() => null);
    if (!res.ok || parsed?.ok !== true) {
      return { ok: false, error: parsed?.error || `HTTP ${res.status}` };
    }
    return {
      ok: true,
      autoSender: parsed.autoSender && typeof parsed.autoSender === 'object' ? parsed.autoSender : undefined,
      lastSendLog: parsed.lastSendLog && typeof parsed.lastSendLog === 'object' ? parsed.lastSendLog : undefined,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message ? String(err.message) : 'Server ulanmadi' };
  }
}

export async function saveTelegramBotToken(token: string): Promise<{
  ok: boolean;
  configured: boolean;
  botUsername?: string;
  senderVersion?: string;
  lastSendLog?: TelegramSendLog;
  autoSender?: AutoSenderStatus;
  error?: string;
}> {
  try {
    const res = await fetch('/api/telegram/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: token.trim() }),
    });
    const parsed = await res.json().catch(() => null);
    if (!res.ok || parsed?.ok !== true) {
      return {
        ok: false,
        configured: false,
        error: parsed?.error || `HTTP ${res.status}`,
      };
    }
    return {
      ok: true,
      configured: true,
      botUsername: typeof parsed?.botUsername === 'string' ? parsed.botUsername : undefined,
      senderVersion: typeof parsed?.senderVersion === 'string' ? parsed.senderVersion : 'VIP-ONLY v2',
      lastSendLog: parsed?.lastSendLog && typeof parsed.lastSendLog === 'object' ? parsed.lastSendLog : undefined,
      autoSender: parsed?.autoSender && typeof parsed.autoSender === 'object' ? parsed.autoSender : undefined,
    };
  } catch (err: any) {
    return {
      ok: false,
      configured: false,
      error: err?.message ? String(err.message) : 'Server ulanmadi',
    };
  }
}

/**
 * SINGLE client helper for ALL Telegram signals (both Test button and real RAZGON).
 * Always delegates to server /api/telegram/send (VIP-ONLY v2).
 */
export async function sendTelegramSignalVipOnly(
  message: string,
  source: 'test' | 'razgon' | 'warning' = 'razgon'
): Promise<{
  ok: boolean;
  missingToken?: boolean;
  senderVersion?: string;
  lastSendTime?: string;
  lastSendLog?: TelegramSendLog;
  total: number;
  vipEligible: number;
  blocked: number;
  sent: number;
  failed?: number;
  telegramResponse?: string;
  results?: TelegramSendItemResult[];
  error?: string;
}> {
  const fetchRes = await fetchTelegramSubscribers();
  const subs = fetchRes.subscribers;
  const nowMs = Date.now();
  const fallbackTotal = subs.length;
  const fallbackVipEligible = subs.filter((s) => isTelegramVipActive(s, nowMs)).length;
  const fallbackBlocked = Math.max(0, fallbackTotal - fallbackVipEligible);

  try {
    const res = await fetch('/api/telegram/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message,
        source,
        test: source === 'test',
      }),
    });

    const raw = await res.text();
    let parsed: any = null;
    try {
      parsed = raw ? JSON.parse(raw) : null;
    } catch {
      parsed = null;
    }

    const total = typeof parsed?.total === 'number' ? parsed.total : fallbackTotal;
    const vipEligible =
      typeof parsed?.vipEligible === 'number' ? parsed.vipEligible : fallbackVipEligible;
    const blocked = typeof parsed?.blocked === 'number' ? parsed.blocked : fallbackBlocked;
    const sent = typeof parsed?.sent === 'number' ? parsed.sent : 0;
    const failed = typeof parsed?.failed === 'number' ? parsed.failed : 0;
    const results: TelegramSendItemResult[] = Array.isArray(parsed?.results) ? parsed.results : [];
    const senderVersion =
      typeof parsed?.senderVersion === 'string' ? parsed.senderVersion : 'VIP-ONLY v2';
    const lastSendTime =
      typeof parsed?.lastSendTime === 'string' ? parsed.lastSendTime : new Date().toISOString();
    const lastSendLog: TelegramSendLog | undefined =
      parsed?.lastSendLog && typeof parsed.lastSendLog === 'object' ? parsed.lastSendLog : undefined;

    if (!res.ok || parsed?.ok !== true) {
      const exactError =
        (typeof parsed?.telegramResponse === 'string' && parsed.telegramResponse) ||
        (typeof parsed?.error === 'string' && parsed.error) ||
        raw.trim() ||
        `HTTP ${res.status}`;
      return {
        ok: false,
        missingToken: Boolean(parsed?.missingToken),
        senderVersion,
        lastSendTime,
        lastSendLog,
        total,
        vipEligible,
        blocked,
        sent,
        failed,
        telegramResponse: exactError,
        results,
        error: exactError,
      };
    }

    return {
      ok: true,
      senderVersion,
      lastSendTime,
      lastSendLog,
      total,
      vipEligible,
      blocked,
      sent,
      failed,
      telegramResponse:
        typeof parsed?.telegramResponse === 'string' ? parsed.telegramResponse : 'ok=true',
      results,
    };
  } catch (err: any) {
    const exactError = err?.message ? String(err.message) : 'Tarmoq xatosi';
    return {
      ok: false,
      senderVersion: 'VIP-ONLY v2',
      lastSendTime: new Date().toISOString(),
      total: fallbackTotal,
      vipEligible: fallbackVipEligible,
      blocked: fallbackBlocked,
      sent: 0,
      failed: fallbackVipEligible,
      telegramResponse: exactError,
      results: [],
      error: exactError,
    };
  }
}

export async function sendTestSignalToVipOnly() {
  const testMessage = [
    '🧪 TEST RAZGON SIGNAL (FOREX GENIUS UZ)',
    'Bu sinov xabari faqat faol VIP va Admin foydalanuvchilarga yuborildi.',
  ].join('\n');
  return sendTelegramSignalVipOnly(testMessage, 'test');
}

export async function sendRazgonSignalToVipOnly(message: string) {
  return sendTelegramSignalVipOnly(message, 'razgon');
}



