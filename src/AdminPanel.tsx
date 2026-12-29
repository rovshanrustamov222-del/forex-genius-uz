import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  LayoutDashboard,
  Users,
  DollarSign,
  Bot,
  Megaphone,
  Activity,
  Settings,
  Search,
  Crown,
  Ban,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Shield,
  Save,
  Send,
  Wrench,
  Lock,
  Phone,
  CreditCard,
  X,
} from 'lucide-react';
import {
  AppUser,
  AppSettings,
  StoredSignal,
  RazgonAlertRecord,
  BroadcastMessage,
  TelegramSubscriber,
  TelegramBotStatusResult,
  TelegramSendItemResult,
  fetchUsers,
  updateUserVip,
  toggleBlockUser,
  deleteUser,
  saveSettings,
  fetchAllSignals,
  deleteSignal,
  fetchVipPayments,
  deleteForexAlert,
  updateAdminPassword,
  fetchTelegramSubscribers,
  updateTelegramSubscriberVip,
  syncTelegramSubscriberVipByUsername,
  getTelegramBotStatus,
  saveTelegramBotToken,
  updateAutoRazgonSender,
  sendTestSignalToVipOnly,
  isTelegramVipActive,
  isTelegramVipExpired,
  isEffectiveVip,
  formatPhoneDisplay,
} from './supabaseClient';

type AdminSection =
  | 'menu'
  | 'dashboard'
  | 'payments'
  | 'telegram_vip'
  | 'users'
  | 'prices'
  | 'robot'
  | 'broadcast'
  | 'signals'
  | 'settings';

interface AdminPanelProps {
  onBack: () => void;
  serverConnected: boolean;
  onServerStatusChange: (connected: boolean) => void;
  settings: AppSettings;
  onSettingsUpdated: (next: AppSettings) => void;
  robotSignals: any[];
  historyList: any[];
  strategyOptions: string[];
}

function parseNumericPrice(raw: string): number {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  const val = parseInt(digits, 10);
  return Number.isFinite(val) ? val : 0;
}

function formatCardInput4x4(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatMoneyUzs(value: number): string {
  return value.toLocaleString('uz-UZ').replace(/,/g, ' ') + " so'm";
}

function formatShortDate(iso?: string | null): string {
  if (!iso) return '---';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.toLocaleDateString('uz-UZ', { year: 'numeric', month: '2-digit', day: '2-digit' });
  } catch {
    return String(iso).slice(0, 10);
  }
}

function formatSafeDateTime(iso?: string | null, fallback = '---'): string {
  if (!iso) return fallback;
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso);
    return d.toLocaleString('uz-UZ');
  } catch {
    return String(iso);
  }
}

function formatSafeNumber(val: unknown, decimals = 2): string {
  const n = Number(val);
  return Number.isFinite(n) ? n.toFixed(decimals) : '0.00';
}

class TelegramSectionErrorBoundary extends React.Component<
  { children: React.ReactNode; onRetry: () => void },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode; onRetry: () => void }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || "Noma'lum xato" };
  }
  componentDidCatch(error: Error) {
    console.error('Telegram VIP render error:', error);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-zinc-950 border border-red-500/50 rounded-3xl p-4 space-y-3 text-xs text-red-200">
          <div className="font-extrabold flex items-center gap-2 text-red-300">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Telegram VIP bo&apos;limida xatolik yuz berdi</span>
          </div>
          <p className="font-mono text-[11px] break-all text-zinc-300">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, message: '' });
              this.props.onRetry();
            }}
            className="px-3.5 py-2 rounded-xl bg-amber-500 text-black font-black text-xs"
          >
            Qayta yuklash
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function isSameDay(iso?: string): boolean {
  if (!iso) return false;
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) {
      const todayPrefix = new Date().toISOString().slice(0, 10);
      return String(iso).startsWith(todayPrefix);
    }
    return d.toDateString() === new Date().toDateString();
  } catch {
    return false;
  }
}

export default function AdminPanel({
  onBack,
  serverConnected,
  onServerStatusChange,
  settings,
  onSettingsUpdated,
  robotSignals,
  historyList,
  strategyOptions,
}: AdminPanelProps) {
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [users, setUsers] = useState<AppUser[]>([]);
  const [signals, setSignals] = useState<StoredSignal[]>([]);
  const [payments, setPayments] = useState<RazgonAlertRecord[]>([]);
  const [telegramSubscribers, setTelegramSubscribers] = useState<TelegramSubscriber[]>([]);
  const [hasVipUntilColumn, setHasVipUntilColumn] = useState(true);
  const [loadingTelegram, setLoadingTelegram] = useState(false);
  const [telegramError, setTelegramError] = useState<string | null>(null);
  const [togglingChatId, setTogglingChatId] = useState<string | number | null>(null);
  const [togglingAutoSender, setTogglingAutoSender] = useState(false);
  const [sendingTestSignal, setSendingTestSignal] = useState(false);
  const [botStatus, setBotStatus] = useState<TelegramBotStatusResult | null>(null);
  const [botTokenInput, setBotTokenInput] = useState('');
  const [savingBotToken, setSavingBotToken] = useState(false);
  const [showTokenEditor, setShowTokenEditor] = useState(false);
  const [testSignalResult, setTestSignalResult] = useState<{
    ok: boolean;
    missingToken?: boolean;
    total: number;
    vipEligible: number;
    sent: number;
    failed?: number;
    blocked: number;
    telegramResponse?: string;
    results?: TelegramSendItemResult[];
    error?: string;
  } | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Narxlar form
  const [vip1Oy, setVip1Oy] = useState(settings.vip_1oy);
  const [vip3Oy, setVip3Oy] = useState(settings.vip_3oy);
  const [vip1Yil, setVip1Yil] = useState(settings.vip_1yil);
  const [freeLimit, setFreeLimit] = useState(String(settings.free_limit));

  // Robot form
  const [robotGlobalActive, setRobotGlobalActive] = useState(settings.robot_global_active);
  const [robotNameInput, setRobotNameInput] = useState(settings.robot_name);
  const [defaultStrategy, setDefaultStrategy] = useState(settings.robot_default_strategy);
  const [defaultInterval, setDefaultInterval] = useState(settings.robot_default_interval);

  // Broadcast form
  const [bcTitle, setBcTitle] = useState(settings.broadcast?.title || '');
  const [bcText, setBcText] = useState(settings.broadcast?.text || '');
  const [bcAudience, setBcAudience] = useState<'Hammaga' | 'VIP' | 'FREE'>(
    settings.broadcast?.audience || 'Hammaga'
  );

  // Settings form
  const [newAdminPass, setNewAdminPass] = useState('');
  const [confirmAdminPass, setConfirmAdminPass] = useState('');
  const [supportPhoneInput, setSupportPhoneInput] = useState(settings.support_phone);
  const [cardNumberInput, setCardNumberInput] = useState(() =>
    formatCardInput4x4(settings.card_number || '')
  );
  const [cardOwnerInput, setCardOwnerInput] = useState(settings.card_owner || '');
  const [paymentTelegramInput, setPaymentTelegramInput] = useState(
    settings.telegram_username || settings.payment_telegram || '@Misterio9193'
  );
  const [telegramVerification, setTelegramVerification] = useState<boolean>(
    settings.telegram_verification !== undefined ? Boolean(settings.telegram_verification) : true
  );
  const [maintenanceMode, setMaintenanceMode] = useState(settings.maintenance);

  useEffect(() => {
    setVip1Oy(settings.vip_1oy);
    setVip3Oy(settings.vip_3oy);
    setVip1Yil(settings.vip_1yil);
    setFreeLimit(String(settings.free_limit));
    setRobotGlobalActive(settings.robot_global_active);
    setRobotNameInput(settings.robot_name);
    setDefaultStrategy(settings.robot_default_strategy);
    setDefaultInterval(settings.robot_default_interval);
    setSupportPhoneInput(settings.support_phone);
    setCardNumberInput(formatCardInput4x4(settings.card_number || ''));
    setCardOwnerInput(settings.card_owner || '');
    setPaymentTelegramInput(
      settings.telegram_username || settings.payment_telegram || '@Misterio9193'
    );
    setTelegramVerification(
      settings.telegram_verification !== undefined ? Boolean(settings.telegram_verification) : true
    );
    setMaintenanceMode(settings.maintenance);
  }, [settings]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => {
      setFeedback((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  };

  const loadTelegramSubscribers = async () => {
    setLoadingTelegram(true);
    try {
      const res = await fetchTelegramSubscribers();
      if (!res.error) {
        setTelegramSubscribers(Array.isArray(res.subscribers) ? res.subscribers : []);
        setHasVipUntilColumn(res.hasVipUntilColumn);
        setTelegramError(null);
        onServerStatusChange(res.serverConnected || serverConnected);
      } else {
        setTelegramSubscribers([]);
        setTelegramError(res.error);
        showToast('error', `Telegram obunachilarni yuklab bo'lmadi: ${res.error}`);
      }
    } catch (err: any) {
      const msg = err?.message ? String(err.message) : 'Tarmoq xatosi';
      setTelegramSubscribers([]);
      setTelegramError(msg);
      showToast('error', `Telegram obunachilarni yuklab bo'lmadi: ${msg}`);
    } finally {
      setLoadingTelegram(false);
    }
  };

  const loadAllAdminData = async () => {
    setLoadingData(true);
    try {
      const [usersRes, sigRes, payRes, tgRes] = await Promise.all([
        fetchUsers(),
        fetchAllSignals(),
        fetchVipPayments(),
        fetchTelegramSubscribers(),
      ]);
      setUsers(Array.isArray(usersRes.users) ? usersRes.users : []);
      setSignals(Array.isArray(sigRes.signals) ? sigRes.signals : []);
      setPayments(Array.isArray(payRes.payments) ? payRes.payments : []);
      if (!tgRes.error) {
        setTelegramSubscribers(Array.isArray(tgRes.subscribers) ? tgRes.subscribers : []);
        setHasVipUntilColumn(tgRes.hasVipUntilColumn);
        setTelegramError(null);
      } else {
        setTelegramSubscribers([]);
        setTelegramError(tgRes.error);
      }
      onServerStatusChange(
        usersRes.serverConnected ||
          sigRes.serverConnected ||
          payRes.serverConnected ||
          tgRes.serverConnected
      );
    } catch (err: any) {
      setTelegramError(err?.message ? String(err.message) : "Ma'lumotlarni yuklab bo'lmadi");
    } finally {
      setLoadingData(false);
    }
  };

  const loadBotStatus = async () => {
    try {
      const status = await getTelegramBotStatus();
      setBotStatus(status);
      if (!status.configured) {
        setShowTokenEditor(true);
      }
    } catch (err: any) {
      setBotStatus({
        configured: false,
        source: 'none',
        senderVersion: 'VIP-ONLY v2',
        error: err?.message ? String(err.message) : 'Server ulanmadi',
      });
    }
  };

  useEffect(() => {
    loadAllAdminData();
    loadBotStatus();
  }, []);

  useEffect(() => {
    if (section === 'telegram_vip') {
      loadTelegramSubscribers();
      loadBotStatus();
    }
  }, [section]);

  const stats = useMemo(() => {
    const totalUsers = users.length;
    const vipUsers = users.filter((u) => isEffectiveVip(u)).length;
    const freeUsers = Math.max(0, totalUsers - vipUsers);

    const analysesTodayFromUsers = users.reduce((sum, u) => sum + (Number(u.analyses_today) || 0), 0);
    const analysesTodayFromHistory = historyList.filter((h) => isSameDay(h?.date)).length;
    const analysesToday = Math.max(analysesTodayFromUsers, analysesTodayFromHistory);

    const robotTodayFromFeed = robotSignals.filter((s) => isSameDay(s?.time) || !s?.time).length;
    const robotTodayFromServer = signals.filter(
      (s) => isSameDay(s?.created_at) && String(s?.source || '').toLowerCase().includes('robot')
    ).length;
    const robotSignalsToday = Math.max(robotTodayFromFeed, robotTodayFromServer);

    const monthlyUnit = parseNumericPrice(settings.vip_1oy) || 99000;
    const payingVipCount = users.filter((u) => !u.is_admin && isEffectiveVip(u)).length;
    const monthlyRevenue = payingVipCount * monthlyUnit;

    // 7-day signal activity bars from real signals + history
    const days: Array<{ label: string; count: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toDateString();
      const label = d.toLocaleDateString('uz-UZ', { weekday: 'short' }).slice(0, 2);
      const count =
        signals.filter((s) => s.created_at && new Date(s.created_at).toDateString() === key).length +
        historyList.filter((h) => h.date && new Date(h.date).toDateString() === key).length;
      days.push({ label, count });
    }
    const maxDay = Math.max(1, ...days.map((d) => d.count));

    return {
      totalUsers,
      vipUsers,
      freeUsers,
      analysesToday,
      robotSignalsToday,
      monthlyRevenue,
      pendingPayments: payments.length,
      days,
      maxDay,
    };
  }, [users, signals, payments, historyList, robotSignals, settings.vip_1oy]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.name || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const handleSetVip = async (phone: string, days: number | null) => {
    setSaving(true);
    try {
      const res = await updateUserVip(phone, days);
      onServerStatusChange(res.serverConnected || serverConnected);
      const isVip = days !== null && days > 0;
      const vipDays = isVip ? days : 30;
      const targetUser = users.find((u) => u.phone === phone);

      if (targetUser?.telegram) {
        await syncTelegramSubscriberVipByUsername(targetUser.telegram, isVip, vipDays);
        await loadTelegramSubscribers();
      }

      setUsers((prev) =>
        prev.map((u) => {
          if (u.phone !== phone) return u;
          return {
            ...u,
            is_vip: isVip,
            vip_until: isVip ? new Date(Date.now() + vipDays * 86400000).toISOString() : null,
          };
        })
      );
      showToast(
        'success',
        days ? `${formatPhoneDisplay(phone)} ga ${days} kunlik VIP berildi` : `${formatPhoneDisplay(phone)} dan VIP olindi`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBlock = async (user: AppUser) => {
    setSaving(true);
    try {
      const nextBlocked = !user.is_blocked;
      const res = await toggleBlockUser(user.phone, nextBlocked);
      onServerStatusChange(res.serverConnected || serverConnected);
      setUsers((prev) =>
        prev.map((u) => (u.phone === user.phone ? { ...u, is_blocked: nextBlocked } : u))
      );
      showToast(
        'success',
        nextBlocked
          ? `${formatPhoneDisplay(user.phone)} bloklandi`
          : `${formatPhoneDisplay(user.phone)} blokdan chiqarildi`
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUser = async (phone: string) => {
    setSaving(true);
    try {
      const res = await deleteUser(phone);
      onServerStatusChange(res.serverConnected || serverConnected);
      setUsers((prev) => prev.filter((u) => u.phone !== phone));
      showToast('success', `${formatPhoneDisplay(phone)} o'chirildi`);
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrices = async () => {
    setSaving(true);
    try {
      const limitNum = Math.max(1, parseInt(freeLimit, 10) || 3);
      const res = await saveSettings({
        vip_1oy: vip1Oy.trim() || "99,000 so'm",
        vip_3oy: vip3Oy.trim() || "249,000 so'm",
        vip_1yil: vip1Yil.trim() || "799,000 so'm",
        free_limit: limitNum,
      });
      onSettingsUpdated(res.settings);
      onServerStatusChange(res.serverConnected);
      showToast('success', 'Narxlar va bepul limit saqlandi');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRobot = async () => {
    setSaving(true);
    try {
      const res = await saveSettings({
        robot_global_active: robotGlobalActive,
        robot_name: robotNameInput.trim() || 'GENIUS ROBOT PRO',
        robot_default_strategy: defaultStrategy,
        robot_default_interval: defaultInterval,
      });
      onSettingsUpdated(res.settings);
      onServerStatusChange(res.serverConnected);
      showToast('success', 'Robot sozlamalari saqlandi');
    } finally {
      setSaving(false);
    }
  };

  const handleSendBroadcast = async () => {
    if (!bcTitle.trim() && !bcText.trim()) {
      showToast('error', 'Sarlavha yoki xabar matnini kiriting');
      return;
    }
    setSaving(true);
    try {
      const msg: BroadcastMessage = {
        id: Date.now(),
        title: bcTitle.trim() || 'Bildirishnoma',
        text: bcText.trim(),
        audience: bcAudience,
        createdAt: new Date().toISOString(),
      };
      const res = await saveSettings({ broadcast: msg });
      onSettingsUpdated(res.settings);
      onServerStatusChange(res.serverConnected);
      showToast('success', `Xabar "${bcAudience}" ga yuborildi`);
    } finally {
      setSaving(false);
    }
  };

  const handleClearBroadcast = async () => {
    setSaving(true);
    try {
      const res = await saveSettings({ broadcast: null });
      onSettingsUpdated(res.settings);
      onServerStatusChange(res.serverConnected);
      setBcTitle('');
      setBcText('');
      showToast('success', 'Banner xabari olib tashlandi');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSignal = async (id: string | number | undefined) => {
    if (id === undefined) return;
    setSaving(true);
    try {
      const res = await deleteSignal(id);
      onServerStatusChange(res.serverConnected || serverConnected);
      setSignals((prev) => prev.filter((s) => String(s.id) !== String(id)));
      showToast('success', "Signal o'chirildi");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSystemSettings = async () => {
    const trimmedPass = newAdminPass.trim();
    const trimmedConfirm = confirmAdminPass.trim();
    if (trimmedPass || trimmedConfirm) {
      if (trimmedPass.length < 4) {
        showToast('error', "Xato: Yangi parol kamida 4 ta belgidan iborat bo'lsin");
        return;
      }
      if (trimmedPass !== trimmedConfirm) {
        showToast('error', 'Xato: Parollar bir-biriga mos emas');
        return;
      }
    }

    const formattedCard = formatCardInput4x4(cardNumberInput);
    const cleanedOwner = cardOwnerInput.trim();
    const cleanedTelegram = paymentTelegramInput.trim() || '@Misterio9193';

    setSaving(true);
    try {
      let connected = serverConnected;
      if (trimmedPass) {
        const pwRes = await updateAdminPassword(trimmedPass);
        connected = pwRes.serverConnected || connected;
        setNewAdminPass('');
        setConfirmAdminPass('');
      }
      const res = await saveSettings({
        support_phone: supportPhoneInput.trim() || '+998 94 170 91 93',
        card_number: formattedCard,
        card_owner: cleanedOwner,
        payment_telegram: cleanedTelegram,
        telegram_username: cleanedTelegram,
        telegram_verification: telegramVerification,
        maintenance: maintenanceMode,
      });
      onSettingsUpdated(res.settings);
      onServerStatusChange(res.serverConnected || connected);
      if (res.error) {
        showToast('error', `Xato: ${res.error}`);
      } else {
        showToast('success', 'Saqlandi ✅');
      }
    } catch (err: any) {
      showToast('error', `Xato: ${err?.message ? String(err.message) : "Saqlab bo'lmadi"}`);
    } finally {
      setSaving(false);
    }
  };

  const getTariffDays = (tarif: string): number => {
    const t = String(tarif || '').toLowerCase();
    if (t.includes('yil') || t.includes('12')) return 365;
    if (t.includes('3')) return 90;
    return 30;
  };

  const handleApprovePayment = async (req: RazgonAlertRecord) => {
    setSaving(true);
    try {
      const days = getTariffDays(req.pair);
      const vipRes = await updateUserVip(req.phone, days);
      const matchedUser = users.find((u) => u.phone === req.phone);
      const tgHandle = req.telegram || matchedUser?.telegram || '';
      if (tgHandle) {
        await syncTelegramSubscriberVipByUsername(tgHandle, true, days);
        await loadTelegramSubscribers();
      }
      const delRes = req.id !== undefined ? await deleteForexAlert(req.id) : { ok: true, serverConnected: false };
      onServerStatusChange(vipRes.serverConnected || delRes.serverConnected || serverConnected);
      setPayments((prev) => prev.filter((p) => String(p.id) !== String(req.id)));
      setUsers((prev) =>
        prev.map((u) =>
          u.phone === req.phone
            ? {
                ...u,
                is_vip: true,
                vip_until: new Date(Date.now() + days * 86400000).toISOString(),
              }
            : u
        )
      );
      showToast('success', `${formatPhoneDisplay(req.phone)} uchun ${req.pair} VIP ochildi!`);
    } finally {
      setSaving(false);
    }
  };

  const handleRejectPayment = async (id: string | number | undefined) => {
    if (id === undefined) return;
    setSaving(true);
    try {
      const res = await deleteForexAlert(id);
      onServerStatusChange(res.serverConnected || serverConnected);
      setPayments((prev) => prev.filter((p) => String(p.id) !== String(id)));
      showToast('success', "To'lov so'rovi rad etildi");
    } finally {
      setSaving(false);
    }
  };

  const handleSetTelegramVip = async (sub: TelegramSubscriber, isVip: boolean, days = 30) => {
    setTogglingChatId(sub.chat_id);
    try {
      const res = await updateTelegramSubscriberVip(sub.chat_id, isVip, days);
      if (!res.ok) {
        showToast('error', res.error || "Holatni yangilab bo'lmadi");
        return;
      }
      if (res.missingVipUntilColumn) {
        setHasVipUntilColumn(false);
      }
      await loadTelegramSubscribers();
      showToast(
        res.missingVipUntilColumn ? 'error' : 'success',
        res.missingVipUntilColumn
          ? `is_vip yangilandi, lekin jadvalda vip_until ustuni yo'q!`
          : isVip
          ? `${sub.first_name || sub.chat_id} ga ${days} kunlik Telegram VIP berildi`
          : `${sub.first_name || sub.chat_id} Telegram VIP dan olindi`
      );
    } finally {
      setTogglingChatId(null);
    }
  };

  const handleToggleAutoSender = async () => {
    const nextEnabled = !(botStatus?.autoSender?.enabled ?? true);
    setTogglingAutoSender(true);
    try {
      const res = await updateAutoRazgonSender({ enabled: nextEnabled });
      if (res.ok && res.autoSender) {
        setBotStatus((prev) => ({
          configured: Boolean(prev?.configured),
          source: prev?.source || 'none',
          botUsername: prev?.botUsername,
          senderVersion: prev?.senderVersion || 'VIP-ONLY v2',
          lastSendLog: res.lastSendLog || prev?.lastSendLog,
          autoSender: res.autoSender,
          error: prev?.error,
        }));
        showToast(
          'success',
          nextEnabled ? 'Avtomatik sender: ON' : 'Avtomatik sender: OFF'
        );
      } else {
        showToast('error', res.error || "O'zgartirib bo'lmadi");
      }
    } finally {
      setTogglingAutoSender(false);
    }
  };

  const handleSaveBotToken = async () => {
    const cleaned = botTokenInput.trim();
    if (!cleaned) {
      showToast('error', "Bot token yo'q — tokenni kiriting");
      return;
    }
    setSavingBotToken(true);
    try {
      const res = await saveTelegramBotToken(cleaned);
      if (res.ok && res.configured) {
        setBotStatus({
          configured: true,
          source: 'runtime',
          botUsername: res.botUsername,
          senderVersion: res.senderVersion || 'VIP-ONLY v2',
          lastSendLog: res.lastSendLog,
          autoSender: res.autoSender,
        });
        setBotTokenInput('');
        setShowTokenEditor(false);
        showToast(
          'success',
          res.botUsername ? `Bot ulangan: @${res.botUsername}` : 'Bot token saqlandi ✅'
        );
      } else {
        showToast('error', res.error || 'Bot token xato');
      }
    } finally {
      setSavingBotToken(false);
    }
  };

  const handleSendTestSignal = async () => {
    setSendingTestSignal(true);
    try {
      const res = await sendTestSignalToVipOnly();
      setTestSignalResult(res);
      if (res.lastSendLog) {
        setBotStatus((prev) => ({
          configured: res.missingToken ? false : Boolean(prev?.configured),
          source: res.missingToken ? 'none' : prev?.source || 'none',
          botUsername: prev?.botUsername,
          senderVersion: res.senderVersion || 'VIP-ONLY v2',
          lastSendLog: res.lastSendLog,
          autoSender: prev?.autoSender,
          error: res.missingToken ? "Bot token yo'q" : prev?.error,
        }));
      }
      if (res.missingToken) {
        setBotStatus((prev) => ({
          configured: false,
          source: 'none',
          senderVersion: res.senderVersion || prev?.senderVersion || 'VIP-ONLY v2',
          lastSendLog: res.lastSendLog || prev?.lastSendLog,
          autoSender: prev?.autoSender,
          error: "Bot token yo'q",
        }));
        setShowTokenEditor(true);
        showToast('error', "Bot token yo'q");
      } else if (res.ok) {
        showToast(
          'success',
          `Telegram ok=true • VIP+Admin: ${res.sent} • Bloklangan: ${res.blocked}`
        );
      } else {
        showToast(
          'error',
          `Test xatolik (${res.vipEligible} VIP, ${res.blocked} bloklangan): ${res.telegramResponse || res.error || 'Server javob bermadi'}`
        );
      }
    } finally {
      setSendingTestSignal(false);
    }
  };

  const telegramStats = useMemo(() => {
    const nowMs = Date.now();
    const safeList = Array.isArray(telegramSubscribers) ? telegramSubscribers.filter(Boolean) : [];
    const total = safeList.length;
    const vipReceiving = safeList.filter((s) => isTelegramVipActive(s, nowMs)).length;
    const blocked = Math.max(0, total - vipReceiving);
    const expired = safeList.filter((s) => isTelegramVipExpired(s, nowMs)).length;
    return { total, vipReceiving, blocked, expired };
  }, [telegramSubscribers]);

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ReactNode }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-3.5 h-3.5" /> },
    { id: 'payments', label: `💰 To'lovlar${payments.length ? ` (${payments.length})` : ''}`, icon: <CreditCard className="w-3.5 h-3.5" /> },
    { id: 'telegram_vip', label: 'Telegram VIP', icon: <Send className="w-3.5 h-3.5" /> },
    { id: 'users', label: 'Foydalanuvchilar', icon: <Users className="w-3.5 h-3.5" /> },
    { id: 'prices', label: 'Narxlar', icon: <DollarSign className="w-3.5 h-3.5" /> },
    { id: 'robot', label: 'Robot', icon: <Bot className="w-3.5 h-3.5" /> },
    { id: 'broadcast', label: 'Xabar yuborish', icon: <Megaphone className="w-3.5 h-3.5" /> },
    { id: 'signals', label: 'Signallar', icon: <Activity className="w-3.5 h-3.5" /> },
    { id: 'settings', label: 'Sozlamalar', icon: <Settings className="w-3.5 h-3.5" /> },
  ];

  const handleHeaderBack = () => {
    if (section !== 'dashboard') {
      setSection('dashboard');
    } else {
      onBack();
    }
  };

  return (
    <div className="space-y-5 animate-fadeIn pb-32">
      {/* Top Header with Back Button */}
      <div className="bg-gradient-to-br from-zinc-900 via-purple-950/30 to-zinc-950 border border-amber-500/30 rounded-3xl p-4 shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={handleHeaderBack}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-amber-500/50 text-amber-400 text-xs font-bold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{section === 'dashboard' ? 'Profilga' : 'Orqaga'}</span>
          </button>

          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-black tracking-wider bg-gradient-to-r from-amber-200 via-amber-400 to-amber-500 bg-clip-text text-transparent">
              ADMIN PANEL
            </h2>
          </div>

          <button
            onClick={loadAllAdminData}
            disabled={loadingData}
            title="Yangilash"
            className="p-2 rounded-xl bg-zinc-950 border border-zinc-800 hover:border-amber-500/40 text-amber-400 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="mt-3 flex items-center justify-between text-[11px] px-1">
          <span
            className={`font-bold flex items-center gap-1.5 ${
              serverConnected ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                serverConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            ></span>
            {serverConnected ? 'Server: ulangan ●' : 'Server: ulanmagan'}
          </span>
          <button
            onClick={onBack}
            className="text-zinc-400 hover:text-amber-400 font-semibold transition-colors"
          >
            Ilovaga qaytish
          </button>
        </div>

        {/* 7 Admin Section Tabs */}
        <div className="mt-4 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
          {navItems.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setSection(item.id)}
                className={`shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold border transition-all ${
                  active
                    ? 'bg-gradient-to-r from-amber-500 to-amber-300 text-black border-amber-300 shadow-lg shadow-amber-500/20'
                    : 'bg-zinc-950/80 text-zinc-300 border-zinc-800 hover:border-amber-500/40'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Floating & Inline Feedback Toast */}
      {feedback && (
        <div
          className={`fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md flex items-center justify-between gap-2 px-4 py-3 rounded-2xl border text-xs font-bold shadow-2xl backdrop-blur-md ${
            feedback.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500/60 text-emerald-300'
              : 'bg-red-950/95 border-red-500/60 text-red-300'
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ================= 1. DASHBOARD ================= */}
      {section === 'dashboard' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4">
              <span className="text-[11px] text-zinc-400 font-semibold block">Jami foydalanuvchilar</span>
              <span className="text-2xl font-black text-white font-mono mt-1 block">{stats.totalUsers}</span>
            </div>
            <div className="bg-zinc-900/80 border border-amber-500/30 rounded-2xl p-4">
              <span className="text-[11px] text-amber-300/80 font-semibold block">VIP foydalanuvchilar</span>
              <span className="text-2xl font-black text-amber-400 font-mono mt-1 block">{stats.vipUsers}</span>
            </div>
            <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-4">
              <span className="text-[11px] text-zinc-400 font-semibold block">FREE foydalanuvchilar</span>
              <span className="text-2xl font-black text-zinc-200 font-mono mt-1 block">{stats.freeUsers}</span>
            </div>
            <div className="bg-zinc-900/80 border border-purple-500/30 rounded-2xl p-4">
              <span className="text-[11px] text-purple-300/90 font-semibold block">Bugungi tahlillar</span>
              <span className="text-2xl font-black text-purple-300 font-mono mt-1 block">{stats.analysesToday}</span>
            </div>
            <div className="bg-zinc-900/80 border border-emerald-500/30 rounded-2xl p-4">
              <span className="text-[11px] text-emerald-300/90 font-semibold block">Bugungi robot signallari</span>
              <span className="text-2xl font-black text-emerald-400 font-mono mt-1 block">{stats.robotSignalsToday}</span>
            </div>
            <div className="bg-gradient-to-br from-amber-500/15 to-zinc-950 border border-amber-500/40 rounded-2xl p-4">
              <span className="text-[11px] text-amber-200 font-semibold block">Oylik daromad</span>
              <span className="text-sm font-black text-amber-400 font-mono mt-2 block leading-tight">
                {formatMoneyUzs(stats.monthlyRevenue)}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSection('payments')}
              className="col-span-2 bg-gradient-to-r from-amber-500/20 via-purple-950/35 to-zinc-950 border border-amber-500/50 rounded-2xl p-4 flex items-center justify-between text-left hover:border-amber-400 transition-colors"
            >
              <div>
                <span className="text-[11px] text-amber-200 font-bold block">Kutilayotgan to'lovlar</span>
                <span className="text-xs text-zinc-400 block mt-0.5">Ko'rish va VIP ochish uchun bosing</span>
              </div>
              <span className="text-3xl font-black text-amber-400 font-mono">{stats.pendingPayments}</span>
            </button>

            <button
              type="button"
              onClick={() => setSection('telegram_vip')}
              className="col-span-2 bg-zinc-900/90 border border-sky-500/35 hover:border-amber-400/50 rounded-2xl p-4 text-left space-y-2.5 transition-colors"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-sky-300 font-extrabold flex items-center gap-1.5">
                  <Send className="w-3.5 h-3.5" /> Telegram Bot (@forexgeniusuz_bot)
                </span>
                <span className="text-[10px] text-amber-400 font-bold">Boshqarish →</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2">
                  <span className="text-[10px] text-zinc-400 block">Jami bot</span>
                  <span className="text-lg font-black text-white font-mono">{telegramStats.total}</span>
                </div>
                <div className="bg-zinc-950 border border-emerald-500/30 rounded-xl p-2">
                  <span className="text-[10px] text-emerald-300 block">VIP faol</span>
                  <span className="text-lg font-black text-emerald-400 font-mono">{telegramStats.vipReceiving}</span>
                </div>
                <div className="bg-zinc-950 border border-red-500/30 rounded-xl p-2">
                  <span className="text-[10px] text-red-300 block">Bloklangan</span>
                  <span className="text-lg font-black text-red-400 font-mono">{telegramStats.blocked}</span>
                </div>
              </div>
            </button>
          </div>

          {/* 7-day Activity Bar Chart */}
          <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-amber-400" /> Haftalik Faollik Grafigi
              </h3>
              <span className="text-[10px] text-zinc-400 font-semibold">Oxirgi 7 kun</span>
            </div>

            <div className="h-36 flex items-end justify-between gap-2 pt-4 px-1 border-b border-zinc-800 pb-2">
              {stats.days.map((d, idx) => {
                const pct = Math.max(8, Math.round((d.count / stats.maxDay) * 100));
                return (
                  <div key={idx} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[10px] font-mono text-amber-300 font-bold">{d.count}</span>
                    <div
                      className="w-full max-w-[28px] rounded-t-lg bg-gradient-to-t from-purple-600 via-amber-500 to-amber-300 transition-all duration-500"
                      style={{ height: `${pct}%` }}
                    ></div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-2 px-1">
              {stats.days.map((d, idx) => (
                <span key={idx} className="flex-1 text-center text-[10px] text-zinc-400 font-bold uppercase">
                  {d.label}
                </span>
              ))}
            </div>
          </div>

          {/* Quick section cards */}
          <div className="grid grid-cols-2 gap-3">
            {navItems.slice(1).map((item) => (
              <button
                key={item.id}
                onClick={() => setSection(item.id)}
                className="bg-zinc-900/70 hover:bg-zinc-800/80 border border-zinc-800 hover:border-amber-500/40 rounded-2xl p-3.5 text-left flex items-center gap-2.5 transition-colors"
              >
                <span className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center shrink-0">
                  {item.icon}
                </span>
                <span className="text-xs font-bold text-white">{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ================= 1.5. TO'LOVLAR ================= */}
      {section === 'payments' && (
        <div className="space-y-4">
          <div className="bg-zinc-900/80 border border-amber-500/30 rounded-3xl p-4 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
              <CreditCard className="w-4 h-4" /> 💰 VIP To'lov So'rovlari
            </h3>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
              {payments.length} ta
            </span>
          </div>

          {payments.length === 0 ? (
            <div className="bg-zinc-900/60 border border-zinc-800 rounded-3xl p-8 text-center text-xs text-zinc-400">
              Hozircha kutilayotgan to'lov so'rovlari yo'q.
            </div>
          ) : (
            <div className="space-y-3">
              {payments.map((req) => (
                <div
                  key={String(req.id)}
                  className="bg-zinc-900/85 border border-amber-500/30 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-sm font-black text-white font-mono">
                        {formatPhoneDisplay(req.phone)}
                      </div>
                      {req.telegram && (
                        <div className="text-[11px] text-sky-400 font-semibold">
                          Telegram: {req.telegram}
                        </div>
                      )}
                      <div className="text-[10px] text-zinc-500 font-mono">
                        {formatShortDate(req.created_at)}
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="inline-block px-2.5 py-0.5 rounded-lg bg-purple-500/20 border border-purple-500/40 text-purple-300 text-[10px] font-black">
                        {req.pair}
                      </span>
                      <div className="text-sm font-black text-amber-400 font-mono mt-1">
                        {formatMoneyUzs(parseNumericPrice(String(req.trigger_price)))}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleApprovePayment(req)}
                      className="py-2.5 bg-gradient-to-r from-emerald-500 to-emerald-400 text-black font-black text-xs rounded-xl flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> VIP ochish
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleRejectPayment(req.id)}
                      className="py-2.5 bg-red-600/20 hover:bg-red-600/35 border border-red-500/40 text-red-300 font-black text-xs rounded-xl flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Rad etish
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================= 1.7. TELEGRAM VIP ================= */}
      {section === 'telegram_vip' && (
        <TelegramSectionErrorBoundary
          onRetry={() => {
            loadTelegramSubscribers();
            loadBotStatus();
          }}
        >
        <div className="space-y-4">
          <div className="bg-gradient-to-br from-zinc-900 via-purple-950/25 to-zinc-950 border border-amber-500/30 rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
                <Send className="w-4 h-4" /> Telegram VIP (@forexgeniusuz_bot)
              </h3>
              <button
                type="button"
                onClick={() => {
                  loadTelegramSubscribers();
                  loadBotStatus();
                }}
                disabled={loadingTelegram}
                className="px-3 py-1.5 rounded-xl bg-zinc-950 border border-amber-500/30 hover:border-amber-400 text-[11px] font-bold text-amber-300 flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingTelegram ? 'animate-spin' : ''}`} />
                <span>Yangilash</span>
              </button>
            </div>

            {/* Automatic Server Razgon Sender Status + Sender Version Log (VIP-ONLY v2) */}
            <div className="bg-zinc-950/90 border border-purple-500/35 rounded-2xl px-3.5 py-3 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
                <span className="text-zinc-200 font-extrabold">
                  Avtomatik sender:{' '}
                  <span className={(botStatus?.autoSender?.enabled ?? true) ? 'text-emerald-400' : 'text-red-400'}>
                    {(botStatus?.autoSender?.enabled ?? true) ? 'ON' : 'OFF'}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleToggleAutoSender}
                  disabled={togglingAutoSender}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black border transition-colors disabled:opacity-50 ${
                    (botStatus?.autoSender?.enabled ?? true)
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-zinc-800 text-red-300 border-red-500/30'
                  }`}
                >
                  {(botStatus?.autoSender?.enabled ?? true) ? "O'chirish" : 'Yoqish'}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400 font-semibold">Oxirgi tekshiruv vaqti</span>
                <span className="font-mono text-zinc-200">
                  {formatSafeDateTime(botStatus?.autoSender?.lastCheckTime, 'Kutilmoqda')}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400 font-semibold">Oxirgi real signal vaqti</span>
                <span className="font-mono text-amber-300">
                  {formatSafeDateTime(botStatus?.autoSender?.lastSignalTime, 'Hali yuborilmagan')}
                </span>
              </div>
              {Number.isFinite(Number(botStatus?.autoSender?.lastPrice)) && Number(botStatus?.autoSender?.lastPrice) > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400 font-semibold">XAUUSD (5m)</span>
                  <span className="font-mono text-zinc-300">
                    {formatSafeNumber(botStatus?.autoSender?.lastPrice, 2)} (
                    {Number(botStatus?.autoSender?.lastMove5m ?? 0) >= 0 ? '+' : ''}
                    {formatSafeNumber(botStatus?.autoSender?.lastMove5m ?? 0, 2)})
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400 font-semibold">Sender versiya</span>
                <span className="font-mono font-black text-amber-300">
                  {botStatus?.senderVersion || botStatus?.lastSendLog?.senderVersion || 'VIP-ONLY v2'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-emerald-400 font-bold">
                  Yuborilgan: {botStatus?.lastSendLog?.sent ?? botStatus?.autoSender?.sent ?? 0}
                </span>
                <span className="text-red-400 font-bold">
                  Bloklangan: {botStatus?.lastSendLog?.blocked ?? botStatus?.autoSender?.blocked ?? telegramStats.blocked}
                </span>
              </div>
              {botStatus?.autoSender?.note && (
                <div className="text-[10px] font-mono text-zinc-400">
                  Holat: {botStatus.autoSender.note}
                </div>
              )}
            </div>

            {/* 3 required bot signal stats */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3 text-center">
                <span className="text-[10px] text-zinc-400 font-semibold block leading-tight">
                  Jami bot foydalanuvchilari
                </span>
                <span className="text-xl font-black text-white font-mono mt-1 block">
                  {telegramStats.total}
                </span>
              </div>
              <div className="bg-zinc-950/90 border border-emerald-500/35 rounded-2xl p-3 text-center">
                <span className="text-[10px] text-emerald-300 font-semibold block leading-tight">
                  Signal olayotgan VIP
                </span>
                <span className="text-xl font-black text-emerald-400 font-mono mt-1 block">
                  {telegramStats.vipReceiving}
                </span>
              </div>
              <div className="bg-zinc-950/90 border border-red-500/35 rounded-2xl p-3 text-center">
                <span className="text-[10px] text-red-300 font-semibold block leading-tight">
                  Bloklangan (VIP emas)
                </span>
                <span className="text-xl font-black text-red-400 font-mono mt-1 block">
                  {telegramStats.blocked}
                </span>
              </div>
            </div>

            {/* Server Bot Token status & setup */}
            {botStatus && !botStatus.configured ? (
              <div className="bg-red-950/40 border border-red-500/40 rounded-2xl p-3 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-extrabold text-red-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Bot token yo&apos;q</span>
                </div>
                {botStatus.error && botStatus.error !== "Bot token yo'q" && (
                  <p className="text-[10px] font-mono text-red-200/80 break-all">{botStatus.error}</p>
                )}
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={botTokenInput}
                    onChange={(e) => setBotTokenInput(e.target.value)}
                    placeholder="123456789:AA..."
                    autoComplete="off"
                    className="flex-1 min-w-0 bg-black/70 border border-zinc-700 focus:border-amber-400 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveBotToken}
                    disabled={savingBotToken}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs shrink-0 disabled:opacity-50"
                  >
                    {savingBotToken ? '...' : 'Saqlash'}
                  </button>
                </div>
              </div>
            ) : botStatus?.configured ? (
              <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-2xl px-3 py-2 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-emerald-300 font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Bot ulangan{botStatus.botUsername ? ` (@${botStatus.botUsername})` : ''}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTokenEditor((v) => !v)}
                    className="text-[10px] font-bold text-amber-300 hover:text-amber-200"
                  >
                    {showTokenEditor ? 'Yopish' : 'Yangilash'}
                  </button>
                </div>
                {showTokenEditor && (
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={botTokenInput}
                      onChange={(e) => setBotTokenInput(e.target.value)}
                      placeholder="Yangi bot token..."
                      autoComplete="off"
                      className="flex-1 min-w-0 bg-black/70 border border-zinc-700 focus:border-amber-400 rounded-xl px-3 py-2 text-xs font-mono text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleSaveBotToken}
                      disabled={savingBotToken}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs shrink-0 disabled:opacity-50"
                    >
                      {savingBotToken ? '...' : 'Saqlash'}
                    </button>
                  </div>
                )}
              </div>
            ) : null}

            <button
              type="button"
              onClick={handleSendTestSignal}
              disabled={sendingTestSignal || loadingTelegram}
              className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-300 text-black font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 hover:opacity-95 transition-opacity disabled:opacity-50"
            >
              <Send className={`w-4 h-4 ${sendingTestSignal ? 'animate-pulse' : ''}`} />
              <span>{sendingTestSignal ? 'Yuborilmoqda...' : 'Test signal yuborish'}</span>
            </button>

            {testSignalResult && (
              <div
                className={`rounded-2xl p-3 border text-[11px] font-bold space-y-1.5 ${
                  testSignalResult.ok
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                    : 'bg-red-500/10 border-red-500/40 text-red-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span>Jami: {testSignalResult.total}</span>
                  <span className="text-emerald-400">
                    VIP+Admin: {testSignalResult.ok ? testSignalResult.sent : testSignalResult.vipEligible}
                  </span>
                  <span className="text-red-400">Bloklangan: {testSignalResult.blocked}</span>
                </div>
                <div className="text-[10px] font-mono break-all">
                  Telegram: {testSignalResult.ok ? 'ok=true' : (testSignalResult.telegramResponse || testSignalResult.error || 'xatolik')}
                </div>
                {Array.isArray(testSignalResult.results) && testSignalResult.results.length > 0 && (
                  <div className="pt-1 border-t border-white/10 space-y-0.5 text-[10px] font-mono">
                    {testSignalResult.results.map((item) => (
                      <div key={item.chat_id} className="flex items-center justify-between gap-2">
                        <span className="text-zinc-300 truncate">
                          {item.username ? `@${item.username}` : item.chat_id}
                        </span>
                        <span className={item.ok ? 'text-emerald-400' : 'text-red-400'}>
                          {item.ok ? 'ok=true' : item.description || `HTTP ${item.status}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="bg-zinc-950/80 border border-amber-500/20 rounded-2xl px-3.5 py-2 text-[11px] text-zinc-300 flex items-center justify-between gap-2">
              <span>
                Qoida: <strong className="text-emerald-400">is_vip = true</strong> va{' '}
                <strong className="text-amber-300">vip_until &gt; now()</strong> (Admin cheksiz).
              </span>
              {telegramStats.expired > 0 && (
                <span className="text-red-400 font-bold shrink-0">
                  Muddati tugagan: {telegramStats.expired}
                </span>
              )}
            </div>

            {!hasVipUntilColumn && (
              <div className="bg-red-950/40 border border-red-500/40 rounded-2xl p-3 space-y-1.5 text-[11px] text-red-200">
                <div className="font-extrabold flex items-center gap-1.5 text-red-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Supabase jadvalida vip_until ustuni topilmadi</span>
                </div>
                <p className="text-zinc-300">
                  VIP muddatini avtomatik tekshirish uchun Supabase SQL Editor&apos;da quyidagi kodni ishga tushiring:
                </p>
                <pre className="bg-black/70 border border-zinc-800 rounded-xl p-2 text-[10px] font-mono text-amber-300 overflow-x-auto">
{`ALTER TABLE public.telegram_subscribers_all
  ADD COLUMN IF NOT EXISTS vip_until timestamptz,
  ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;`}
                </pre>
              </div>
            )}

            {telegramError && (
              <div className="bg-red-950/40 border border-red-500/40 rounded-2xl p-3 text-[11px] text-red-200 space-y-1">
                <div className="font-extrabold flex items-center gap-1.5 text-red-300">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Supabase xatosi (telegram_subscribers_all)</span>
                </div>
                <p className="font-mono text-[10px] break-all">{telegramError}</p>
              </div>
            )}

            {!Array.isArray(telegramSubscribers) || telegramSubscribers.length === 0 ? (
              <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6 text-center text-xs text-zinc-400">
                {loadingTelegram
                  ? 'Yuklanmoqda...'
                  : telegramError
                  ? "Ro'yxat yuklanmadi — yuqoridagi xatoni tekshiring."
                  : "Hozircha Telegram obunachilar yo'q."}
              </div>
            ) : (
              <div className="space-y-2.5">
                {telegramSubscribers.map((sub, idx) => {
                  if (!sub || typeof sub !== 'object') return null;
                  const cleanUsername = sub.username ? String(sub.username).replace(/^@+/, '').trim() : '';
                  const isBusy = togglingChatId === sub.chat_id;
                  const vipActive = isTelegramVipActive(sub);
                  const vipExpired = isTelegramVipExpired(sub);
                  const missingExpiry = !sub.is_admin && sub.is_vip && !sub.vip_until;

                  return (
                    <div
                      key={String(sub.chat_id ?? sub.telegram_chat_id ?? idx)}
                      className="bg-zinc-950 border border-zinc-800 hover:border-amber-500/30 rounded-2xl p-3.5 space-y-2.5 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-bold text-white truncate">
                              {sub.first_name || 'Foydalanuvchi'}
                            </span>
                            {sub.is_admin ? (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-black border bg-purple-500/20 text-purple-300 border-purple-500/40">
                                ADMIN • CHEKSIZ
                              </span>
                            ) : vipActive ? (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-black border bg-emerald-500/20 text-emerald-300 border-emerald-500/40">
                                VIP FAOL
                              </span>
                            ) : vipExpired ? (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-black border bg-red-500/20 text-red-300 border-red-500/40">
                                MUDDATI TUGAGAN
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-black border bg-zinc-800 text-red-300 border-red-500/30">
                                BLOKLANGAN
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-sky-400 font-semibold truncate">
                            {cleanUsername ? `@${cleanUsername}` : "Username yo'q"}
                          </div>
                          <div className="text-[11px] font-mono text-zinc-400">
                            chat_id: {String(sub.chat_id)}
                          </div>
                          {!sub.is_admin && sub.vip_until && (
                            <div
                              className={`text-[10px] font-mono ${
                                vipExpired ? 'text-red-400' : 'text-amber-300'
                              }`}
                            >
                              VIP muddati: {formatShortDate(sub.vip_until)}
                            </div>
                          )}
                          {missingExpiry && (
                            <div className="text-[10px] text-amber-400">
                              vip_until kiritilmagan — signal yuborilmaydi
                            </div>
                          )}
                        </div>
                      </div>

                      {!sub.is_admin && (
                        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-zinc-900">
                          <button
                            type="button"
                            disabled={isBusy || loadingTelegram}
                            onClick={() => handleSetTelegramVip(sub, true, 30)}
                            className="px-3 py-1.5 rounded-xl text-[11px] font-black bg-emerald-500 hover:bg-emerald-400 text-black transition-all disabled:opacity-50"
                          >
                            {isBusy ? 'Kuting...' : vipActive ? '+30 kun' : 'VIP QILISH (1 oy)'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || loadingTelegram}
                            onClick={() => handleSetTelegramVip(sub, true, 90)}
                            className="px-2.5 py-1.5 rounded-xl text-[10px] font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 transition-all disabled:opacity-50"
                          >
                            3 oy
                          </button>
                          <button
                            type="button"
                            disabled={isBusy || loadingTelegram}
                            onClick={() => handleSetTelegramVip(sub, true, 365)}
                            className="px-2.5 py-1.5 rounded-xl text-[10px] font-bold bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/40 transition-all disabled:opacity-50"
                          >
                            1 yil
                          </button>
                          {(sub.is_vip || vipActive || vipExpired) && (
                            <button
                              type="button"
                              disabled={isBusy || loadingTelegram}
                              onClick={() => handleSetTelegramVip(sub, false)}
                              className="px-3 py-1.5 rounded-xl text-[11px] font-black bg-red-600 hover:bg-red-500 text-white transition-all disabled:opacity-50"
                            >
                              {isBusy ? 'Kuting...' : 'VIP DAN OLISH'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
        </TelegramSectionErrorBoundary>
      )}

      {/* ================= 2. FOYDALANUVCHILAR ================= */}
      {section === 'users' && (
        <div className="space-y-4">
          <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
                <Users className="w-4 h-4" /> Foydalanuvchilar ({filteredUsers.length})
              </h3>
              <button
                onClick={loadAllAdminData}
                className="text-[11px] font-bold text-zinc-400 hover:text-amber-400 flex items-center gap-1"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} /> Yangilash
              </button>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Telefon yoki ism bo'yicha qidirish..."
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl pl-10 pr-4 py-2.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>

            {filteredUsers.length === 0 ? (
              <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6 text-center text-xs text-zinc-400">
                Hozircha foydalanuvchilar topilmadi.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredUsers.map((u, idx) => {
                  const vipActive = isEffectiveVip(u);
                  return (
                    <div
                      key={u.id ?? u.phone ?? idx}
                      className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-white">{u.name || 'Trader'}</span>
                            {u.is_admin && (
                              <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 text-[10px] font-bold">
                                ADMIN
                              </span>
                            )}
                            {u.is_blocked && (
                              <span className="px-2 py-0.5 rounded bg-red-500/20 text-red-400 border border-red-500/30 text-[10px] font-bold">
                                BLOKLANGAN
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono text-zinc-400 mt-0.5">
                            {formatPhoneDisplay(u.phone)}
                          </div>
                          <div className="text-[10px] text-zinc-500 mt-0.5">
                            Sana: {formatShortDate(u.created_at)}
                            {vipActive && u.vip_until && !u.is_admin
                              ? ` • VIP tugash: ${formatShortDate(u.vip_until)}`
                              : ''}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 ${
                            vipActive
                              ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                              : 'bg-zinc-800 text-zinc-300'
                          }`}
                        >
                          {vipActive ? 'VIP' : 'FREE'}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-zinc-900">
                        <button
                          disabled={saving}
                          onClick={() => handleSetVip(u.phone, 30)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-500 text-black text-[10px] font-extrabold hover:bg-amber-400 transition-colors"
                        >
                          VIP (1 oy)
                        </button>
                        <button
                          disabled={saving}
                          onClick={() => handleSetVip(u.phone, 90)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold hover:bg-amber-500/30 transition-colors"
                        >
                          VIP (3 oy)
                        </button>
                        <button
                          disabled={saving}
                          onClick={() => handleSetVip(u.phone, 365)}
                          className="px-2.5 py-1.5 rounded-lg bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-bold hover:bg-purple-500/30 transition-colors"
                        >
                          VIP (1 yil)
                        </button>
                        {vipActive && !u.is_admin && (
                          <button
                            disabled={saving}
                            onClick={() => handleSetVip(u.phone, null)}
                            className="px-2.5 py-1.5 rounded-lg bg-zinc-800 text-zinc-200 text-[10px] font-bold hover:bg-zinc-700 transition-colors"
                          >
                            VIP olish
                          </button>
                        )}
                        {!u.is_admin && (
                          <>
                            <button
                              disabled={saving}
                              onClick={() => handleToggleBlock(u)}
                              className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors ${
                                u.is_blocked
                                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                  : 'bg-red-500/15 text-red-400 border border-red-500/30'
                              }`}
                            >
                              <Ban className="w-3 h-3" />
                              {u.is_blocked ? 'Blokdan chiqarish' : 'Bloklash'}
                            </button>
                            <button
                              disabled={saving}
                              onClick={() => handleDeleteUser(u.phone)}
                              className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-red-950/60 text-red-400 border border-zinc-800 text-[10px] font-bold flex items-center gap-1 transition-colors"
                            >
                              <Trash2 className="w-3 h-3" />
                              O'chirish
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= 3. NARXLAR ================= */}
      {section === 'prices' && (
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
            <DollarSign className="w-4 h-4" /> VIP Narxlari va Bepul Limit
          </h3>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-zinc-400 mb-1">VIP 1 oy narxi</label>
              <input
                type="text"
                value={vip1Oy}
                onChange={(e) => setVip1Oy(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-bold focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-400 mb-1">VIP 3 oy narxi</label>
              <input
                type="text"
                value={vip3Oy}
                onChange={(e) => setVip3Oy(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-bold focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-400 mb-1">VIP 1 yil narxi</label>
              <input
                type="text"
                value={vip1Yil}
                onChange={(e) => setVip1Yil(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-bold focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-400 mb-1">
                Bepul foydalanuvchilar kunlik limiti
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={freeLimit}
                onChange={(e) => setFreeLimit(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-mono font-bold focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <button
            disabled={saving}
            onClick={handleSavePrices}
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-300 text-black font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
          >
            <Save className="w-4 h-4" /> Saqlash
          </button>
        </div>
      )}

      {/* ================= 4. ROBOT ================= */}
      {section === 'robot' && (
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
            <Bot className="w-4 h-4" /> Global Robot Sozlamalari
          </h3>

          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-white block">Barcha uchun Robot holati</span>
              <span className="text-[10px] text-zinc-400">
                {robotGlobalActive ? 'Robot hammaga yoqilgan' : "Robot vaqtincha o'chirilgan"}
              </span>
            </div>
            <button
              onClick={() => setRobotGlobalActive((v) => !v)}
              className={`px-4 py-2 rounded-xl text-xs font-black transition-all ${
                robotGlobalActive
                  ? 'bg-emerald-500 text-black shadow-lg shadow-emerald-500/20'
                  : 'bg-zinc-800 text-zinc-300'
              }`}
            >
              {robotGlobalActive ? 'ON' : 'OFF'}
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1">Robot nomi</label>
            <input
              type="text"
              value={robotNameInput}
              onChange={(e) => setRobotNameInput(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-bold focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1">Standart strategiya</label>
            <select
              value={defaultStrategy}
              onChange={(e) => setDefaultStrategy(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-bold focus:border-amber-500 focus:outline-none"
            >
              {strategyOptions.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1">Standart interval</label>
            <select
              value={defaultInterval}
              onChange={(e) => setDefaultInterval(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-bold focus:border-amber-500 focus:outline-none"
            >
              <option value="5 daqiqa">5 daqiqa</option>
              <option value="15 daqiqa">15 daqiqa</option>
              <option value="30 daqiqa">30 daqiqa</option>
              <option value="1 soat">1 soat</option>
            </select>
          </div>

          <button
            disabled={saving}
            onClick={handleSaveRobot}
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-300 text-black font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
          >
            <Save className="w-4 h-4" /> Saqlash
          </button>
        </div>
      )}

      {/* ================= 5. XABAR YUBORISH ================= */}
      {section === 'broadcast' && (
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
            <Megaphone className="w-4 h-4" /> Xabar Yuborish (Banner)
          </h3>

          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1">Sarlavha</label>
            <input
              type="text"
              value={bcTitle}
              onChange={(e) => setBcTitle(e.target.value)}
              placeholder="Masalan: Muhim yangilik!"
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1">Xabar matni</label>
            <textarea
              rows={4}
              value={bcText}
              onChange={(e) => setBcText(e.target.value)}
              placeholder="Foydalanuvchilar uchun banner xabari..."
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white focus:border-amber-500 focus:outline-none resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1.5">Kimga yuborish</label>
            <div className="grid grid-cols-3 gap-2">
              {(['Hammaga', 'VIP', 'FREE'] as const).map((aud) => (
                <button
                  key={aud}
                  onClick={() => setBcAudience(aud)}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                    bcAudience === aud
                      ? 'bg-amber-500 text-black border-amber-400'
                      : 'bg-zinc-950 text-zinc-300 border-zinc-800'
                  }`}
                >
                  {aud}
                </button>
              ))}
            </div>
          </div>

          <button
            disabled={saving}
            onClick={handleSendBroadcast}
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-300 text-black font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
          >
            <Send className="w-4 h-4" /> Xabar yuborish
          </button>

          {settings.broadcast && (
            <div className="bg-zinc-950 border border-amber-500/30 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-amber-400 uppercase">
                  Faol banner ({settings.broadcast.audience})
                </span>
                <button
                  onClick={handleClearBroadcast}
                  className="text-[10px] font-bold text-red-400 hover:underline"
                >
                  O'chirish
                </button>
              </div>
              <div className="text-xs font-bold text-white">{settings.broadcast.title}</div>
              <div className="text-[11px] text-zinc-300">{settings.broadcast.text}</div>
            </div>
          )}
        </div>
      )}

      {/* ================= 6. SIGNALLAR ================= */}
      {section === 'signals' && (
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
              <Activity className="w-4 h-4" /> Barcha Signallar ({signals.length})
            </h3>
            <button
              onClick={loadAllAdminData}
              className="text-[11px] font-bold text-zinc-400 hover:text-amber-400 flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} /> Yangilash
            </button>
          </div>

          {signals.length === 0 ? (
            <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6 text-center text-xs text-zinc-400">
              Hozircha saqlangan signallar yo'q.
            </div>
          ) : (
            <div className="space-y-3">
              {signals.map((sig, idx) => {
                const typeUpper = String(sig.signal || '').toUpperCase();
                const badgeClass = typeUpper.includes('BUY')
                  ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                  : typeUpper.includes('SELL')
                  ? 'bg-red-500/20 text-red-400 border-red-500/40'
                  : 'bg-amber-500/20 text-amber-400 border-amber-500/40';
                return (
                  <div
                    key={sig.id ?? idx}
                    className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black text-white">{sig.pair}</span>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-black ${badgeClass}`}>
                          {sig.signal}
                        </span>
                      </div>
                      <button
                        disabled={saving}
                        onClick={() => handleDeleteSignal(sig.id)}
                        className="p-1.5 rounded-lg bg-zinc-900 hover:bg-red-950/60 text-red-400 border border-zinc-800 transition-colors"
                        title="O'chirish"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-[10px] font-mono">
                      <div className="bg-zinc-900/70 rounded-lg p-2">
                        <span className="text-zinc-500 block">Entry</span>
                        <span className="text-white font-bold">{sig.entry || '---'}</span>
                      </div>
                      <div className="bg-zinc-900/70 rounded-lg p-2">
                        <span className="text-zinc-500 block">SL</span>
                        <span className="text-red-400 font-bold">{sig.stop_loss || '---'}</span>
                      </div>
                      <div className="bg-zinc-900/70 rounded-lg p-2">
                        <span className="text-zinc-500 block">TP</span>
                        <span className="text-emerald-400 font-bold">{sig.take_profit || '---'}</span>
                      </div>
                    </div>
                    <div className="text-[11px] text-zinc-300 leading-relaxed">{sig.reason}</div>
                    <div className="flex items-center justify-between text-[10px] text-zinc-500 pt-1 border-t border-zinc-900">
                      <span className="font-mono">{formatPhoneDisplay(sig.phone || '')}</span>
                      <span>
                        {sig.strategy} • {formatShortDate(sig.created_at)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================= 7. SOZLAMALAR ================= */}
      {section === 'settings' && (
        <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
            <Settings className="w-4 h-4" /> Tizim Sozlamalari
          </h3>

          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between">
            <div className="pr-3">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-amber-400" /> Texnik ishlar rejimi (Maintenance)
              </span>
              <span className="text-[10px] text-zinc-400 block mt-0.5">
                Yoqilsa, oddiy foydalanuvchilar texnik ishlar ekranini ko'radi
              </span>
            </div>
            <button
              onClick={() => setMaintenanceMode((v) => !v)}
              className={`px-4 py-2 rounded-xl text-xs font-black shrink-0 transition-all ${
                maintenanceMode
                  ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/20'
                  : 'bg-zinc-800 text-zinc-300'
              }`}
            >
              {maintenanceMode ? 'ON' : 'OFF'}
            </button>
          </div>

          <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between">
            <div className="pr-3">
              <span className="text-xs font-bold text-white flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-sky-400" /> Telegram tasdiqlash
              </span>
              <span className="text-[10px] text-zinc-400 block mt-0.5">
                Yoqilsa, yangi foydalanuvchilar ro'yxatdan o'tishda 4 xonali Telegram kodini tasdiqlaydi
              </span>
            </div>
            <button
              onClick={() => setTelegramVerification((v) => !v)}
              className={`px-4 py-2 rounded-xl text-xs font-black shrink-0 transition-all ${
                telegramVerification
                  ? 'bg-emerald-500 text-black shadow-lg shadow-emerald-500/20'
                  : 'bg-zinc-800 text-zinc-300'
              }`}
            >
              {telegramVerification ? 'ON' : 'OFF'}
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-amber-400" /> Qo'llab-quvvatlash telefoni
            </label>
            <input
              type="text"
              value={supportPhoneInput}
              onChange={(e) => setSupportPhoneInput(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-mono focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="pt-2 border-t border-zinc-800 space-y-3">
            <h4 className="text-xs font-extrabold text-amber-400 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-amber-400" /> VIP To'lov Rekvizitlari
            </h4>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Karta raqami</label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={19}
                value={cardNumberInput}
                onChange={(e) => setCardNumberInput(formatCardInput4x4(e.target.value))}
                placeholder="8600 0000 0000 0000"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-mono focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Karta egasi</label>
              <input
                type="text"
                value={cardOwnerInput}
                onChange={(e) => setCardOwnerInput(e.target.value)}
                placeholder="Ism Familiya"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Chek yuborish Telegram username</label>
              <input
                type="text"
                value={paymentTelegramInput}
                onChange={(e) => setPaymentTelegramInput(e.target.value)}
                placeholder="@Misterio9193"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-amber-300 font-mono focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-zinc-800 space-y-3">
            <h4 className="text-xs font-extrabold text-white flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-amber-400" /> Admin parolini o'zgartirish
            </h4>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Yangi parol</label>
              <input
                type="password"
                autoComplete="new-password"
                value={newAdminPass}
                onChange={(e) => setNewAdminPass(e.target.value)}
                placeholder="Bo'sh qoldiring agar o'zgartirmasangiz"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Parolni tasdiqlash</label>
              <input
                type="password"
                autoComplete="new-password"
                value={confirmAdminPass}
                onChange={(e) => setConfirmAdminPass(e.target.value)}
                placeholder="Yangi parolni qayta kiriting"
                className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>

          {feedback && (
            <div
              className={`flex items-center justify-between gap-2 px-4 py-3 rounded-2xl border text-xs font-bold ${
                feedback.type === 'success'
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-red-500/15 border-red-500/40 text-red-300'
              }`}
            >
              <span className="flex items-center gap-2">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                )}
                {feedback.text}
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handleSaveSystemSettings}
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-300 text-black font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
          >
            <Shield className="w-4 h-4" />
            <span>{saving ? 'Saqlanmoqda...' : 'Sozlamalarni saqlash'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
