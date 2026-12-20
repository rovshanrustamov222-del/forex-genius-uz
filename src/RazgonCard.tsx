import React from 'react';
import { Rocket, Copy, Check, Share2, ArrowRight, Clock, Target, ShieldAlert, RefreshCw } from 'lucide-react';
import { LiveRazgonStatus } from './marketData';

export interface RazgonSignalData {
  id?: number | string;
  pair: string;
  razgonStatus: 'RAZGON TAYYOR' | 'RAZGON YAQIN' | "RAZGON YO'Q" | string;
  direction: 'BUY' | 'SELL' | 'KUTISH' | 'Kutilmoqda' | string;
  currentPrice?: string;
  livePrice?: string;
  move5m?: string;
  triggerPrice: string;
  entry: string;
  stopLoss?: string;
  sl?: string;
  takeProfit1?: string;
  tp1?: string;
  takeProfit2?: string;
  tp2?: string;
  takeProfit3?: string;
  tp3?: string;
  bigTarget: string;
  distancePoints?: string;
  distancePercent?: string;
  probability?: number;
  estimatedTime?: string;
  invalidation?: string;
  razgonSabablari?: string[];
  reason: string;
  strategy?: string;
  time?: string;
  sourceTime?: string;
  loadedTimeframes?: string[];
  candleCounts?: { M5?: number; M15?: number; H1?: number };
}

export function LiveRazgonStatusCard({
  status,
  lastUpdateTime,
}: {
  status: LiveRazgonStatus;
  lastUpdateTime?: string;
}) {
  if (!status.loaded) {
    return (
      <div className="bg-gradient-to-br from-zinc-950 via-zinc-900/95 to-purple-950/20 border border-amber-500/35 rounded-3xl p-5 space-y-3 shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Rocket className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-black text-amber-400 uppercase tracking-wider">
              {status.pair} Jonli Razgon Holati
            </span>
          </div>
          <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-300 flex items-center gap-1.5">
            <RefreshCw className="w-3 h-3 animate-spin text-amber-400" />
            Narx yuklanmoqda
          </span>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-4 text-center text-xs font-bold text-zinc-400">
          Narx yuklanmoqda... Signal jonli narx kelgandan keyin hisoblanadi.
        </div>
      </div>
    );
  }

  const isBuy = status.direction === 'BUY';
  const isSell = status.direction === 'SELL';
  const isWaiting = status.direction === 'Kutilmoqda';

  const dirBadgeCls = isBuy
    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/50'
    : isSell
    ? 'bg-red-500/20 text-red-300 border-red-400/50'
    : 'bg-amber-500/15 text-amber-300 border-amber-500/40';

  const borderCls = isBuy
    ? 'border-emerald-500/45 shadow-emerald-500/10'
    : isSell
    ? 'border-red-500/45 shadow-red-500/10'
    : 'border-amber-500/35 shadow-black/40';

  return (
    <div
      className={`bg-gradient-to-br from-zinc-950 via-zinc-900/95 to-purple-950/20 border ${borderCls} rounded-3xl p-5 space-y-4 shadow-2xl`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <Rocket className="w-4 h-4 text-orange-400" />
            <span className="text-sm font-black text-white">{status.pair} RAZGON HOLATI</span>
            {status.source && status.source !== '---' && (
              <span className="text-[10px] text-zinc-400 font-mono">• {status.source}</span>
            )}
          </div>
          <div className="text-[10px] text-zinc-400 font-mono mt-1">
            Jonli tiklar (5 daq): {status.tickCount5m} ta
            {lastUpdateTime ? ` • ${lastUpdateTime}` : ''}
          </div>
        </div>

        <span className={`text-xs font-black px-3 py-1.5 rounded-xl border ${dirBadgeCls}`}>
          {status.direction}
        </span>
      </div>

      {/* Live Price & 5m Move */}
      <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
        <div className="bg-zinc-950 border border-amber-500/30 rounded-2xl p-3">
          <span className="text-[10px] text-zinc-400 block font-sans">Joriy {status.pair} narxi</span>
          <span className="text-base font-black text-amber-300">{status.currentPrice}</span>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3">
          <span className="text-[10px] text-zinc-400 block font-sans">5 daqiqalik harakat</span>
          <span
            className={`text-base font-black ${
              isBuy
                ? 'text-emerald-400'
                : isSell
                ? 'text-red-400'
                : 'text-zinc-200'
            }`}
          >
            {status.move5mFormatted}
          </span>
        </div>
      </div>

      {/* Trigger, SL, TP, Ishonch */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
          <span className="text-[10px] text-zinc-500 block font-sans">Trigger</span>
          <span className="text-amber-300 font-bold">{isWaiting ? '---' : status.triggerPrice}</span>
        </div>
        <div className="bg-zinc-950 border border-red-500/30 rounded-xl p-2.5">
          <span className="text-[10px] text-red-400/80 block font-sans">SL</span>
          <span className="text-red-400 font-bold">{isWaiting ? '---' : status.stopLoss}</span>
        </div>
        <div className="bg-zinc-950 border border-emerald-500/30 rounded-xl p-2.5">
          <span className="text-[10px] text-emerald-400/80 block font-sans">TP</span>
          <span className="text-emerald-400 font-bold">{isWaiting ? '---' : status.takeProfit}</span>
        </div>
        <div className="bg-zinc-950 border border-purple-500/30 rounded-xl p-2.5">
          <span className="text-[10px] text-purple-300/80 block font-sans">Ishonch</span>
          <span className="text-purple-300 font-black">{status.confidence}%</span>
        </div>
      </div>

      {isWaiting && (
        <div className="bg-zinc-950/90 border border-zinc-800 rounded-xl px-3.5 py-2.5 text-[11px] text-zinc-400">
          Kutilmoqda: 5 daqiqalik harakat ±{status.threshold.toFixed(status.pair === 'XAUUSD' ? 2 : 4)} ga yetganda BUY/SELL signali ochiladi.
        </div>
      )}
    </div>
  );
}

interface RazgonCardProps {
  data: RazgonSignalData;
  copied?: boolean;
  onCopy?: (text: string) => void;
}

export default function RazgonCard({ data, copied, onCopy }: RazgonCardProps) {
  const statusUpper = String(data.razgonStatus || "RAZGON YO'Q").toUpperCase();
  const isReady = statusUpper.includes('TAYYOR');
  const isNear = statusUpper.includes('YAQIN');

  const dirUpper = String(data.direction || 'Kutilmoqda').toUpperCase();
  const isBuy = dirUpper.includes('BUY');
  const isSell = dirUpper.includes('SELL');

  const currPrice = data.livePrice || data.currentPrice || data.entry || '---';
  const trigger = data.triggerPrice || '---';
  const sl = data.stopLoss || data.sl || '---';
  const tp1 = data.takeProfit1 || data.tp1 || '---';
  const tp2 = data.takeProfit2 || data.tp2 || '---';
  const tp3 = data.takeProfit3 || data.tp3 || '---';
  const bigTarget = data.bigTarget || tp1 || '---';
  const prob = typeof data.probability === 'number' ? data.probability : 0;

  const statusBadgeCls = isReady
    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/60 shadow-[0_0_16px_rgba(16,185,129,0.45)] animate-pulse'
    : isNear
    ? 'bg-amber-500/20 text-amber-300 border-amber-400/60'
    : 'bg-zinc-800 text-zinc-300 border-zinc-700';

  const statusLabel = isReady
    ? '🚀 RAZGON TAYYOR'
    : isNear
    ? '⏳ RAZGON YAQIN'
    : '⏳ Kutilmoqda';

  const borderCls = isReady
    ? 'border-emerald-500/50 shadow-emerald-500/15'
    : isNear
    ? 'border-amber-500/50 shadow-amber-500/15'
    : 'border-zinc-700/80 shadow-black/40';

  const dirBadgeCls = isBuy
    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
    : isSell
    ? 'bg-red-500/20 text-red-400 border-red-500/40'
    : 'bg-amber-500/20 text-amber-400 border-amber-500/40';

  const triggerPhrase = isBuy
    ? `${trigger} dan yuqorida`
    : isSell
    ? `${trigger} dan pastda`
    : 'Kutilmoqda';

  // Progress bar fill % with rocket icon
  const progressPct = isReady
    ? Math.max(68, Math.min(95, prob || 75))
    : isNear
    ? Math.max(38, Math.min(62, prob || 48))
    : Math.max(5, Math.min(30, prob || 10));

  const reasons = Array.isArray(data.razgonSabablari) ? data.razgonSabablari.filter(Boolean) : [];

  const copyText = `${statusLabel}\n${data.pair} ${data.direction} (Ishonch: ${prob}%)\nJonli narx: ${currPrice}${data.move5m ? ` | 5 daq harakat: ${data.move5m}` : ''}\nTrigger: ${trigger}\nSL: ${sl} | TP: ${tp1}\nSabab: ${data.reason}`;

  return (
    <div
      className={`bg-gradient-to-br from-zinc-950 via-zinc-900/95 to-purple-950/20 border ${borderCls} rounded-3xl p-5 space-y-4 shadow-2xl animate-fadeIn`}
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-zinc-800 pb-3.5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-base font-black text-white tracking-wide">{data.pair}</span>
            <span className={`text-[10px] px-2.5 py-0.5 rounded-lg border font-black ${dirBadgeCls}`}>
              {data.direction || 'Kutilmoqda'}
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-lg bg-gradient-to-r from-amber-500/20 to-red-500/20 text-amber-300 border border-amber-500/40 font-black">
              🚀 RAZGON
            </span>
          </div>
          <div className="text-[10px] text-zinc-400 font-mono">
            Jonli narx: <span className="text-amber-300 font-bold">{currPrice}</span>
            {data.move5m ? ` • 5 daq: ${data.move5m}` : ''}
            {data.sourceTime || data.time ? ` • ${data.sourceTime || data.time}` : ''}
          </div>
        </div>

        <span className={`text-[11px] font-black px-3 py-1.5 rounded-xl border shrink-0 ${statusBadgeCls}`}>
          {statusLabel}
        </span>
      </div>

      {/* Big Trigger Narx Callout */}
      <div
        className={`rounded-2xl p-4 border text-center space-y-1 ${
          isReady
            ? 'bg-emerald-500/10 border-emerald-500/40'
            : isNear
            ? 'bg-amber-500/10 border-amber-500/40'
            : 'bg-zinc-900/90 border-zinc-800'
        }`}
      >
        <span className="text-[10px] uppercase tracking-widest font-extrabold text-zinc-400 block">
          Trigger Daraja
        </span>
        <div
          className={`text-lg sm:text-xl font-black font-mono tracking-tight ${
            isReady ? 'text-emerald-300' : isNear ? 'text-amber-300' : 'text-zinc-200'
          }`}
        >
          {isBuy || isSell ? `Razgon boshlanishi: ${triggerPhrase}` : 'Kutilmoqda'}
        </div>
      </div>

      {/* Roadmap */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5 space-y-3">
        <div className="flex items-center justify-between text-[10px] font-bold text-zinc-400">
          <span className="uppercase tracking-wider text-amber-400 flex items-center gap-1">
            <Target className="w-3.5 h-3.5" /> Razgon Yo'l Xaritasi
          </span>
          <span className="font-mono text-amber-300">Ishonch: {prob}%</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
          <span className="px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-zinc-200 font-bold">
            Hozir {currPrice}
          </span>
          <ArrowRight className="w-3 h-3 text-amber-400 shrink-0" />
          <span className="px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 font-bold">
            Trigger {trigger}
          </span>
          <ArrowRight className="w-3 h-3 text-amber-400 shrink-0" />
          <span className="px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 font-bold">
            TP1 {tp1}
          </span>
          <ArrowRight className="w-3 h-3 text-emerald-400 shrink-0" />
          <span className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-bold">
            TP2 {tp2}
          </span>
          <ArrowRight className="w-3 h-3 text-emerald-300 shrink-0" />
          <span className="px-2 py-1 rounded-lg bg-gradient-to-r from-amber-500/25 to-red-500/25 border border-amber-400/50 text-amber-200 font-black">
            Katta maqsad {bigTarget}
          </span>
        </div>

        {/* Progress Bar with Rocket Icon */}
        <div className="relative pt-2 pb-1">
          <div className="w-full h-3 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                isReady
                  ? 'bg-gradient-to-r from-amber-500 via-emerald-400 to-emerald-300'
                  : isNear
                  ? 'bg-gradient-to-r from-orange-600 via-amber-500 to-amber-300'
                  : 'bg-gradient-to-r from-zinc-700 to-zinc-500'
              }`}
              style={{ width: `${progressPct}%` }}
            ></div>
          </div>
          <div
            className="absolute top-0 -translate-x-1/2 w-7 h-7 rounded-full bg-zinc-950 border border-amber-400/70 shadow-lg shadow-amber-500/30 flex items-center justify-center transition-all duration-700"
            style={{ left: `${Math.min(95, Math.max(5, progressPct))}%` }}
          >
            <Rocket className="w-3.5 h-3.5 text-amber-400" />
          </div>
        </div>
      </div>

      {/* Levels Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
          <span className="text-[10px] text-zinc-500 block font-sans">Entry</span>
          <span className="text-white font-bold">{data.entry}</span>
        </div>
        <div className="bg-zinc-950 border border-red-500/30 rounded-xl p-2.5">
          <span className="text-[10px] text-red-400/80 block font-sans">Stop Loss (kichik)</span>
          <span className="text-red-400 font-bold">{sl}</span>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
          <span className="text-[10px] text-zinc-500 block font-sans">TP1 / TP2</span>
          <span className="text-emerald-400 font-bold text-[11px]">
            {tp1} / {tp2}
          </span>
        </div>
        <div className="bg-zinc-950 border border-emerald-500/30 rounded-xl p-2.5">
          <span className="text-[10px] text-emerald-400/80 block font-sans">TP3</span>
          <span className="text-emerald-300 font-bold">{tp3}</span>
        </div>
        <div className="bg-zinc-950 border border-amber-500/30 rounded-xl p-2.5">
          <span className="text-[10px] text-amber-300/80 block font-sans">Katta Maqsad</span>
          <span className="text-amber-300 font-black">{bigTarget}</span>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
          <span className="text-[10px] text-zinc-500 block font-sans">Masofa</span>
          <span className="text-white font-bold text-[11px]">
            {data.distancePoints || '---'} ({data.distancePercent || '---'})
          </span>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
          <span className="text-[10px] text-zinc-500 block font-sans flex items-center gap-1">
            <Clock className="w-3 h-3" /> Taxminiy vaqt
          </span>
          <span className="text-purple-300 font-bold text-[11px]">{data.estimatedTime || '---'}</span>
        </div>
        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-2.5">
          <span className="text-[10px] text-zinc-500 block font-sans">Bekor bo'lish</span>
          <span className="text-red-300 font-bold text-[11px]">{data.invalidation || sl}</span>
        </div>
      </div>

      {/* Razgon sabablari checklist */}
      {reasons.length > 0 && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5 space-y-1.5">
          <span className="text-[10px] font-extrabold text-amber-400 uppercase tracking-wider block">
            Razgon sabablari:
          </span>
          {reasons.map((item, idx) => (
            <div key={idx} className="flex items-start gap-2 text-xs text-zinc-200">
              <span className="text-emerald-400 font-black shrink-0">✓</span>
              <span>{item}</span>
            </div>
          ))}
        </div>
      )}

      {/* Uzbek AI Reason */}
      <div className="bg-zinc-950/90 border border-zinc-800 rounded-2xl p-3.5 text-xs text-zinc-300 leading-relaxed">
        <strong className="text-amber-400 block mb-1">AI Tahlil (Likvidlik va Impuls):</strong>
        {data.reason}
      </div>

      {/* Risk Warning (Mandatory Uzbek red box) */}
      <div className="bg-red-950/45 border border-red-500/50 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs font-bold text-red-300">
        <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
        <span>
          Razgon agressiv rejim. SL siz kirmang, lotni kichkina oling. Razgon bo'lmasligi ham mumkin.
        </span>
      </div>

      {/* Actions */}
      {onCopy && (
        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            onClick={() => onCopy(copyText)}
            className="px-3.5 py-2 bg-zinc-800 hover:bg-zinc-700 text-xs font-bold rounded-xl text-white flex items-center gap-1.5 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? 'Nusxalandi!' : 'Nusxalash'}</span>
          </button>
          <button
            onClick={() => {
              if (navigator.share) {
                navigator.share({ title: `FOREX GENIUS UZ ${statusLabel}`, text: copyText });
              } else {
                onCopy(copyText);
              }
            }}
            className="p-2 bg-zinc-800 hover:bg-zinc-700 text-xs font-bold rounded-xl text-white transition-colors"
            title="Ulashish"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
