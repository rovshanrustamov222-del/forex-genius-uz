export interface TickerItem {
  symbol: string;
  name: string;
  price: number | null;
  change: number | null;
  isUp: boolean | null;
  source: string;
}

export interface PriceTick {
  price: number;
  time: string;
  ts?: number;
}

export interface CandleItem {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export const INITIAL_TICKERS: TickerItem[] = [
  { symbol: 'XAUUSD', name: 'Gold', price: null, change: null, isUp: null, source: '---' },
  { symbol: 'XAGUSD', name: 'Silver', price: null, change: null, isUp: null, source: '---' },
  { symbol: 'EURUSD', name: 'Euro / USD', price: null, change: null, isUp: null, source: '---' },
  { symbol: 'GBPUSD', name: 'Pound / USD', price: null, change: null, isUp: null, source: '---' },
  { symbol: 'USDJPY', name: 'USD / Yen', price: null, change: null, isUp: null, source: '---' },
  { symbol: 'AUDUSD', name: 'AUD / USD', price: null, change: null, isUp: null, source: '---' },
  { symbol: 'BTCUSD', name: 'Bitcoin', price: null, change: null, isUp: null, source: '---' },
  { symbol: 'ETHUSD', name: 'Ethereum', price: null, change: null, isUp: null, source: '---' },
];

const LS_LAST_TICKERS_KEY = 'forex_last_tickers_v1';
const LS_PRICE_HISTORY_KEY = 'forex_price_history_v1';
const LS_FG_BTC_KEY = 'fg_btc';
const LS_FG_ETH_KEY = 'fg_eth';

function readSavedCryptoPrice(key: string): { price: number | null; change: number | null; source: string } {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { price: null, change: null, source: '---' };
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      const obj = JSON.parse(trimmed);
      const p = Number(obj?.price);
      const c = Number(obj?.change);
      if (Number.isFinite(p) && p > 0) {
        return {
          price: Number(p.toFixed(2)),
          change: Number.isFinite(c) ? Number(c.toFixed(2)) : null,
          source: typeof obj?.source === 'string' && obj.source ? obj.source : 'CoinGecko',
        };
      }
    } else {
      const p = parseFloat(trimmed);
      if (Number.isFinite(p) && p > 0) {
        return { price: Number(p.toFixed(2)), change: null, source: 'CoinGecko' };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { price: null, change: null, source: '---' };
}

function saveCryptoKey(key: string, price: number | null): void {
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return;
  try {
    localStorage.setItem(key, String(Number(price.toFixed(2))));
  } catch {
    // ignore storage quota errors
  }
}

export function getStoredTickers(): TickerItem[] {
  try {
    const raw = localStorage.getItem(LS_LAST_TICKERS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    const bySymbol = new Map<string, any>();
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item && typeof item.symbol === 'string') {
          bySymbol.set(item.symbol, item);
        }
      }
    }

    const fgBtc = readSavedCryptoPrice(LS_FG_BTC_KEY);
    const fgEth = readSavedCryptoPrice(LS_FG_ETH_KEY);

    return INITIAL_TICKERS.map((base) => {
      const saved = bySymbol.get(base.symbol);
      const savedPrice =
        saved && typeof saved.price === 'number' && Number.isFinite(saved.price) && saved.price > 0
          ? saved.price
          : null;
      const savedChange =
        saved && typeof saved.change === 'number' && Number.isFinite(saved.change)
          ? saved.change
          : null;
      const savedSource =
        savedPrice !== null && typeof saved?.source === 'string' && saved.source ? saved.source : '---';

      if (base.symbol === 'BTCUSD' && fgBtc.price !== null) {
        const price = savedPrice ?? fgBtc.price;
        const change = savedChange ?? fgBtc.change;
        const source = savedSource !== '---' ? savedSource : fgBtc.source;
        return {
          symbol: base.symbol,
          name: base.name,
          price,
          change,
          isUp: change !== null ? change >= 0 : (typeof saved?.isUp === 'boolean' ? saved.isUp : null),
          source,
        };
      }

      if (base.symbol === 'ETHUSD' && fgEth.price !== null) {
        const price = savedPrice ?? fgEth.price;
        const change = savedChange ?? fgEth.change;
        const source = savedSource !== '---' ? savedSource : fgEth.source;
        return {
          symbol: base.symbol,
          name: base.name,
          price,
          change,
          isUp: change !== null ? change >= 0 : (typeof saved?.isUp === 'boolean' ? saved.isUp : null),
          source,
        };
      }

      if (!saved) return base;
      return {
        symbol: base.symbol,
        name: base.name,
        price: savedPrice,
        change: savedChange,
        isUp: savedChange !== null ? savedChange >= 0 : (typeof saved.isUp === 'boolean' ? saved.isUp : null),
        source: savedSource,
      };
    });
  } catch {
    return INITIAL_TICKERS;
  }
}

export function saveStoredTickers(tickers: TickerItem[]): void {
  try {
    localStorage.setItem(LS_LAST_TICKERS_KEY, JSON.stringify(tickers));
    const btc = tickers.find((t) => t.symbol === 'BTCUSD');
    const eth = tickers.find((t) => t.symbol === 'ETHUSD');
    if (btc && typeof btc.price === 'number' && btc.price > 0) {
      saveCryptoKey(LS_FG_BTC_KEY, btc.price);
    }
    if (eth && typeof eth.price === 'number' && eth.price > 0) {
      saveCryptoKey(LS_FG_ETH_KEY, eth.price);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function getStoredPriceHistory(): Record<string, PriceTick[]> {
  try {
    const raw = localStorage.getItem(LS_PRICE_HISTORY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as Record<string, PriceTick[]>;
  } catch {
    return {};
  }
}

export function saveStoredPriceHistory(history: Record<string, PriceTick[]>): void {
  try {
    localStorage.setItem(LS_PRICE_HISTORY_KEY, JSON.stringify(history));
  } catch {
    // ignore storage quota errors
  }
}

async function fetchJsonTimed(url: string, timeoutMs = 7000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function getDecimals(symbol: string): number {
  return ['EURUSD', 'GBPUSD', 'AUDUSD'].includes(symbol.toUpperCase()) ? 4 : 2;
}

export async function fetchCryptoPrices(prevTickers: TickerItem[]): Promise<{
  updates: Partial<Record<'BTCUSD' | 'ETHUSD', TickerItem>>;
  anyFreshSuccess: boolean;
  timeNow: string;
}> {
  const storedFallback = getStoredTickers();
  const prevBtc =
    prevTickers.find((t) => t.symbol === 'BTCUSD' && typeof t.price === 'number' && t.price > 0) ||
    storedFallback.find((t) => t.symbol === 'BTCUSD');
  const prevEth =
    prevTickers.find((t) => t.symbol === 'ETHUSD' && typeof t.price === 'number' && t.price > 0) ||
    storedFallback.find((t) => t.symbol === 'ETHUSD');

  let btcPrice: number | null = null;
  let btcChange: number | null = null;
  let btcSource = '';

  let ethPrice: number | null = null;
  let ethChange: number | null = null;
  let ethSource = '';

  // 1. Try CoinGecko free API
  try {
    const cgData = await fetchJsonTimed(
      'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true',
      8000
    );
    const b = parseFloat(String(cgData?.bitcoin?.usd));
    const bc = parseFloat(String(cgData?.bitcoin?.usd_24h_change));
    if (Number.isFinite(b) && b > 0) {
      btcPrice = Number(b.toFixed(2));
      btcChange = Number.isFinite(bc) ? Number(bc.toFixed(2)) : null;
      btcSource = 'CoinGecko';
    }

    const e = parseFloat(String(cgData?.ethereum?.usd));
    const ec = parseFloat(String(cgData?.ethereum?.usd_24h_change));
    if (Number.isFinite(e) && e > 0) {
      ethPrice = Number(e.toFixed(2));
      ethChange = Number.isFinite(ec) ? Number(ec.toFixed(2)) : null;
      ethSource = 'CoinGecko';
    }
  } catch {
    // CoinGecko failed, will fall back to Kraken below
  }

  // 2. Fallback Kraken if CoinGecko failed for BTC or ETH
  if (btcPrice === null || ethPrice === null) {
    try {
      const krakenData = await fetchJsonTimed(
        'https://api.kraken.com/0/public/Ticker?pair=XBTUSD,ETHUSD',
        8000
      );
      const result = krakenData?.result;
      const krBtc = parseFloat(String(result?.XXBTZUSD?.c?.[0] ?? result?.XBTUSD?.c?.[0]));
      const krEth = parseFloat(String(result?.XETHZUSD?.c?.[0] ?? result?.ETHUSD?.c?.[0]));

      if (btcPrice === null && Number.isFinite(krBtc) && krBtc > 0) {
        btcPrice = Number(krBtc.toFixed(2));
        btcSource = 'Kraken';
      }
      if (ethPrice === null && Number.isFinite(krEth) && krEth > 0) {
        ethPrice = Number(krEth.toFixed(2));
        ethSource = 'Kraken';
      }
    } catch {
      // Kraken also failed; preserve previous/localStorage price
    }
  }

  const updates: Partial<Record<'BTCUSD' | 'ETHUSD', TickerItem>> = {};
  let anyFreshSuccess = false;

  if (btcPrice !== null && btcPrice > 0) {
    anyFreshSuccess = true;
    saveCryptoKey(LS_FG_BTC_KEY, btcPrice);
    updates.BTCUSD = {
      symbol: 'BTCUSD',
      name: 'Bitcoin',
      price: btcPrice,
      change: btcChange !== null ? btcChange : (prevBtc?.change ?? null),
      isUp: btcChange !== null ? btcChange >= 0 : (prevBtc?.isUp ?? null),
      source: btcSource || 'CoinGecko',
    };
  }

  if (ethPrice !== null && ethPrice > 0) {
    anyFreshSuccess = true;
    saveCryptoKey(LS_FG_ETH_KEY, ethPrice);
    updates.ETHUSD = {
      symbol: 'ETHUSD',
      name: 'Ethereum',
      price: ethPrice,
      change: ethChange !== null ? ethChange : (prevEth?.change ?? null),
      isUp: ethChange !== null ? ethChange >= 0 : (prevEth?.isUp ?? null),
      source: ethSource || 'CoinGecko',
    };
  }

  const timeNow = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return {
    updates,
    anyFreshSuccess,
    timeNow,
  };
}

export async function fetchPublicLivePrices(prevTickers: TickerItem[]): Promise<{
  tickers: TickerItem[];
  anyFreshSuccess: boolean;
  hasAnyKnownPrice: boolean;
  activeSource: string;
  timeNow: string;
}> {
  const storedFallback = getStoredTickers();
  const prevBySymbol = new Map<string, TickerItem>();
  for (const t of storedFallback) prevBySymbol.set(t.symbol, t);
  for (const t of prevTickers) {
    if (typeof t.price === 'number' && Number.isFinite(t.price) && t.price > 0) {
      prevBySymbol.set(t.symbol, t);
    }
  }

  const updates = new Map<string, Partial<TickerItem>>();
  const activeSources: string[] = [];

  const xauTask = (async () => {
    const data = await fetchJsonTimed('https://api.gold-api.com/price/XAU');
    const p = parseFloat(String(data?.price));
    if (!Number.isFinite(p) || p <= 0) throw new Error('Invalid XAU payload');
    updates.set('XAUUSD', {
      price: Number(p.toFixed(2)),
      change: null,
      isUp: null,
      source: 'Gold API',
    });
    if (!activeSources.includes('Gold API')) activeSources.push('Gold API');
  })();

  const xagTask = (async () => {
    const data = await fetchJsonTimed('https://api.gold-api.com/price/XAG');
    const p = parseFloat(String(data?.price));
    if (!Number.isFinite(p) || p <= 0) throw new Error('Invalid XAG payload');
    updates.set('XAGUSD', {
      price: Number(p.toFixed(2)),
      change: null,
      isUp: null,
      source: 'Gold API',
    });
    if (!activeSources.includes('Gold API')) activeSources.push('Gold API');
  })();

  const fxTask = (async () => {
    const data = await fetchJsonTimed('https://open.er-api.com/v6/latest/USD');
    const rates = data?.rates;
    if (!rates || typeof rates !== 'object') throw new Error('Invalid ER-API payload');

    const eur = Number(rates.EUR);
    const gbp = Number(rates.GBP);
    const aud = Number(rates.AUD);
    const jpy = Number(rates.JPY);

    if (Number.isFinite(eur) && eur > 0) {
      updates.set('EURUSD', { price: Number((1 / eur).toFixed(4)), change: null, isUp: null, source: 'ER-API' });
    }
    if (Number.isFinite(gbp) && gbp > 0) {
      updates.set('GBPUSD', { price: Number((1 / gbp).toFixed(4)), change: null, isUp: null, source: 'ER-API' });
    }
    if (Number.isFinite(aud) && aud > 0) {
      updates.set('AUDUSD', { price: Number((1 / aud).toFixed(4)), change: null, isUp: null, source: 'ER-API' });
    }
    if (Number.isFinite(jpy) && jpy > 0) {
      updates.set('USDJPY', { price: Number(jpy.toFixed(2)), change: null, isUp: null, source: 'ER-API' });
    }
    if (!activeSources.includes('ER-API')) activeSources.push('ER-API');
  })();

  await Promise.allSettled([xauTask, xagTask, fxTask]);

  const anyFreshSuccess = updates.size > 0;
  const nextTickers: TickerItem[] = INITIAL_TICKERS.map((base) => {
    const fresh = updates.get(base.symbol);
    const fallback = prevBySymbol.get(base.symbol) || base;
    if (fresh && typeof fresh.price === 'number' && Number.isFinite(fresh.price) && fresh.price > 0) {
      return {
        symbol: base.symbol,
        name: base.name,
        price: fresh.price,
        change: fresh.change !== undefined ? fresh.change : fallback.change,
        isUp: fresh.isUp !== undefined ? fresh.isUp : fallback.isUp,
        source: fresh.source || fallback.source,
      };
    }
    return {
      symbol: base.symbol,
      name: base.name,
      price: fallback.price,
      change: fallback.change,
      isUp: fallback.isUp,
      source: fallback.source,
    };
  });

  const hasAnyKnownPrice = nextTickers.some(
    (t) => typeof t.price === 'number' && Number.isFinite(t.price) && t.price > 0
  );

  if (hasAnyKnownPrice) {
    saveStoredTickers(nextTickers);
  }

  const timeNow = new Date().toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const activeSource =
    activeSources.length > 0
      ? activeSources.join(' • ')
      : nextTickers.find((t) => t.source && t.source !== '---')?.source || 'Cache';

  return {
    tickers: nextTickers,
    anyFreshSuccess,
    hasAnyKnownPrice,
    activeSource,
    timeNow,
  };
}

function formatUnixTime(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const COINBASE_GRANULARITY_MAP: Record<string, number> = {
  M1: 60,
  M5: 300,
  M15: 900,
  M30: 900,
  H1: 3600,
};

export function buildCandlesFromTicks(pair: string, ticks: PriceTick[]): CandleItem[] {
  const valid = (Array.isArray(ticks) ? ticks : []).filter(
    (t) => typeof t?.price === 'number' && Number.isFinite(t.price) && t.price > 0
  );
  if (valid.length === 0) return [];

  const decimals = getDecimals(pair);
  const groupSize = valid.length >= 24 ? 4 : valid.length >= 8 ? 2 : 1;
  const candles: CandleItem[] = [];

  for (let i = 0; i < valid.length; i += groupSize) {
    const chunk = valid.slice(i, i + groupSize);
    const prices = chunk.map((c) => c.price);
    const open = Number(prices[0].toFixed(decimals));
    const close = Number(prices[prices.length - 1].toFixed(decimals));
    const high = Number(Math.max(...prices).toFixed(decimals));
    const low = Number(Math.min(...prices).toFixed(decimals));
    const time = chunk[chunk.length - 1].time || '--:--';
    candles.push({ time, open, high, low, close });
  }

  return candles.slice(-100);
}

export async function fetchPublicCandles(
  rawPair: string,
  rawTimeframe: string
): Promise<{
  candles: CandleItem[];
  source: string;
  buildingHistory: boolean;
}> {
  const pair = String(rawPair || 'XAUUSD').toUpperCase();
  const timeframe = String(rawTimeframe || 'M15').toUpperCase();
  const decimals = getDecimals(pair);

  // 1. BTC / ETH directly from Coinbase Exchange Candles API
  if (pair === 'BTCUSD' || pair === 'ETHUSD') {
    const cbProduct = pair === 'BTCUSD' ? 'BTC-USD' : 'ETH-USD';
    const granularity = COINBASE_GRANULARITY_MAP[timeframe] || 900;
    try {
      const data = await fetchJsonTimed(
        `https://api.exchange.coinbase.com/products/${cbProduct}/candles?granularity=${granularity}`,
        7000
      );
      if (Array.isArray(data) && data.length > 0) {
        const parsed = data
          .filter((row: any) => Array.isArray(row) && row.length >= 5)
          .map((row: any) => {
            const ts = Number(row[0]);
            const low = Number(Number(row[1]).toFixed(decimals));
            const high = Number(Number(row[2]).toFixed(decimals));
            const open = Number(Number(row[3]).toFixed(decimals));
            const close = Number(Number(row[4]).toFixed(decimals));
            return { ts, time: formatUnixTime(ts), open, high, low, close };
          })
          .filter(
            (c) =>
              Number.isFinite(c.ts) &&
              Number.isFinite(c.open) &&
              Number.isFinite(c.high) &&
              Number.isFinite(c.low) &&
              Number.isFinite(c.close)
          )
          .sort((a, b) => a.ts - b.ts)
          .slice(-100)
          .map(({ time, open, high, low, close }) => ({ time, open, high, low, close }));

        if (parsed.length > 0) {
          return { candles: parsed, source: 'Coinbase Candles', buildingHistory: false };
        }
      }
    } catch {
      // fall through to backend/tick fallback
    }
  }

  // 2. Try backend /api/candles if server is available (e.g. Yahoo Finance)
  try {
    const res = await fetch(
      `/api/candles?pair=${encodeURIComponent(pair)}&timeframe=${encodeURIComponent(timeframe)}`,
      { cache: 'no-store', headers: { Accept: 'application/json' } }
    );
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      const data = await res.json();
      if (data?.success && Array.isArray(data.candles) && data.candles.length > 0) {
        return {
          candles: data.candles,
          source: data.source || 'Live Candles',
          buildingHistory: false,
        };
      }
    }
  } catch {
    // fall through to localStorage ticks
  }

  // 3. Fallback: build candles from stored live price ticks in localStorage
  const storedHistory = getStoredPriceHistory();
  const pairTicks = storedHistory[pair] || [];
  const tickCandles = buildCandlesFromTicks(pair, pairTicks);

  return {
    candles: tickCandles,
    source: 'Jonli tiklar',
    buildingHistory: true,
  };
}

export interface LiveRazgonStatus {
  loaded: boolean;
  pair: string;
  currentPrice: string;
  numericPrice: number | null;
  move5m: number | null;
  move5mFormatted: string;
  threshold: number;
  direction: 'BUY' | 'SELL' | 'Kutilmoqda';
  razgonStatus: 'RAZGON TAYYOR' | 'RAZGON YAQIN' | "RAZGON YO'Q";
  triggerPrice: string;
  entry: string;
  stopLoss: string;
  takeProfit: string;
  confidence: number;
  tickCount5m: number;
  source: string;
}

export function formatLivePrice(pair: string, price: number): string {
  const decimals = getDecimals(pair);
  return price.toFixed(decimals);
}

function getRazgonOffsets(pair: string, price: number): {
  moveThreshold: number;
  triggerOffset: number;
  slOffset: number;
  tpOffset: number;
} {
  const sym = pair.toUpperCase();
  if (sym === 'XAUUSD') {
    return {
      moveThreshold: 3.0,
      triggerOffset: 0.3,
      slOffset: 1.2,
      tpOffset: 1.8,
    };
  }
  if (sym === 'XAGUSD') {
    return {
      moveThreshold: 0.15,
      triggerOffset: 0.03,
      slOffset: 0.12,
      tpOffset: 0.18,
    };
  }
  if (['EURUSD', 'GBPUSD', 'AUDUSD'].includes(sym)) {
    return {
      moveThreshold: 0.001,
      triggerOffset: 0.0003,
      slOffset: 0.0012,
      tpOffset: 0.0018,
    };
  }
  if (sym === 'USDJPY') {
    return {
      moveThreshold: 0.1,
      triggerOffset: 0.03,
      slOffset: 0.12,
      tpOffset: 0.18,
    };
  }
  // Crypto (BTCUSD, ETHUSD) scaled proportionally to live price
  return {
    moveThreshold: Number((price * 0.001).toFixed(2)),
    triggerOffset: Number((price * 0.0001).toFixed(2)),
    slOffset: Number((price * 0.0004).toFixed(2)),
    tpOffset: Number((price * 0.0006).toFixed(2)),
  };
}

export function computeLiveRazgonStatus(
  rawPair: string,
  tickers: TickerItem[],
  priceHistory: Record<string, PriceTick[]>,
  nowTs = Date.now()
): LiveRazgonStatus {
  const pair = String(rawPair || 'XAUUSD').toUpperCase();
  const ticker = Array.isArray(tickers) ? tickers.find((t) => t.symbol === pair) : undefined;
  const price = ticker?.price;

  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
    return {
      loaded: false,
      pair,
      currentPrice: 'Narx yuklanmoqda',
      numericPrice: null,
      move5m: null,
      move5mFormatted: '---',
      threshold: pair === 'XAUUSD' ? 3 : 0,
      direction: 'Kutilmoqda',
      razgonStatus: "RAZGON YO'Q",
      triggerPrice: '---',
      entry: '---',
      stopLoss: '---',
      takeProfit: '---',
      confidence: 0,
      tickCount5m: 0,
      source: ticker?.source || '---',
    };
  }

  const decimals = getDecimals(pair);
  const { moveThreshold, triggerOffset, slOffset, tpOffset } = getRazgonOffsets(pair, price);

  const ticks = Array.isArray(priceHistory?.[pair]) ? priceHistory[pair] : [];
  const fiveMinAgo = nowTs - 5 * 60 * 1000;
  const recent5mTicks = ticks.filter(
    (t) =>
      typeof t?.price === 'number' &&
      Number.isFinite(t.price) &&
      t.price > 0 &&
      typeof t.ts === 'number' &&
      t.ts >= fiveMinAgo
  );

  const oldestPrice = recent5mTicks.length > 0 ? recent5mTicks[0].price : price;
  const move5m = Number((price - oldestPrice).toFixed(decimals));
  const absMove = Math.abs(move5m);

  let direction: 'BUY' | 'SELL' | 'Kutilmoqda' = 'Kutilmoqda';
  if (move5m >= moveThreshold) {
    direction = 'BUY';
  } else if (move5m <= -moveThreshold) {
    direction = 'SELL';
  }

  let razgonStatus: 'RAZGON TAYYOR' | 'RAZGON YAQIN' | "RAZGON YO'Q" = "RAZGON YO'Q";
  if (direction === 'BUY' || direction === 'SELL') {
    razgonStatus = 'RAZGON TAYYOR';
  } else if (absMove >= moveThreshold * 0.6) {
    razgonStatus = 'RAZGON YAQIN';
  }

  let triggerPrice = '---';
  let stopLoss = '---';
  let takeProfit = '---';
  let confidence = Math.min(65, Math.round((absMove / Math.max(moveThreshold, 0.0001)) * 60));

  if (direction === 'BUY') {
    triggerPrice = (price + triggerOffset).toFixed(decimals);
    stopLoss = (price - slOffset).toFixed(decimals);
    takeProfit = (price + tpOffset).toFixed(decimals);
    confidence = Math.min(95, Math.round(70 + ((absMove - moveThreshold) / Math.max(moveThreshold, 0.0001)) * 20));
  } else if (direction === 'SELL') {
    triggerPrice = (price - triggerOffset).toFixed(decimals);
    stopLoss = (price + slOffset).toFixed(decimals);
    takeProfit = (price - tpOffset).toFixed(decimals);
    confidence = Math.min(95, Math.round(70 + ((absMove - moveThreshold) / Math.max(moveThreshold, 0.0001)) * 20));
  }

  return {
    loaded: true,
    pair,
    currentPrice: price.toFixed(decimals),
    numericPrice: price,
    move5m,
    move5mFormatted: `${move5m >= 0 ? '+' : ''}${move5m.toFixed(decimals)}`,
    threshold: moveThreshold,
    direction,
    razgonStatus,
    triggerPrice,
    entry: price.toFixed(decimals),
    stopLoss,
    takeProfit,
    confidence,
    tickCount5m: recent5mTicks.length,
    source: ticker?.source || '---',
  };
}

