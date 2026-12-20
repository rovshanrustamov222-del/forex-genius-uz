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

export function getStoredTickers(): TickerItem[] {
  try {
    const raw = localStorage.getItem(LS_LAST_TICKERS_KEY);
    if (!raw) return INITIAL_TICKERS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return INITIAL_TICKERS;

    const bySymbol = new Map<string, any>();
    for (const item of parsed) {
      if (item && typeof item.symbol === 'string') {
        bySymbol.set(item.symbol, item);
      }
    }

    return INITIAL_TICKERS.map((base) => {
      const saved = bySymbol.get(base.symbol);
      if (!saved) return base;
      const numPrice = typeof saved.price === 'number' && Number.isFinite(saved.price) && saved.price > 0
        ? saved.price
        : null;
      const numChange = typeof saved.change === 'number' && Number.isFinite(saved.change)
        ? saved.change
        : null;
      return {
        symbol: base.symbol,
        name: base.name,
        price: numPrice,
        change: numChange,
        isUp: numChange !== null ? numChange >= 0 : (typeof saved.isUp === 'boolean' ? saved.isUp : null),
        source: numPrice !== null && typeof saved.source === 'string' && saved.source ? saved.source : '---',
      };
    });
  } catch {
    return INITIAL_TICKERS;
  }
}

export function saveStoredTickers(tickers: TickerItem[]): void {
  try {
    localStorage.setItem(LS_LAST_TICKERS_KEY, JSON.stringify(tickers));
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

  const fetchCryptoPair = async (
    cbProduct: 'BTC-USD' | 'ETH-USD',
    krakenPair: 'XBTUSD' | 'ETHUSD'
  ): Promise<{ price: number; source: string }> => {
    try {
      const data = await fetchJsonTimed(
        `https://api.exchange.coinbase.com/products/${cbProduct}/ticker`
      );
      const p = parseFloat(String(data?.price));
      if (Number.isFinite(p) && p > 0) {
        return { price: Number(p.toFixed(2)), source: 'Coinbase' };
      }
      throw new Error(`Invalid Coinbase payload for ${cbProduct}`);
    } catch {
      const data = await fetchJsonTimed(
        `https://api.kraken.com/0/public/Ticker?pair=${krakenPair}`
      );
      const resultObj = data?.result;
      const firstKey =
        resultObj && typeof resultObj === 'object' ? Object.keys(resultObj)[0] : undefined;
      const p = firstKey ? parseFloat(String(resultObj[firstKey]?.c?.[0])) : NaN;
      if (Number.isFinite(p) && p > 0) {
        return { price: Number(p.toFixed(2)), source: 'Kraken' };
      }
      throw new Error(`Invalid Kraken payload for ${krakenPair}`);
    }
  };

  const btcTask = (async () => {
    const res = await fetchCryptoPair('BTC-USD', 'XBTUSD');
    updates.set('BTCUSD', {
      price: res.price,
      change: null,
      isUp: null,
      source: res.source,
    });
    if (!activeSources.includes(res.source)) activeSources.push(res.source);
  })();

  const ethTask = (async () => {
    const res = await fetchCryptoPair('ETH-USD', 'ETHUSD');
    updates.set('ETHUSD', {
      price: res.price,
      change: null,
      isUp: null,
      source: res.source,
    });
    if (!activeSources.includes(res.source)) activeSources.push(res.source);
  })();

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

  await Promise.allSettled([btcTask, ethTask, xauTask, xagTask, fxTask]);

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
