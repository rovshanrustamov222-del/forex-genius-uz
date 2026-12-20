import React, { useState, useEffect } from 'react';
import {
  Bell,
  Volume2,
  Send,
  ShieldAlert,
  Save,
  CheckCircle2,
  RefreshCw,
  Rocket,
  X,
  Eye,
  Clock,
} from 'lucide-react';
import {
  RazgonAlertSettings,
  saveRazgonAlertSettings,
} from './supabaseClient';
import { LiveRazgonStatus } from './marketData';
import { LiveRazgonStatusCard } from './RazgonCard';

export interface ActiveEarlyWarning {
  id: number;
  pair: string;
  status: 'TAYYORLANMOQDA' | 'TAYYOR' | "YO'Q" | string;
  direction: 'BUY' | 'SELL' | string;
  currentPrice: string;
  triggerPrice: string;
  entry?: string;
  stopLoss?: string;
  takeProfit1?: string;
  takeProfit2?: string;
  takeProfit3?: string;
  bigTarget?: string;
  confidence: number;
  estimatedMinutes: number;
  reason?: string;
  createdAt: string;
}

export function playRazgonAlertSound(urgent = false): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(urgent ? [250, 100, 250, 100, 400] : [200, 100, 200]);
    }
    const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = urgent ? [880, 1175, 1397, 1760] : [660, 880, 1100];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.14);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + i * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.14 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.14);
      osc.stop(ctx.currentTime + i * 0.14 + 0.28);
    });
  } catch {
    // ignore audio restriction errors
  }
}

interface RazgonEarlyWarningProps {
  settings: RazgonAlertSettings;
  onSettingsChange: (next: RazgonAlertSettings) => void;
  serverConnected: boolean;
  onServerStatusChange: (connected: boolean) => void;
  userPhone: string;
  isScanning: boolean;
  lastScanTime: string;
  lastScanNote: string;
  onManualScan: () => void;
  liveRazgonStatus?: LiveRazgonStatus;
  lastUpdateTime?: string;
}

const AVAILABLE_PAIRS = ['XAUUSD', 'BTCUSD', 'EURUSD', 'GBPUSD'];
const CONFIDENCE_STEPS: Array<70 | 75 | 80 | 85> = [70, 75, 80, 85];
const WARNING_OPTIONS: Array<{ value: 1 | 3 | 5; label: string }> = [
  { value: 1, label: '1 daqiqa oldin' },
  { value: 3, label: '3 daqiqa oldin' },
  { value: 5, label: '5 daqiqa oldin' },
];

export default function RazgonEarlyWarning({
  settings,
  onSettingsChange,
  serverConnected,
  onServerStatusChange,
  userPhone,
  isScanning,
  lastScanTime,
  lastScanNote,
  onManualScan,
  liveRazgonStatus,
  lastUpdateTime,
}: RazgonEarlyWarningProps) {
  const [draft, setDraft] = useState<RazgonAlertSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState('');

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const togglePair = (p: string) => {
    setDraft((prev) => {
      const exists = prev.pairs.includes(p);
      const nextPairs = exists
        ? prev.pairs.filter((x) => x !== p)
        : [...prev.pairs, p];
      return { ...prev, pairs: nextPairs.length > 0 ? nextPairs : [p] };
    });
  };

  const handleToggleEnabled = async () => {
    const next = { ...draft, enabled: !draft.enabled };
    setDraft(next);
    onSettingsChange(next);
    const res = await saveRazgonAlertSettings(userPhone, next);
    if (res.serverConnected) onServerStatusChange(true);
    setSavedToast(next.enabled ? 'Razgon ogohlantirish yoqildi!' : "Razgon ogohlantirish o'chirildi");
    setTimeout(() => setSavedToast(''), 2500);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await saveRazgonAlertSettings(userPhone, draft);
      onSettingsChange(draft);
      if (res.serverConnected) onServerStatusChange(true);
      setSavedToast('Sozlamalar muvaffaqiyatli saqlandi!');
      setTimeout(() => setSavedToast(''), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-zinc-900/95 via-purple-950/20 to-zinc-950 border border-amber-500/40 rounded-3xl p-5 space-y-4 shadow-2xl">
      {/* Header + Master ON/OFF Switch */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-black text-amber-400 flex items-center gap-2">
            <Rocket className="w-4 h-4 text-orange-400" /> 🚀 Razgon Ogohlantirish
          </h3>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            Jonli narx va 5 daqiqalik tiklar bo'yicha razgon holatini kuzatadi. Telegram xabarlari server (razgon-alert) orqali yuboriladi.
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleEnabled}
          className={`shrink-0 px-3.5 py-2 rounded-xl text-[11px] font-black border transition-all ${
            draft.enabled
              ? 'bg-emerald-500 text-black border-emerald-300 shadow-[0_0_14px_rgba(16,185,129,0.45)]'
              : 'bg-zinc-800 text-zinc-300 border-zinc-700'
          }`}
        >
          {draft.enabled ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Live XAUUSD Razgon Status Card */}
      {liveRazgonStatus && (
        <LiveRazgonStatusCard status={liveRazgonStatus} lastUpdateTime={lastUpdateTime} />
      )}

      {/* Main ON/OFF label toggle button */}
      <button
        type="button"
        onClick={handleToggleEnabled}
        className={`w-full py-3 rounded-2xl border text-xs font-extrabold flex items-center justify-between px-4 transition-all ${
          draft.enabled
            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
            : 'bg-zinc-950 border-zinc-800 text-zinc-300 hover:border-amber-500/40'
        }`}
      >
        <span className="flex items-center gap-2">
          <Bell className={`w-4 h-4 ${draft.enabled ? 'text-emerald-400 animate-pulse' : 'text-zinc-500'}`} />
          Razgon ogohlantirishni yoqish
        </span>
        <span className={`text-[10px] font-black px-2 py-0.5 rounded-lg ${draft.enabled ? 'bg-emerald-500 text-black' : 'bg-zinc-800 text-zinc-400'}`}>
          {draft.enabled ? 'FAOL' : "O'CHIQ"}
        </span>
      </button>

      {/* Server monitoring status card */}
      <div
        className={`rounded-2xl p-3.5 border text-xs font-bold flex items-start gap-2.5 ${
          serverConnected
            ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
            : 'bg-amber-500/10 border-amber-500/40 text-amber-300'
        }`}
      >
        <span
          className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${
            serverConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
          }`}
        ></span>
        <span>
          {serverConnected
            ? 'Server kuzatuvi: ulangan ● razgon-alert Telegram xabarlarini yuboradi'
            : 'Server kuzatuvi: ulanmagan - hozir faqat ilova ichida jonli holat ko\'rsatiladi'}
        </span>
      </div>

      {/* Pair Select */}
      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-zinc-400">Kuzatiladigan juftliklar</label>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {AVAILABLE_PAIRS.map((p) => {
            const active = draft.pairs.includes(p);
            return (
              <button
                key={p}
                type="button"
                onClick={() => togglePair(p)}
                className={`py-2.5 rounded-xl text-xs font-mono font-black border transition-all ${
                  active
                    ? 'bg-amber-500 text-black border-amber-300 shadow-lg shadow-amber-500/20'
                    : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-amber-500/40'
                }`}
              >
                {active ? '✓ ' : ''}
                {p}
              </button>
            );
          })}
        </div>
      </div>

      {/* Warning time select */}
      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-zinc-400 flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-amber-400" /> Ogohlantirish vaqti
        </label>
        <div className="grid grid-cols-3 gap-2">
          {WARNING_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, warningMinutes: opt.value }))}
              className={`py-2.5 px-2 rounded-xl text-[11px] font-bold border transition-all ${
                draft.warningMinutes === opt.value
                  ? 'bg-purple-500/25 text-purple-200 border-purple-400/60'
                  : 'bg-zinc-950 text-zinc-400 border-zinc-800 hover:border-purple-500/40'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Minimum Confidence Slider / Steps */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <label className="font-semibold text-zinc-400">Minimal ishonch darajasi</label>
          <span className="font-mono font-black text-amber-400">{draft.minConfidence}%</span>
        </div>
        <input
          type="range"
          min={70}
          max={85}
          step={5}
          value={draft.minConfidence}
          onChange={(e) => {
            const val = Number(e.target.value) as 70 | 75 | 80 | 85;
            setDraft((prev) => ({ ...prev, minConfidence: val }));
          }}
          className="w-full accent-amber-500 cursor-pointer"
        />
        <div className="grid grid-cols-4 gap-1.5">
          {CONFIDENCE_STEPS.map((pct) => (
            <button
              key={pct}
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, minConfidence: pct }))}
              className={`py-1.5 rounded-lg text-[10px] font-mono font-bold border transition-colors ${
                draft.minConfidence === pct
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                  : 'bg-zinc-950 text-zinc-500 border-zinc-800'
              }`}
            >
              {pct}%
            </button>
          ))}
        </div>
      </div>

      {/* Alert type toggles */}
      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-zinc-400">Ogohlantirish turi</label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setDraft((prev) => ({ ...prev, inAppBanner: !prev.inAppBanner }))}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all ${
              draft.inAppBanner
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                : 'bg-zinc-950 border-zinc-800 text-zinc-500'
            }`}
          >
            <Bell className="w-3.5 h-3.5" /> Ilova ichida banner
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !draft.sound;
              setDraft((prev) => ({ ...prev, sound: next }));
              if (next) playRazgonAlertSound(false);
            }}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all ${
              draft.sound
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-zinc-950 border-zinc-800 text-zinc-500'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" /> Ovoz
          </button>
          <button
            type="button"
            onClick={() => setDraft((prev) => ({ ...prev, telegram: !prev.telegram }))}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all ${
              draft.telegram
                ? 'bg-sky-500/15 border-sky-500/50 text-sky-300'
                : 'bg-zinc-950 border-zinc-800 text-zinc-500'
            }`}
          >
            <Send className="w-3.5 h-3.5" /> Telegram
          </button>
        </div>
      </div>

      {/* Telegram Username Input */}
      <div className="space-y-1.5">
        <label className="block text-xs font-semibold text-zinc-400">Telegram username</label>
        <input
          type="text"
          value={draft.telegramUsername}
          onChange={(e) => setDraft((prev) => ({ ...prev, telegramUsername: e.target.value }))}
          placeholder="@username"
          className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-mono focus:border-amber-500 focus:outline-none"
        />
      </div>

      {/* Save + Quick Scan Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="py-3 bg-gradient-to-r from-amber-500 to-amber-300 text-black font-black text-xs rounded-xl shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 hover:opacity-95 transition-opacity disabled:opacity-50"
        >
          <Save className="w-4 h-4" /> Saqlash
        </button>
        <button
          type="button"
          disabled={isScanning}
          onClick={onManualScan}
          className="py-3 bg-zinc-950 hover:bg-zinc-800 border border-amber-500/40 text-amber-300 font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
          <span>{isScanning ? 'Tekshirilmoqda...' : 'Hozir tekshirish'}</span>
        </button>
      </div>

      {savedToast && (
        <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-xl px-3.5 py-2 text-xs font-bold text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedToast}</span>
        </div>
      )}

      {/* Live Scan Status */}
      {(lastScanTime || lastScanNote) && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-[11px] text-zinc-400 flex items-center justify-between gap-2">
          <span className="truncate">{lastScanNote || 'Kuzatuv faol'}</span>
          {lastScanTime && <span className="font-mono text-amber-400 shrink-0">{lastScanTime}</span>}
        </div>
      )}

      {/* Disclaimer */}
      <div className="bg-zinc-950 border border-amber-500/25 rounded-xl p-3 flex items-start gap-2 text-[11px] text-zinc-400">
        <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <span>
          Ogohlantirish taxminiy, razgon aniq {draft.warningMinutes} daqiqada boshlanishi kafolat emas.
        </span>
      </div>
    </div>
  );
}

interface EarlyWarningModalProps {
  alert: ActiveEarlyWarning;
  onViewSignal: () => void;
  onClose: () => void;
}

export function EarlyWarningModal({ alert, onViewSignal, onClose }: EarlyWarningModalProps) {
  const isStarted = String(alert.status).toUpperCase() === 'TAYYOR';
  const isBuy = String(alert.direction).toUpperCase() === 'BUY';

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn">
      <div
        className={`w-full max-w-md rounded-3xl p-6 border-2 shadow-2xl space-y-5 relative overflow-hidden ${
          isStarted
            ? isBuy
              ? 'bg-gradient-to-br from-emerald-950/90 via-zinc-950 to-black border-emerald-400 shadow-emerald-500/35'
              : 'bg-gradient-to-br from-red-950/90 via-zinc-950 to-black border-red-400 shadow-red-500/35'
            : 'bg-gradient-to-br from-amber-950/85 via-zinc-950 to-purple-950/40 border-amber-400 shadow-amber-500/35'
        }`}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-zinc-400 hover:text-white p-1.5 rounded-lg bg-zinc-900/70"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center space-y-3">
          <div
            className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center border-2 animate-bounce ${
              isStarted
                ? isBuy
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'bg-red-500/20 border-red-400 text-red-300'
                : 'bg-amber-500/20 border-amber-400 text-amber-300'
            }`}
          >
            <Rocket className="w-8 h-8" />
          </div>

          <h2
            className={`text-lg sm:text-xl font-black tracking-wide leading-snug ${
              isStarted ? (isBuy ? 'text-emerald-300' : 'text-red-300') : 'text-amber-300'
            }`}
          >
            {isStarted
              ? `🚀 RAZGON BOSHLANDI! ${alert.pair} ${alert.direction}`
              : `🚀 RAZGON TAYYORLANMOQDA! ${alert.pair} ${alert.direction}, taxminan ${alert.estimatedMinutes} daqiqada, Trigger: ${alert.triggerPrice}, Hozirgi narx: ${alert.currentPrice}`}
          </h2>

          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono">
            <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-white font-bold">
              Ishonch: {alert.confidence}%
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-amber-500/40 text-amber-300 font-bold">
              Trigger: {alert.triggerPrice}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-200 font-bold">
              Hozir: {alert.currentPrice}
            </span>
          </div>
        </div>

        {(alert.stopLoss || alert.takeProfit1 || alert.bigTarget) && (
          <div className="grid grid-cols-3 gap-2 text-center text-xs font-mono">
            <div className="bg-black/60 border border-red-500/30 rounded-xl p-2.5">
              <span className="text-[10px] text-red-400/80 block font-sans">SL</span>
              <span className="text-red-400 font-bold">{alert.stopLoss || '---'}</span>
            </div>
            <div className="bg-black/60 border border-emerald-500/30 rounded-xl p-2.5">
              <span className="text-[10px] text-emerald-400/80 block font-sans">TP1</span>
              <span className="text-emerald-400 font-bold">{alert.takeProfit1 || '---'}</span>
            </div>
            <div className="bg-black/60 border border-amber-500/30 rounded-xl p-2.5">
              <span className="text-[10px] text-amber-300/80 block font-sans">Katta maqsad</span>
              <span className="text-amber-300 font-bold">{alert.bigTarget || '---'}</span>
            </div>
          </div>
        )}

        {alert.reason && (
          <div className="bg-black/50 border border-zinc-800 rounded-xl p-3 text-xs text-zinc-300 leading-relaxed">
            {alert.reason}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 pt-1">
          <button
            type="button"
            onClick={onViewSignal}
            className="py-3 bg-gradient-to-r from-amber-500 via-orange-500 to-red-600 text-white font-black text-xs rounded-xl shadow-lg flex items-center justify-center gap-1.5 hover:opacity-95 transition-opacity"
          >
            <Eye className="w-4 h-4" /> Signalni ko'rish
          </button>
          <button
            type="button"
            onClick={onClose}
            className="py-3 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold text-xs rounded-xl transition-colors"
          >
            Yopish
          </button>
        </div>
      </div>
    </div>
  );
}
