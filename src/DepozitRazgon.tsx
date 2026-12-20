import React, { useState, useEffect, useMemo } from 'react';
import {
  Rocket,
  Calculator,
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Trash2,
  Award,
  Target,
  Bot,
  Copy,
  Check,
} from 'lucide-react';
import {
  RazgonTradeRecord,
  getLocalRazgonTrades,
  saveLocalRazgonTrades,
  saveRazgonTrade,
} from './supabaseClient';

export type RiskMode = 'Ehtiyotkor' | "O'rtacha" | 'Agressiv';

export interface RazgonStage {
  stage: number;
  startBalance: number;
  lot: number;
  riskDollar: number;
  lossBalance: number;
  targetBalance: number;
  neededPoints: number;
  slPoints: number;
}

interface DepozitRazgonProps {
  tickers: any[];
  liveStatus: 'loading' | 'success' | 'error';
  userPhone: string;
  defaultStrategy: string;
  defaultTf: string;
  onServerStatusChange: (connected: boolean) => void;
  onSignalFound?: (sig: any) => void;
}

const LS_PLAN_KEY = 'forex_depozit_razgon_plan_v1';

const LOT_LADDER = [0.01, 0.02, 0.03, 0.05, 0.08, 0.1, 0.12, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5];

const PAIR_CONFIG: Record<string, { valuePerPointPerLot: number; defaultSlPts: number; unitLabel: string }> = {
  // 1 point = $0.10 move on Gold? Use standard intuitive pricing: 1 pip/point ($1 per 0.1 move on 0.01? Standard: 1.00 price move = $100 per 1.0 lot = $1 per 0.01 lot)
  XAUUSD: { valuePerPointPerLot: 100, defaultSlPts: 3, unitLabel: 'punkt ($)' },
  // 1 USD move on BTC = $1 per 1.0 lot = $0.01 per 0.01 lot; treat 1 "punkt" = $10 move for clean readability
  BTCUSD: { valuePerPointPerLot: 10, defaultSlPts: 15, unitLabel: 'punkt (×$10)' },
  // 1 pip = 0.0001 = $10 per 1.0 lot = $0.10 per 0.01 lot
  EURUSD: { valuePerPointPerLot: 10, defaultSlPts: 20, unitLabel: 'pips' },
};

const RISK_CONFIG: Record<RiskMode, { growthPct: number; riskPct: number; slMult: number; desc: string }> = {
  Ehtiyotkor: { growthPct: 0.4, riskPct: 0.18, slMult: 1.2, desc: 'Bosqichiga +40%, pastroq risk' },
  "O'rtacha": { growthPct: 0.45, riskPct: 0.25, slMult: 1.0, desc: 'Bosqichiga +45%, muvozanatli' },
  Agressiv: { growthPct: 0.5, riskPct: 0.35, slMult: 0.85, desc: 'Bosqichiga +50%, yuqori risk' },
};

function computeRazgonPlan(
  startBal: number,
  targetBal: number,
  pair: string,
  riskMode: RiskMode
): RazgonStage[] {
  const safeStart = Math.max(5, Number(startBal) || 20);
  const safeTarget = Math.max(safeStart * 1.2, Number(targetBal) || 200);
  const pairCfg = PAIR_CONFIG[pair] || PAIR_CONFIG.XAUUSD;
  const rCfg = RISK_CONFIG[riskMode] || RISK_CONFIG["O'rtacha"];
  const slPoints = Math.max(2, Number((pairCfg.defaultSlPts * rCfg.slMult).toFixed(1)));

  const stages: RazgonStage[] = [];
  let current = safeStart;
  let stageIdx = 0;

  while (current < safeTarget - 0.01 && stageIdx < 16) {
    const rawTarget = current * (1 + rCfg.growthPct);
    const stageTarget = Math.min(safeTarget, Number(rawTarget.toFixed(2)));
    const profitNeeded = stageTarget - current;

    // Max risk allowed so balance survives chosen SL
    const maxRiskBudget = Math.max(1, current * rCfg.riskPct);
    const maxSurvivableLot = maxRiskBudget / (slPoints * pairCfg.valuePerPointPerLot);

    // Step-by-step ladder: 0.01 -> 0.02 -> 0.03 -> 0.05 -> 0.08 -> 0.10...
    const ladderCandidate = LOT_LADDER[Math.min(stageIdx, LOT_LADDER.length - 1)];
    // Choose highest ladder step that does not exceed maxSurvivableLot (min 0.01)
    let safeLot = 0.01;
    for (const step of LOT_LADDER) {
      if (step <= ladderCandidate && step <= maxSurvivableLot + 0.0001) {
        safeLot = step;
      }
    }
    // If balance is large enough, allow growing safely beyond ladder index
    if (safeLot === ladderCandidate && stageIdx >= LOT_LADDER.length - 1) {
      const scaled = Math.floor(maxSurvivableLot * 100) / 100;
      safeLot = Math.max(safeLot, scaled);
    }

    const riskDollar = Number((safeLot * slPoints * pairCfg.valuePerPointPerLot).toFixed(2));
    // Clamp riskDollar display so it reflects actual surviving cap (never exceed current balance)
    const effectiveRisk = Math.min(current * 0.9, riskDollar);
    const lossBalance = Number(Math.max(0, current - effectiveRisk).toFixed(2));

    const dollarPerPoint = safeLot * pairCfg.valuePerPointPerLot;
    const neededPoints = dollarPerPoint > 0 ? Math.max(1, Number((profitNeeded / dollarPerPoint).toFixed(1))) : 1;

    stages.push({
      stage: stageIdx + 1,
      startBalance: Number(current.toFixed(2)),
      lot: Number(safeLot.toFixed(2)),
      riskDollar: Number(effectiveRisk.toFixed(2)),
      lossBalance,
      targetBalance: stageTarget,
      neededPoints,
      slPoints,
    });

    current = stageTarget;
    stageIdx++;
  }

  return stages;
}

export default function DepozitRazgon({
  tickers,
  liveStatus,
  userPhone,
  defaultStrategy,
  defaultTf,
  onServerStatusChange,
  onSignalFound,
}: DepozitRazgonProps) {
  // Saved config & state
  const [startBalanceInput, setStartBalanceInput] = useState<string>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_PLAN_KEY) || '{}');
      return saved.startBalance ? String(saved.startBalance) : '50';
    } catch {
      return '50';
    }
  });
  const [targetBalanceInput, setTargetBalanceInput] = useState<string>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_PLAN_KEY) || '{}');
      return saved.targetBalance ? String(saved.targetBalance) : '500';
    } catch {
      return '500';
    }
  });
  const [pair, setPair] = useState<string>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_PLAN_KEY) || '{}');
      return saved.pair || 'XAUUSD';
    } catch {
      return 'XAUUSD';
    }
  });
  const [riskMode, setRiskMode] = useState<RiskMode>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_PLAN_KEY) || '{}');
      return saved.riskMode || "O'rtacha";
    } catch {
      return "O'rtacha";
    }
  });

  const [stages, setStages] = useState<RazgonStage[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_PLAN_KEY) || '{}');
      if (Array.isArray(saved.stages) && saved.stages.length > 0) return saved.stages;
    } catch {
      // ignore
    }
    return computeRazgonPlan(50, 500, 'XAUUSD', "O'rtacha");
  });

  const [currentBalanceInput, setCurrentBalanceInput] = useState<string>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(LS_PLAN_KEY) || '{}');
      return saved.currentBalance !== undefined ? String(saved.currentBalance) : '50';
    } catch {
      return '50';
    }
  });

  const [tradeAmountInput, setTradeAmountInput] = useState<string>('15');
  const [tradeNoteInput, setTradeNoteInput] = useState<string>('');
  const [trades, setTrades] = useState<RazgonTradeRecord[]>(() => getLocalRazgonTrades());

  // Signal Finder state
  const [isFindingSignal, setIsFindingSignal] = useState(false);
  const [signalNotice, setSignalNotice] = useState<string>('');
  const [razgonRobotSignal, setRazgonRobotSignal] = useState<any | null>(null);
  const [copiedSig, setCopiedSig] = useState(false);

  const startBalanceNum = Math.max(1, parseFloat(startBalanceInput) || 50);
  const targetBalanceNum = Math.max(startBalanceNum + 1, parseFloat(targetBalanceInput) || 500);
  const currentBalanceNum = Math.max(0, parseFloat(currentBalanceInput) || 0);

  // Persist plan automatically
  useEffect(() => {
    try {
      localStorage.setItem(
        LS_PLAN_KEY,
        JSON.stringify({
          startBalance: startBalanceNum,
          targetBalance: targetBalanceNum,
          currentBalance: currentBalanceNum,
          pair,
          riskMode,
          stages,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, [startBalanceNum, targetBalanceNum, currentBalanceNum, pair, riskMode, stages]);

  const handleBuildPlan = () => {
    const built = computeRazgonPlan(startBalanceNum, targetBalanceNum, pair, riskMode);
    setStages(built);
    if (!currentBalanceInput || currentBalanceNum <= 0) {
      setCurrentBalanceInput(String(startBalanceNum));
    }
  };

  // Current active stage based on currentBalance
  const activeStage = useMemo(() => {
    if (!stages.length) return null;
    const found = stages.find((s) => currentBalanceNum < s.targetBalance);
    return found || stages[stages.length - 1];
  }, [stages, currentBalanceNum]);

  // Progress %
  const progressPct = useMemo(() => {
    const span = targetBalanceNum - startBalanceNum;
    if (span <= 0) return 0;
    const done = ((currentBalanceNum - startBalanceNum) / span) * 100;
    return Math.max(0, Math.min(100, Number(done.toFixed(1))));
  }, [currentBalanceNum, startBalanceNum, targetBalanceNum]);

  const isTargetReached = currentBalanceNum >= targetBalanceNum && targetBalanceNum > startBalanceNum;
  const isHalfLost = currentBalanceNum <= startBalanceNum * 0.5 && startBalanceNum > 0;

  const handleAddTrade = async (type: 'win' | 'loss') => {
    const amt = Math.max(0.01, parseFloat(tradeAmountInput) || 0);
    if (!Number.isFinite(amt) || amt <= 0) return;
    const prevBal = currentBalanceNum;
    const nextBal = Number(
      Math.max(0, type === 'win' ? prevBal + amt : prevBal - amt).toFixed(2)
    );
    const record: RazgonTradeRecord = {
      id: Date.now(),
      date: new Date().toLocaleString('uz-UZ', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      pair,
      type,
      amount: Number(amt.toFixed(2)),
      prevBalance: Number(prevBal.toFixed(2)),
      newBalance: nextBal,
      note: tradeNoteInput.trim() || undefined,
    };

    setCurrentBalanceInput(String(nextBal));
    setTrades((prev) => [record, ...prev]);
    setTradeNoteInput('');

    const res = await saveRazgonTrade(userPhone, record);
    if (res.serverConnected) onServerStatusChange(true);
  };

  const handleDeleteTrade = (id: number) => {
    const next = trades.filter((t) => t.id !== id);
    setTrades(next);
    saveLocalRazgonTrades(next);
  };

  const handleFindSignal = async () => {
    setSignalNotice('');
    setRazgonRobotSignal(null);

    if (liveStatus !== 'success') {
      setSignalNotice('Avval jonli narx yuklanishini kuting');
      return;
    }

    const ticker = tickers.find((t) => t.symbol === pair);
    const livePrice = ticker?.price;
    if (typeof livePrice !== 'number' || !Number.isFinite(livePrice) || livePrice <= 0) {
      setSignalNotice('Avval jonli narx yuklanishini kuting');
      return;
    }

    setIsFindingSignal(true);
    try {
      // 1. Fetch real candles
      let candles: any[] = [];
      let candleSource = 'Yahoo Finance';
      try {
        const cRes = await fetch(`/api/candles?pair=${encodeURIComponent(pair)}&timeframe=${encodeURIComponent(defaultTf || 'M15')}`);
        const cData = await cRes.json();
        if (cRes.ok && cData?.success && Array.isArray(cData.candles)) {
          candles = cData.candles;
          candleSource = cData.source || 'Real OHLC';
        }
      } catch {
        // continue gracefully
      }

      const last50 = candles.slice(-50);
      const highs = last50.map((c) => Number(c.high)).filter((n) => Number.isFinite(n));
      const lows = last50.map((c) => Number(c.low)).filter((n) => Number.isFinite(n));
      const highestHigh = highs.length ? Math.max(...highs) : livePrice;
      const lowestLow = lows.length ? Math.min(...lows) : livePrice;

      // Compute realistic ATR, trend, last 5 candle direction, support & resistance
      let atrSum = 0;
      let atrCount = 0;
      for (let i = 1; i < last50.length; i++) {
        const cur = last50[i];
        const prev = last50[i - 1];
        const tr = Math.max(
          Number(cur.high) - Number(cur.low),
          Math.abs(Number(cur.high) - Number(prev.close)),
          Math.abs(Number(cur.low) - Number(prev.close))
        );
        if (Number.isFinite(tr)) {
          atrSum += tr;
          atrCount++;
        }
      }
      const atr = atrCount > 0 ? Number((atrSum / atrCount).toFixed(pair === 'EURUSD' ? 5 : 2)) : 0;

      const recent20 = last50.slice(-20);
      const rHighs = recent20.map((c) => Number(c.high)).filter((n) => Number.isFinite(n));
      const rLows = recent20.map((c) => Number(c.low)).filter((n) => Number.isFinite(n));
      const resistance = rHighs.length ? Math.max(...rHighs) : highestHigh;
      const support = rLows.length ? Math.min(...rLows) : lowestLow;

      const last5 = last50.slice(-5);
      const bullCount = last5.filter((c) => Number(c.close) >= Number(c.open)).length;
      const bearCount = last5.length - bullCount;
      const last5Direction =
        last5.length === 0
          ? "Noma'lum"
          : bullCount >= 4
          ? `Kuchli o'sish (${bullCount} bull / ${bearCount} bear)`
          : bearCount >= 4
          ? `Kuchli tushish (${bearCount} bear / ${bullCount} bull)`
          : `Aralash (${bullCount} bull / ${bearCount} bear)`;

      const firstClose = last50.length ? Number(last50[0].close) : livePrice;
      const changePct = firstClose > 0 ? Number((((livePrice - firstClose) / firstClose) * 100).toFixed(2)) : 0;
      const trend = changePct > 0.15 ? "O'suvchi (Bullish)" : changePct < -0.15 ? 'Tushuvchi (Bearish)' : 'Yonlama (Ranging)';

      // 2. Call real Gemini robot analysis with recommended stage lot
      const recLot = activeStage ? activeStage.lot.toFixed(2) : '0.01';
      const res = await fetch('/api/robot-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pair,
          livePrice,
          candles: last50,
          highestHigh,
          lowestLow,
          support,
          resistance,
          atr,
          last5Direction,
          trend,
          changePct,
          strategy: defaultStrategy || 'SMC / ICT',
          timeframe: defaultTf || 'M15',
          risk: riskMode,
          lot: recLot,
          candleSource,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.success || !data?.analysis) {
        setSignalNotice(data?.error || "AI ulanmadi, qayta urinib ko'ring");
        return;
      }

      const analysis = data.analysis;
      const conf = Number(analysis.confidence || 0);
      const sigType = String(analysis.signal || '').toUpperCase();

      // Strictly require confidence >= 75% and actionable BUY/SELL
      if (conf < 75 || (sigType !== 'BUY' && sigType !== 'SELL')) {
        setSignalNotice("Hozir razgon uchun kuchli signal yo'q, kuting");
        return;
      }

      const found = {
        ...analysis,
        recommendedLot: recLot,
        stageNumber: activeStage?.stage || 1,
        livePrice: String(livePrice),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      };
      setRazgonRobotSignal(found);
      if (onSignalFound) {
        onSignalFound(found);
      }
    } catch {
      setSignalNotice("AI ulanmadi, qayta urinib ko'ring");
    } finally {
      setIsFindingSignal(false);
    }
  };

  const pairMeta = PAIR_CONFIG[pair] || PAIR_CONFIG.XAUUSD;
  const maxLossExample = activeStage?.lossBalance ?? stages[0]?.lossBalance ?? Number((startBalanceNum * 0.75).toFixed(2));

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-zinc-900 via-purple-950/35 to-zinc-950 border border-amber-500/40 rounded-3xl p-5 text-center space-y-2 shadow-2xl relative overflow-hidden">
        <div className="absolute -top-8 -right-8 w-36 h-36 bg-amber-500/15 rounded-full blur-3xl pointer-events-none"></div>
        <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-tr from-amber-500 via-orange-500 to-red-600 p-0.5 shadow-lg shadow-amber-500/30 flex items-center justify-center">
          <div className="w-full h-full bg-black rounded-2xl flex items-center justify-center">
            <Rocket className="w-7 h-7 text-amber-400" />
          </div>
        </div>
        <h2 className="text-lg font-black tracking-wide bg-gradient-to-r from-amber-200 via-amber-400 to-orange-400 bg-clip-text text-transparent">
          🚀 DEPOZIT RAZGON
        </h2>
        <p className="text-xs text-zinc-400 max-w-md mx-auto">
          Bosqichma-bosqich xavfsiz lot oshirish rejasi, kunlik natija kundaligi va 75%+ ishonchli AI signal filtri.
        </p>
      </div>

      {/* ================= 1. RAZGON REJASI CALCULATOR ================= */}
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-5 space-y-4">
        <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
          <Calculator className="w-4 h-4" /> Razgon Rejasi Kalkulyatori
        </h3>

        {/* Start balance */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-zinc-400">Boshlang'ich balans ($)</label>
          <div className="grid grid-cols-4 gap-2 mb-2">
            {[10, 20, 50, 100].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => {
                  setStartBalanceInput(String(v));
                  if (trades.length === 0) setCurrentBalanceInput(String(v));
                }}
                className={`py-2 rounded-xl text-xs font-mono font-bold border transition-all ${
                  Number(startBalanceInput) === v
                    ? 'bg-amber-500 text-black border-amber-300 shadow-lg shadow-amber-500/20'
                    : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-amber-500/40'
                }`}
              >
                ${v}
              </button>
            ))}
          </div>
          <input
            type="number"
            min={5}
            value={startBalanceInput}
            onChange={(e) => setStartBalanceInput(e.target.value)}
            placeholder="Boshqa summa..."
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-mono font-bold focus:border-amber-500 focus:outline-none"
          />
        </div>

        {/* Target balance */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-zinc-400">Maqsad ($)</label>
          <div className="grid grid-cols-4 gap-2 mb-2">
            {[100, 200, 500, 1000].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setTargetBalanceInput(String(v))}
                className={`py-2 rounded-xl text-xs font-mono font-bold border transition-all ${
                  Number(targetBalanceInput) === v
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-black border-amber-300 shadow-lg shadow-amber-500/20'
                    : 'bg-zinc-950 text-zinc-300 border-zinc-800 hover:border-amber-500/40'
                }`}
              >
                ${v}
              </button>
            ))}
          </div>
          <input
            type="number"
            min={10}
            value={targetBalanceInput}
            onChange={(e) => setTargetBalanceInput(e.target.value)}
            placeholder="Maqsad summa..."
            className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-mono font-bold focus:border-amber-500 focus:outline-none"
          />
        </div>

        {/* Pair + Risk mode */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1">Juftlik</label>
            <select
              value={pair}
              onChange={(e) => setPair(e.target.value)}
              className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-xs text-white font-bold focus:border-amber-500 focus:outline-none"
            >
              <option value="XAUUSD">XAUUSD (Gold)</option>
              <option value="BTCUSD">BTCUSD (Bitcoin)</option>
              <option value="EURUSD">EURUSD</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-400 mb-1">Risk rejimi</label>
            <div className="grid grid-cols-3 gap-1.5 bg-zinc-950 p-1 rounded-xl border border-zinc-800">
              {(['Ehtiyotkor', "O'rtacha", 'Agressiv'] as RiskMode[]).map((rm) => (
                <button
                  key={rm}
                  type="button"
                  onClick={() => setRiskMode(rm)}
                  className={`py-2 rounded-lg text-[10px] font-black transition-all ${
                    riskMode === rm
                      ? rm === 'Agressiv'
                        ? 'bg-red-600 text-white'
                        : rm === "O'rtacha"
                        ? 'bg-amber-500 text-black'
                        : 'bg-emerald-500 text-black'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {rm}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleBuildPlan}
          className="w-full py-3.5 bg-gradient-to-r from-amber-500 via-orange-500 to-red-600 text-white font-black text-xs rounded-2xl shadow-lg shadow-amber-500/25 hover:opacity-95 transition-all flex items-center justify-center gap-2"
        >
          <Rocket className="w-4 h-4" /> Razgon rejasini tuzish
        </button>

        {/* Plan Summary KPIs */}
        {stages.length > 0 && (
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-center">
              <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3">
                <span className="text-[10px] text-zinc-400 block">Jami muvaffaqiyatli bitim</span>
                <span className="text-lg font-black text-amber-400 font-mono">{stages.length} ta</span>
              </div>
              <div className="bg-zinc-950 border border-red-500/30 rounded-2xl p-3">
                <span className="text-[10px] text-zinc-400 block">1 ta zarar bo'lsa balans</span>
                <span className="text-lg font-black text-red-400 font-mono">${maxLossExample.toFixed(2)}</span>
              </div>
              <div className="bg-zinc-950 border border-emerald-500/30 rounded-2xl p-3 col-span-2 sm:col-span-1">
                <span className="text-[10px] text-zinc-400 block">Joriy tavsiya lot</span>
                <span className="text-lg font-black text-emerald-400 font-mono">
                  {activeStage ? activeStage.lot.toFixed(2) : '0.01'} lot
                </span>
              </div>
            </div>

            {/* Stage Table */}
            <div className="overflow-x-auto bg-zinc-950 border border-zinc-800 rounded-2xl">
              <table className="w-full text-[11px] text-left">
                <thead>
                  <tr className="border-b border-zinc-800 text-zinc-400 uppercase text-[10px]">
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Bosqich</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Balans</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Lot</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Risk $</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Yutqazsa</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Maqsad balans</th>
                    <th className="py-2.5 px-2.5 whitespace-nowrap">Kerakli punkt ({pairMeta.unitLabel})</th>
                  </tr>
                </thead>
                <tbody className="font-mono divide-y divide-zinc-900">
                  {stages.map((st) => {
                    const isCurrent = activeStage?.stage === st.stage && !isTargetReached;
                    const isDone = currentBalanceNum >= st.targetBalance;
                    return (
                      <tr
                        key={st.stage}
                        className={`${
                          isCurrent
                            ? 'bg-amber-500/10 text-amber-200'
                            : isDone
                            ? 'bg-emerald-500/5 text-zinc-400'
                            : 'text-zinc-200'
                        }`}
                      >
                        <td className="py-2.5 px-2.5 font-black whitespace-nowrap">
                          {isDone ? '✓ ' : isCurrent ? '▶ ' : ''}#{st.stage}
                        </td>
                        <td className="py-2.5 px-2.5 font-bold">${st.startBalance.toFixed(2)}</td>
                        <td className="py-2.5 px-2.5 font-black text-amber-400">{st.lot.toFixed(2)}</td>
                        <td className="py-2.5 px-2.5 text-red-400">-${st.riskDollar.toFixed(2)}</td>
                        <td className="py-2.5 px-2.5 text-red-300/90">${st.lossBalance.toFixed(2)}</td>
                        <td className="py-2.5 px-2.5 text-emerald-400 font-bold">${st.targetBalance.toFixed(2)}</td>
                        <td className="py-2.5 px-2.5 text-purple-300">{st.neededPoints}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* ================= 2. RAZGON KUNDALIGI (TRACKER) ================= */}
      <div className="bg-zinc-900/80 border border-zinc-800 rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
            <Target className="w-4 h-4" /> Razgon Kundaligi
          </h3>
          <span className="text-xs font-mono font-black text-amber-300">{progressPct}%</span>
        </div>

        {/* Celebration when target reached */}
        {isTargetReached && (
          <div className="bg-gradient-to-r from-emerald-500/20 via-amber-500/20 to-purple-500/20 border border-emerald-400/60 rounded-2xl p-4 text-center space-y-1.5 animate-bounce shadow-xl shadow-emerald-500/15">
            <Award className="w-7 h-7 text-amber-400 mx-auto" />
            <div className="text-sm font-black text-emerald-300">
              🎉 Maqsadga yetdingiz! Yarmini yechib olish tavsiya etiladi
            </div>
          </div>
        )}

        {/* Red warning when dropped 50% from start */}
        {isHalfLost && (
          <div className="bg-red-950/60 border border-red-500/60 rounded-2xl p-4 flex items-center gap-3 text-xs font-black text-red-300">
            <AlertTriangle className="w-6 h-6 text-red-400 shrink-0 animate-pulse" />
            <span>⚠️ To'xtang, bugun savdo qilmang</span>
          </div>
        )}

        {/* Current balance + Rocket Progress bar */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-3">
            <label className="text-xs font-semibold text-zinc-400 shrink-0">Hozirgi balans ($):</label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={currentBalanceInput}
              onChange={(e) => setCurrentBalanceInput(e.target.value)}
              className="w-36 bg-zinc-950 border border-amber-500/40 rounded-xl px-3 py-2 text-right text-sm text-amber-300 font-mono font-black focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="relative pt-3 pb-1">
            <div className="w-full h-3.5 bg-zinc-950 rounded-full overflow-hidden border border-zinc-800">
              <div
                className="h-full bg-gradient-to-r from-amber-500 via-orange-500 to-emerald-400 rounded-full transition-all duration-700"
                style={{ width: `${Math.max(4, progressPct)}%` }}
              ></div>
            </div>
            <div
              className="absolute top-0.5 -translate-x-1/2 w-8 h-8 rounded-full bg-zinc-950 border border-amber-400 shadow-lg shadow-amber-500/35 flex items-center justify-center transition-all duration-700"
              style={{ left: `${Math.min(95, Math.max(5, progressPct))}%` }}
            >
              <Rocket className="w-4 h-4 text-amber-400" />
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
            <span>Boshlash: ${startBalanceNum.toFixed(2)}</span>
            <span className="text-white font-bold">Hozir: ${currentBalanceNum.toFixed(2)}</span>
            <span className="text-emerald-400 font-bold">Maqsad: ${targetBalanceNum.toFixed(2)}</span>
          </div>
        </div>

        {/* Add Win / Loss Controls */}
        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Bitim natijasi summasi ($)</label>
              <input
                type="number"
                min={0.01}
                step="0.01"
                value={tradeAmountInput}
                onChange={(e) => setTradeAmountInput(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-sm text-white font-mono font-bold focus:border-amber-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-zinc-400 mb-1">Izoh (ixtiyoriy)</label>
              <input
                type="text"
                value={tradeNoteInput}
                onChange={(e) => setTradeNoteInput(e.target.value)}
                placeholder="Masalan: SMC BOS setup"
                className="w-full bg-zinc-900 border border-zinc-800 rounded-xl px-3 py-2.5 text-xs text-white focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleAddTrade('win')}
              className="py-3 bg-emerald-500 hover:bg-emerald-400 text-black font-black text-xs rounded-xl flex items-center justify-center shadow-lg shadow-emerald-500/20 transition-colors"
            >
              + Yutuq
            </button>
            <button
              type="button"
              onClick={() => handleAddTrade('loss')}
              className="py-3 bg-red-600 hover:bg-red-500 text-white font-black text-xs rounded-xl flex items-center justify-center shadow-lg shadow-red-600/20 transition-colors"
            >
              - Zarar
            </button>
          </div>
        </div>

        {/* Razgon Trade History */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-300">Bitimlar tarixi ({trades.length})</span>
            {trades.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setTrades([]);
                  saveLocalRazgonTrades([]);
                }}
                className="text-[10px] font-bold text-red-400 hover:underline"
              >
                Tozalash
              </button>
            )}
          </div>
          {trades.length === 0 ? (
            <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 text-center text-[11px] text-zinc-500">
              Hozircha razgon bitimlari kiritilmagan.
            </div>
          ) : (
            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {trades.map((tr) => (
                <div
                  key={tr.id}
                  className="bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        tr.type === 'win'
                          ? 'bg-emerald-500/20 text-emerald-400'
                          : 'bg-red-500/20 text-red-400'
                      }`}
                    >
                      {tr.type === 'win' ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                    </span>
                    <div>
                      <div className="font-bold text-white flex items-center gap-1.5">
                        <span>{tr.pair}</span>
                        <span
                          className={`font-mono font-black ${
                            tr.type === 'win' ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {tr.type === 'win' ? '+' : '-'}${tr.amount.toFixed(2)}
                        </span>
                      </div>
                      <div className="text-[10px] text-zinc-500 font-mono">
                        {tr.date} • Yangi balans: ${tr.newBalance.toFixed(2)}
                      </div>
                      {tr.note && (
                        <div className="text-[10px] text-amber-300/80 mt-0.5">{tr.note}</div>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteTrade(tr.id)}
                    className="p-1.5 text-zinc-500 hover:text-red-400 transition-colors"
                    title="O'chirish"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ================= 3. CONNECT WITH ROBOT (75%+ filter) ================= */}
      <div className="bg-gradient-to-br from-zinc-900 to-purple-950/25 border border-amber-500/40 rounded-3xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
            <Bot className="w-4 h-4" /> Robot bilan Razgon Signali
          </h3>
          <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 font-mono">
            Tavsiya lot: {activeStage ? activeStage.lot.toFixed(2) : '0.01'}
          </span>
        </div>

        <button
          type="button"
          onClick={handleFindSignal}
          disabled={isFindingSignal || liveStatus !== 'success'}
          className="w-full py-3.5 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-600 text-black font-black text-xs rounded-2xl shadow-lg shadow-amber-500/25 hover:opacity-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${isFindingSignal ? 'animate-spin' : ''}`} />
          <span>
            {isFindingSignal
              ? "🤖 AI 75%+ kuchli signal izlayapti..."
              : 'Razgon uchun signal topish'}
          </span>
        </button>

        {signalNotice && (
          <div className="bg-amber-500/15 border border-amber-500/40 rounded-2xl px-4 py-3 text-xs font-bold text-amber-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{signalNotice}</span>
          </div>
        )}

        {razgonRobotSignal && (
          <div
            className={`bg-zinc-950 border rounded-2xl p-4 space-y-3 ${
              razgonRobotSignal.signal === 'BUY'
                ? 'border-emerald-500/50'
                : 'border-red-500/50'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-white">🚀 {razgonRobotSignal.pair}</span>
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-[10px] font-black border ${
                    razgonRobotSignal.signal === 'BUY'
                      ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                      : 'bg-red-500/20 text-red-400 border-red-500/40'
                  }`}
                >
                  {razgonRobotSignal.signal}
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[10px] font-mono font-bold">
                  Ishonch: {razgonRobotSignal.confidence}%
                </span>
              </div>
              <span className="text-[10px] font-black px-2.5 py-1 rounded-lg bg-amber-500 text-black font-mono">
                Bosqich #{razgonRobotSignal.stageNumber} • Lot: {razgonRobotSignal.recommendedLot}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-mono">
              <div className="bg-zinc-900/70 rounded-xl p-2">
                <span className="text-[10px] text-zinc-500 block font-sans">Entry</span>
                <span className="text-white font-bold">{razgonRobotSignal.entry}</span>
              </div>
              <div className="bg-zinc-900/70 rounded-xl p-2">
                <span className="text-[10px] text-zinc-500 block font-sans">SL</span>
                <span className="text-red-400 font-bold">{razgonRobotSignal.stopLoss}</span>
              </div>
              <div className="bg-zinc-900/70 rounded-xl p-2">
                <span className="text-[10px] text-zinc-500 block font-sans">TP1 / TP2</span>
                <span className="text-emerald-400 font-bold text-[11px]">
                  {razgonRobotSignal.takeProfit1} / {razgonRobotSignal.takeProfit2}
                </span>
              </div>
            </div>

            <div className="text-xs text-zinc-300 leading-relaxed bg-zinc-900/60 rounded-xl p-3 border border-zinc-800">
              {razgonRobotSignal.reason}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  const txt = `🚀 DEPOZIT RAZGON SIGNAL\n${razgonRobotSignal.pair} ${razgonRobotSignal.signal} (${razgonRobotSignal.confidence}%)\nTavsiya lot: ${razgonRobotSignal.recommendedLot} (Bosqich #${razgonRobotSignal.stageNumber})\nEntry: ${razgonRobotSignal.entry}\nSL: ${razgonRobotSignal.stopLoss}\nTP1: ${razgonRobotSignal.takeProfit1} | TP2: ${razgonRobotSignal.takeProfit2}`;
                  navigator.clipboard.writeText(txt);
                  setCopiedSig(true);
                  setTimeout(() => setCopiedSig(false), 2000);
                }}
                className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white rounded-lg flex items-center gap-1.5"
              >
                {copiedSig ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedSig ? 'Nusxalandi!' : 'Nusxalash'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ================= 4. RAZGON QOIDALARI CARD ================= */}
      <div className="bg-zinc-900/80 border border-purple-500/30 rounded-3xl p-5 space-y-3">
        <h3 className="text-sm font-extrabold text-amber-400 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Razgon Qoidalari
        </h3>
        <div className="space-y-2">
          {[
            'Kuniga maksimum 2 bitim',
            '2 ketma-ket zarar = kun tugadi',
            'Faqat ishonch 75%+ signalda kirish',
            "SL har doim qo'yiladi, SL siz razgon yo'q",
            'Maqsadga yetganda yarmini yechish',
            'Avval demo hisobda sinash',
          ].map((rule, i) => (
            <div
              key={i}
              className="bg-zinc-950 border border-zinc-800 rounded-xl px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-zinc-200"
            >
              <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 text-[10px] font-black flex items-center justify-center shrink-0">
                {i + 1}
              </span>
              <span>{rule}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ================= 5. RED DISCLAIMER ================= */}
      <div className="bg-red-950/50 border border-red-500/60 rounded-2xl p-4 flex items-start gap-2.5 text-xs font-bold text-red-300">
        <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
        <span>
          Razgon yuqori risk. Butun depozit yo'qolishi mumkin. Faqat yo'qotsangiz ham bo'ladigan pul bilan qiling.
        </span>
      </div>
    </div>
  );
}
