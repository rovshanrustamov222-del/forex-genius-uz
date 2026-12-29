import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  // Initialize GoogleGenAI client server-side
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY || '',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  // Rate-limit tracking & per-pair early warning AI cache (protects Free Tier 20 req/day quota)
  let geminiRateLimitUntil = 0;
  const earlyWarningAiCache = new Map<string, { ts: number; payload: any }>();
  const EARLY_WARNING_AI_COOLDOWN_MS = 15 * 60 * 1000;

  function isRateLimitError(error: any): boolean {
    if (!error) return false;
    if (error.status === 429 || error?.error?.status === 429) return true;
    const raw = [
      error.name,
      error.message,
      error.body,
      error?.error?.code,
      error?.error?.message,
      error?.cause?.message,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return (
      raw.includes('429') ||
      raw.includes('rate limit') ||
      raw.includes('too_many_requests') ||
      raw.includes('resource_exhausted') ||
      raw.includes('ratelimiterror')
    );
  }

  function parseRetryAfterMs(error: any): number {
    const fallbackMs = 15 * 60 * 1000;
    const text = [error?.message, error?.body, error?.cause?.message]
      .filter(Boolean)
      .join(' ');
    const match = text.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/i);
    if (!match) return fallbackMs;
    const hours = parseInt(match[1] || '0', 10);
    const mins = parseInt(match[2] || '0', 10);
    const secs = parseInt(match[3] || '0', 10);
    const totalMs = (hours * 3600 + mins * 60 + secs) * 1000;
    return totalMs > 0 ? totalMs : fallbackMs;
  }

  function formatRetryUz(ms: number): string {
    const totalMins = Math.max(1, Math.round(ms / 60000));
    if (totalMins >= 60) {
      const h = Math.floor(totalMins / 60);
      const m = totalMins % 60;
      return m > 0 ? `${h} soat ${m} daqiqa` : `${h} soat`;
    }
    return `${totalMins} daqiqa`;
  }

  function handleGeminiError(res: express.Response, error: any, context: string) {
    if (isRateLimitError(error)) {
      const retryAfterMs = parseRetryAfterMs(error);
      // Pause automated background scans (capped locally at 60m so upgrades recover cleanly)
      geminiRateLimitUntil = Date.now() + Math.min(retryAfterMs, 60 * 60 * 1000);
      console.warn(`[${context}] Gemini 429 rate limit reached. Backing off automated checks for ${formatRetryUz(Math.min(retryAfterMs, 60 * 60 * 1000))}.`);
      return res.status(429).json({
        success: false,
        rateLimited: true,
        retryAfterMs: Math.min(retryAfterMs, 60 * 60 * 1000),
        error: `AI kunlik limiti tugadi (20 ta so'rov/kun). ${formatRetryUz(retryAfterMs)} dan keyin qayta urinib ko'ring yoki tarifni oshiring.`,
      });
    }
    console.error(`${context}:`, error?.message || error);
    return res.status(500).json({
      success: false,
      error: "AI ulanmadi, qayta urinib ko'ring",
    });
  }

  // API endpoint for REAL AI Forex Chart Analysis with Gemini Vision (No fake fallbacks)
  app.post('/api/analyze-chart', async (req, res) => {
    try {
      const { image, strategy, pair, livePrice, livePrices } = req.body;
      
      if (!image) {
        return res.status(400).json({ success: false, error: 'Avval grafik skrinshotini yuklang' });
      }

      const apiKey = (process.env.GEMINI_API_KEY || '').trim();
      if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
        return res.json({ success: false, comingSoon: true, error: 'Grafik tahlil tez orada' });
      }

      // Extract base64 and mime type
      const matches = image.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
      let mimeType = 'image/jpeg';
      let base64Data = image;

      if (matches && matches.length === 3) {
        mimeType = matches[1];
        base64Data = matches[2];
      }

      const selectedStrategy = strategy || 'SMC / ICT';
      const requestedPair = pair ? String(pair).toUpperCase() : '';
      const numericLive = Number(String(livePrice ?? '').replace(/[^0-9.-]/g, ''));
      const liveReferenceText =
        livePrices && typeof livePrices === 'object'
          ? Object.entries(livePrices)
              .filter(([, v]) => Number.isFinite(Number(v)) && Number(v) > 0)
              .map(([k, v]) => `${k}: ${v}`)
              .join(', ')
          : Number.isFinite(numericLive) && numericLive > 0
          ? `${requestedPair || 'Asset'}: ${numericLive}`
          : '';

      const prompt = `Look at this trading chart screenshot carefully. First READ from the image: pair name at top left, timeframe, and current price from the right price scale and from SELL/BUY buttons at bottom.${liveReferenceText ? ` Current live market prices reference: [${liveReferenceText}].` : ''} Your Entry price MUST be anchored to the real current live price visible on the chart/live reference (maximum difference 0.5%). NEVER invent or use outdated/unrelated prices. Analyze candlesticks, trend, moving average lines, support and resistance visible in image. Use selected strategy "${selectedStrategy}". Give signal BUY, SELL or KUTISH. Calculate Stop Loss and Take Profit 1,2,3 from real price levels visible on right scale. Use 4 decimals for EURUSD/GBPUSD/AUDUSD and 2 decimals for XAUUSD/XAGUSD/USDJPY/BTCUSD/ETHUSD. Write reason in Uzbek mentioning real prices from chart. Return ONLY JSON: {pair, timeframe, currentPrice, signal, confidence, entry, stopLoss, takeProfit1, takeProfit2, takeProfit3, riskReward, strategy, strategyElements, reason}`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64Data,
          },
          {
            type: 'text',
            text: prompt,
          },
        ],
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
      });

      const rawText = interaction.output_text?.trim() || '{}';
      let analysisResult;
      try {
        const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/\s*```$/, '').trim();
        analysisResult = JSON.parse(cleanJson);
      } catch (parseErr) {
        const firstBrace = rawText.indexOf('{');
        const lastBrace = rawText.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
          const jsonSub = rawText.substring(firstBrace, lastBrace + 1);
          analysisResult = JSON.parse(jsonSub);
        } else {
          throw new Error('AI javobini JSON formatida o\'qib bo\'lmadi');
        }
      }

      const detectedPair = String(analysisResult.pair || requestedPair || '').toUpperCase().replace(/[^A-Z]/g, '');
      const decimals = ['EURUSD', 'GBPUSD', 'AUDUSD'].includes(detectedPair) ? 4 : 2;
      const mappedLive =
        livePrices && typeof livePrices === 'object' && detectedPair && Number.isFinite(Number(livePrices[detectedPair]))
          ? Number(livePrices[detectedPair])
          : Number.isFinite(numericLive) && numericLive > 0
          ? numericLive
          : NaN;

      // Validate currentPrice & entry against live price (or chart price if no live map match)
      const currParsed = parseFloat(String(analysisResult.currentPrice || '').replace(/[^0-9.]/g, ''));
      const anchorCurr = Number.isFinite(mappedLive) && mappedLive > 0 ? mappedLive : currParsed;
      if (Number.isFinite(anchorCurr) && anchorCurr > 0) {
        analysisResult.currentPrice = anchorCurr.toFixed(decimals);
        const entParsed = parseFloat(String(analysisResult.entry || '').replace(/[^0-9.]/g, ''));
        if (!Number.isFinite(entParsed) || Math.abs(entParsed - anchorCurr) / anchorCurr > 0.01) {
          analysisResult.entry = anchorCurr.toFixed(decimals);
        }
      }

      analysisResult.strategy = analysisResult.strategy || selectedStrategy;
      analysisResult.strategyElements = Array.isArray(analysisResult.strategyElements) 
        ? analysisResult.strategyElements 
        : [String(analysisResult.strategyElements || 'Order Block va Support darajasi aniqlandi')];

      res.json({ success: true, analysis: analysisResult });
    } catch (error: any) {
      const msg = String(error?.message || error || '').toLowerCase();
      if (msg.includes('api key') || msg.includes('api_key') || msg.includes('unauthorized') || error?.status === 401 || error?.status === 403) {
        return res.json({ success: false, comingSoon: true, error: 'Grafik tahlil tez orada' });
      }
      return handleGeminiError(res, error, 'Real Gemini Vision Error');
    }
  });

  // Helper for fetching real historical candles (Coinbase for BTC/ETH, Yahoo Finance for Metals/FX)
  const YAHOO_SYMBOL_MAP: Record<string, string> = {
    XAUUSD: 'GC=F',
    XAGUSD: 'SI=F',
    EURUSD: 'EURUSD=X',
    GBPUSD: 'GBPUSD=X',
    USDJPY: 'JPY=X',
    AUDUSD: 'AUDUSD=X',
  };

  const TF_CONFIG_MAP: Record<string, { granularity: number; yahooInterval: string; yahooRange?: string }> = {
    M1: { granularity: 60, yahooInterval: '1m', yahooRange: '1d' },
    M5: { granularity: 300, yahooInterval: '5m', yahooRange: '5d' },
    M15: { granularity: 900, yahooInterval: '15m', yahooRange: '5d' },
    M30: { granularity: 1800, yahooInterval: '30m', yahooRange: '5d' },
    H1: { granularity: 3600, yahooInterval: '60m', yahooRange: '5d' },
  };

  const formatCandleTime = (unixSeconds: number): string => {
    const d = new Date(unixSeconds * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  async function fetchCandlesForPair(
    rawPair: string,
    rawTimeframe: string
  ): Promise<{
    pair: string;
    timeframe: string;
    source: string;
    count: number;
    candles: Array<{ time: string; open: number; high: number; low: number; close: number }>;
  }> {
    const pair = String(rawPair || 'XAUUSD').toUpperCase();
    const timeframe = String(rawTimeframe || 'M15').toUpperCase();
    const tfCfg = TF_CONFIG_MAP[timeframe] || TF_CONFIG_MAP.M15;
    const decimals = ['EURUSD', 'GBPUSD', 'AUDUSD'].includes(pair) ? 4 : 2;

    let candles: Array<{ time: string; ts: number; open: number; high: number; low: number; close: number }> = [];
    let source = '';

    if (pair === 'BTCUSD' || pair === 'ETHUSD') {
      const cbPair = pair === 'BTCUSD' ? 'BTC-USD' : 'ETH-USD';
      const cbGranularity = tfCfg.granularity === 1800 ? 900 : tfCfg.granularity;
      const url = `https://api.exchange.coinbase.com/products/${cbPair}/candles?granularity=${cbGranularity}`;
      const data = await fetchJsonWithTimeout(url, 8000);
      if (!Array.isArray(data) || data.length === 0) {
        throw new Error('Coinbase candles empty');
      }
      candles = data
        .filter((row: any) => Array.isArray(row) && row.length >= 5)
        .map((row: any) => {
          const ts = Number(row[0]);
          const low = Number(Number(row[1]).toFixed(decimals));
          const high = Number(Number(row[2]).toFixed(decimals));
          const open = Number(Number(row[3]).toFixed(decimals));
          const close = Number(Number(row[4]).toFixed(decimals));
          return { time: formatCandleTime(ts), ts, open, high, low, close };
        })
        .filter((c) => Number.isFinite(c.ts) && Number.isFinite(c.open) && Number.isFinite(c.high) && Number.isFinite(c.low) && Number.isFinite(c.close))
        .sort((a, b) => a.ts - b.ts)
        .slice(-100);
      source = 'Coinbase Candles';
    } else {
      const yahooSymbol = YAHOO_SYMBOL_MAP[pair];
      if (!yahooSymbol) {
        throw new Error('Shamlar tarixi yuklanmadi');
      }
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?interval=${tfCfg.yahooInterval}&range=${tfCfg.yahooRange || '5d'}`;
      const data = await fetchJsonWithTimeout(url, 8000);
      const result = data?.chart?.result?.[0];
      const timestamps: number[] = Array.isArray(result?.timestamp) ? result.timestamp : [];
      const quote = result?.indicators?.quote?.[0];
      if (!timestamps.length || !quote) {
        throw new Error('Yahoo Finance chart payload empty');
      }

      const parsed: Array<{ time: string; ts: number; open: number; high: number; low: number; close: number }> = [];
      for (let i = 0; i < timestamps.length; i++) {
        const ts = Number(timestamps[i]);
        const o = quote.open?.[i];
        const h = quote.high?.[i];
        const l = quote.low?.[i];
        const c = quote.close?.[i];
        if (o === null || o === undefined || h === null || h === undefined || l === null || l === undefined || c === null || c === undefined) {
          continue;
        }
        const open = Number(Number(o).toFixed(decimals));
        const high = Number(Number(h).toFixed(decimals));
        const low = Number(Number(l).toFixed(decimals));
        const close = Number(Number(c).toFixed(decimals));
        if (
          Number.isFinite(ts) &&
          Number.isFinite(open) &&
          Number.isFinite(high) &&
          Number.isFinite(low) &&
          Number.isFinite(close) &&
          high > 0 &&
          low > 0
        ) {
          parsed.push({ time: formatCandleTime(ts), ts, open, high, low, close });
        }
      }
      candles = parsed.sort((a, b) => a.ts - b.ts).slice(-100);
      source = 'Yahoo Finance';
    }

    if (candles.length === 0) {
      throw new Error('No valid candles parsed');
    }

    return {
      pair,
      timeframe,
      source,
      count: candles.length,
      candles: candles.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })),
    };
  }

  function summarizeTimeframeCandles(
    candles: Array<{ time: string; open: number; high: number; low: number; close: number }>,
    decimals: number
  ) {
    if (!candles.length) return null;
    const recent = candles.slice(-60);
    const highs = recent.map((c) => c.high);
    const lows = recent.map((c) => c.low);
    const highestHigh = Math.max(...highs);
    const lowestLow = Math.min(...lows);
    const last10 = recent.slice(-10);
    const last10Range = Math.max(...last10.map((c) => c.high)) - Math.min(...last10.map((c) => c.low));
    const trs: number[] = [];
    for (let i = 1; i < recent.length; i++) {
      const prev = recent[i - 1];
      const cur = recent[i];
      trs.push(Math.max(cur.high - cur.low, Math.abs(cur.high - prev.close), Math.abs(cur.low - prev.close)));
    }
    const atr14 = trs.slice(-14).reduce((a, b) => a + b, 0) / Math.max(1, trs.slice(-14).length);
    const prevAtr = trs.slice(-28, -14).reduce((a, b) => a + b, 0) / Math.max(1, trs.slice(-28, -14).length);
    return {
      count: recent.length,
      highestHigh: Number(highestHigh.toFixed(decimals)),
      lowestLow: Number(lowestLow.toFixed(decimals)),
      last10Range: Number(last10Range.toFixed(decimals)),
      atr14: Number(atr14.toFixed(decimals)),
      atrExpansionRatio: prevAtr > 0 ? Number((atr14 / prevAtr).toFixed(2)) : 1,
      lastClose: recent[recent.length - 1].close,
      candles: recent.slice(-50),
    };
  }

  app.get('/api/candles', async (req, res) => {
    try {
      const payload = await fetchCandlesForPair(
        String(req.query.pair || 'XAUUSD'),
        String(req.query.timeframe || 'M15')
      );
      res.json({ success: true, ...payload });
    } catch (error: any) {
      console.warn('Candles fetch error:', error?.message || error);
      res.status(502).json({
        success: false,
        error: 'Shamlar tarixi yuklanmadi',
      });
    }
  });

  // API endpoint for 🚀 RAZGON REJIMI (momentum / impulse breakout analysis on M5/M15/H1 + optional chart image)
  app.post('/api/razgon-analyze', async (req, res) => {
    try {
      const { pair, livePrice, strategy, risk, lot, image } = req.body;
      const cleanPair = String(pair || 'XAUUSD').toUpperCase();
      const decimals = ['EURUSD', 'GBPUSD', 'AUDUSD'].includes(cleanPair) ? 4 : 2;
      const numericLive = Number(String(livePrice ?? '').replace(/[^0-9.-]/g, ''));
      const hasImage = typeof image === 'string' && image.length > 50;

      if (!hasImage && (!Number.isFinite(numericLive) || numericLive <= 0)) {
        return res.status(400).json({ success: false, error: 'Avval jonli narx yuklanishini kuting' });
      }

      // Fetch M5, M15, H1 real candles (50-100 each) in parallel
      const tfResults = await Promise.allSettled([
        fetchCandlesForPair(cleanPair, 'M5'),
        fetchCandlesForPair(cleanPair, 'M15'),
        fetchCandlesForPair(cleanPair, 'H1'),
      ]);

      const m5Data = tfResults[0].status === 'fulfilled' ? summarizeTimeframeCandles(tfResults[0].value.candles, decimals) : null;
      const m15Data = tfResults[1].status === 'fulfilled' ? summarizeTimeframeCandles(tfResults[1].value.candles, decimals) : null;
      const h1Data = tfResults[2].status === 'fulfilled' ? summarizeTimeframeCandles(tfResults[2].value.candles, decimals) : null;

      const candleCounts = {
        M5: m5Data?.count || 0,
        M15: m15Data?.count || 0,
        H1: h1Data?.count || 0,
      };
      const loadedTfs = Object.entries(candleCounts)
        .filter(([, c]) => c > 0)
        .map(([tf]) => tf);

      if (!hasImage && loadedTfs.length === 0) {
        return res.status(502).json({ success: false, error: 'Shamlar tarixi yuklanmadi' });
      }

      const currentSessionTime = new Date().toUTCString();
      const selectedStrategy = strategy || 'SMC / ICT';

      const promptText = `Find RAZGON (strong impulse acceleration) setup in these candles${hasImage ? ' and attached trading chart screenshot' : ''}. Check: price compression/squeeze in narrow range, liquidity built above highs or below lows, BOS breakout, ATR volatility expansion, big impulse candle, FVG left behind, session time. Decide: RAZGON TAYYOR (ready now), RAZGON YAQIN (forming, wait for trigger), or RAZGON YO'Q (no setup, do not force signal). If ready/near, give direction BUY/SELL, trigger price where razgon starts, entry, small stop loss, big targets TP1 TP2 TP3 and Katta Maqsad, distance in points and percent, estimated speed/time, probability. Explain in Uzbek why razgon can happen, which liquidity will be taken. Return JSON: {razgonStatus, direction, triggerPrice, entry, stopLoss, takeProfit1, takeProfit2, takeProfit3, bigTarget, distancePoints, distancePercent, probability, estimatedTime, invalidation, razgonSabablari[], reason}

Context:
- Pair: ${cleanPair}
- Current Live Price: ${Number.isFinite(numericLive) && numericLive > 0 ? numericLive.toFixed(decimals) : 'Read from chart image'}
- Strategy focus: ${selectedStrategy}
- Risk: ${risk || "O'rtacha 2%"} | Lot: ${lot || '0.05'}
- Current UTC Time / Session: ${currentSessionTime}
- Decimals required: ${decimals} decimal places for all prices

${m5Data ? `M5 summary & last ${m5Data.candles.length} candles:\n${JSON.stringify({ highestHigh: m5Data.highestHigh, lowestLow: m5Data.lowestLow, last10Range: m5Data.last10Range, atr14: m5Data.atr14, atrExpansionRatio: m5Data.atrExpansionRatio, lastClose: m5Data.lastClose })}\n${JSON.stringify(m5Data.candles)}` : 'M5: unavailable'}

${m15Data ? `M15 summary & last ${m15Data.candles.length} candles:\n${JSON.stringify({ highestHigh: m15Data.highestHigh, lowestLow: m15Data.lowestLow, last10Range: m15Data.last10Range, atr14: m15Data.atr14, atrExpansionRatio: m15Data.atrExpansionRatio, lastClose: m15Data.lastClose })}\n${JSON.stringify(m15Data.candles)}` : 'M15: unavailable'}

${h1Data ? `H1 summary & last ${h1Data.candles.length} candles:\n${JSON.stringify({ highestHigh: h1Data.highestHigh, lowestLow: h1Data.lowestLow, last10Range: h1Data.last10Range, atr14: h1Data.atr14, atrExpansionRatio: h1Data.atrExpansionRatio, lastClose: h1Data.lastClose })}\n${JSON.stringify(h1Data.candles)}` : 'H1: unavailable'}

STRICT OUTPUT RULES:
1. "razgonStatus" MUST be exactly one of: "RAZGON TAYYOR", "RAZGON YAQIN", or "RAZGON YO'Q".
2. "direction" MUST be "BUY", "SELL", or "KUTISH".
3. "probability" MUST be an integer (0-95).
4. "razgonSabablari" MUST be an array of 3-6 short Uzbek checklist items citing real prices/observations from M5/M15/H1 (or the chart).
5. Even for "RAZGON YO'Q", still provide the nearest key trigger/liquidity levels if visible, and explain honestly in Uzbek why no impulse setup is ready yet.
6. Return ONLY raw valid JSON without markdown fences.`;

      let interactionInput: any = promptText;
      if (hasImage) {
        const matches = image.match(/^data:(image\/[a-zA-Z+]+);base64,(.+)$/);
        const mimeType = matches ? matches[1] : 'image/jpeg';
        const base64Data = matches ? matches[2] : image;
        interactionInput = [
          { type: 'image', mime_type: mimeType, data: base64Data },
          { type: 'text', text: promptText },
        ];
      }

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: interactionInput,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
      });

      const rawText = interaction.output_text?.trim() || '';
      if (!rawText) {
        throw new Error('Empty Gemini Razgon response');
      }

      let parsed: any;
      try {
        const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/\s*```$/, '').trim();
        parsed = JSON.parse(cleanJson);
      } catch {
        const firstBrace = rawText.indexOf('{');
        const lastBrace = rawText.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
          parsed = JSON.parse(rawText.substring(firstBrace, lastBrace + 1));
        } else {
          throw new Error("AI javobini JSON formatida o'qib bo'lmadi");
        }
      }

      const rawStatus = String(parsed?.razgonStatus || '').toUpperCase();
      const razgonStatus = rawStatus.includes('TAYYOR')
        ? 'RAZGON TAYYOR'
        : rawStatus.includes('YAQIN')
        ? 'RAZGON YAQIN'
        : "RAZGON YO'Q";

      const rawDir = String(parsed?.direction || parsed?.signal || '').toUpperCase();
      const direction = rawDir.includes('BUY') ? 'BUY' : rawDir.includes('SELL') ? 'SELL' : 'KUTISH';

      const formatPrice = (v: any) => {
        const n = parseFloat(String(v ?? '').replace(/[^0-9.-]/g, ''));
        return Number.isFinite(n) && n > 0 ? n.toFixed(decimals) : String(v || '---');
      };

      const reasonsArr = Array.isArray(parsed?.razgonSabablari)
        ? parsed.razgonSabablari.map((s: any) => String(s).trim()).filter(Boolean)
        : typeof parsed?.razgonSabablari === 'string' && parsed.razgonSabablari.trim()
        ? parsed.razgonSabablari.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean)
        : [];

      const probNum = parseInt(String(parsed?.probability ?? ''), 10);
      const safeProb = Number.isFinite(probNum) ? Math.min(99, Math.max(0, probNum)) : razgonStatus === 'RAZGON TAYYOR' ? 78 : razgonStatus === 'RAZGON YAQIN' ? 58 : 25;

      const resolvedLiveNum =
        Number.isFinite(numericLive) && numericLive > 0
          ? numericLive
          : m5Data?.lastClose && m5Data.lastClose > 0
          ? m5Data.lastClose
          : parseFloat(String(parsed?.entry ?? '').replace(/[^0-9.-]/g, ''));

      if (!Number.isFinite(resolvedLiveNum) || resolvedLiveNum <= 0) {
        return res.status(400).json({ success: false, error: 'Narx yuklanmoqda' });
      }

      const resolvedLivePrice = resolvedLiveNum.toFixed(decimals);
      const isXau = cleanPair === 'XAUUSD';
      const triggerOff = isXau ? 0.3 : resolvedLiveNum * 0.0001;
      const slOff = isXau ? 1.2 : resolvedLiveNum * 0.0004;
      const tpOff = isXau ? 1.8 : resolvedLiveNum * 0.0006;

      const calcSide = direction === 'SELL' ? 'SELL' : 'BUY';
      const computedTrigger = calcSide === 'BUY' ? resolvedLiveNum + triggerOff : resolvedLiveNum - triggerOff;
      const computedSl = calcSide === 'BUY' ? resolvedLiveNum - slOff : resolvedLiveNum + slOff;
      const computedTp1 = calcSide === 'BUY' ? resolvedLiveNum + tpOff : resolvedLiveNum - tpOff;
      const computedTp2 = calcSide === 'BUY' ? resolvedLiveNum + tpOff * 1.5 : resolvedLiveNum - tpOff * 1.5;
      const computedTp3 = calcSide === 'BUY' ? resolvedLiveNum + tpOff * 2 : resolvedLiveNum - tpOff * 2;

      const razgonResult = {
        pair: cleanPair,
        isRazgon: true,
        razgonStatus,
        direction,
        currentPrice: resolvedLivePrice,
        triggerPrice: direction === 'KUTISH' ? '---' : computedTrigger.toFixed(decimals),
        entry: direction === 'KUTISH' ? '---' : resolvedLivePrice,
        stopLoss: direction === 'KUTISH' ? '---' : computedSl.toFixed(decimals),
        takeProfit1: direction === 'KUTISH' ? '---' : computedTp1.toFixed(decimals),
        takeProfit2: direction === 'KUTISH' ? '---' : computedTp2.toFixed(decimals),
        takeProfit3: direction === 'KUTISH' ? '---' : computedTp3.toFixed(decimals),
        bigTarget: direction === 'KUTISH' ? '---' : computedTp3.toFixed(decimals),
        distancePoints: String(parsed?.distancePoints || `${tpOff.toFixed(decimals)}`).trim(),
        distancePercent: String(parsed?.distancePercent || `${((tpOff / resolvedLiveNum) * 100).toFixed(2)}%`).trim(),
        probability: safeProb,
        estimatedTime: String(parsed?.estimatedTime || '5 daqiqa').trim(),
        invalidation: direction === 'KUTISH' ? '---' : computedSl.toFixed(decimals),
        razgonSabablari: reasonsArr,
        reason: String(parsed?.reason || '').trim() || "Bozorda aniq razgon impulsi kuzatilmadi.",
        strategy: selectedStrategy,
        candleCounts,
        loadedTimeframes: loadedTfs,
      };

      res.json({ success: true, razgon: razgonResult });
    } catch (error: any) {
      return handleGeminiError(res, error, 'Razgon AI Analysis Error');
    }
  });

  // Helper to evaluate razgon early warning signs on M1 & M5 candles before spending Gemini quota
  function evaluateEarlyWarningSigns(
    m1: Array<{ time: string; open: number; high: number; low: number; close: number }>,
    m5: Array<{ time: string; open: number; high: number; low: number; close: number }>,
    livePrice: number,
    decimals: number
  ) {
    const ref = m1.length >= 20 ? m1.slice(-50) : m5.slice(-50);
    const prev20 = ref.slice(-30, -10);
    const last10 = ref.slice(-10);

    const calcRange = (arr: typeof ref) => {
      if (!arr.length) return 0;
      return Math.max(...arr.map((c) => c.high)) - Math.min(...arr.map((c) => c.low));
    };

    const last10Range = calcRange(last10);
    const prev20Range = calcRange(prev20) / 2 || last10Range || 1;
    const compressionRatio = prev20Range > 0 ? last10Range / prev20Range : 1;
    const isCompressed = compressionRatio <= 0.78;

    const swingHigh = Math.max(...ref.slice(-25).map((c) => c.high));
    const swingLow = Math.min(...ref.slice(-25).map((c) => c.low));
    const fullRange = Math.max(swingHigh - swingLow, 0.0001);

    const distToHigh = Math.abs(swingHigh - livePrice);
    const distToLow = Math.abs(livePrice - swingLow);
    const nearestDist = Math.min(distToHigh, distToLow);
    const nearestSide: 'BUY' | 'SELL' = distToHigh <= distToLow ? 'BUY' : 'SELL';
    const triggerEstimate = nearestSide === 'BUY' ? swingHigh : swingLow;
    const bosApproaching = nearestDist / fullRange <= 0.22;

    // Equal highs/lows or cluster liquidity check
    const tol = fullRange * 0.08;
    const highTouches = ref.slice(-30).filter((c) => Math.abs(c.high - swingHigh) <= tol).length;
    const lowTouches = ref.slice(-30).filter((c) => Math.abs(c.low - swingLow) <= tol).length;
    const liquidityBuilt = highTouches >= 2 || lowTouches >= 2;

    // ATR expansion on M1 / M5
    const trs: number[] = [];
    for (let i = 1; i < ref.length; i++) {
      const p = ref[i - 1];
      const c = ref[i];
      trs.push(Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close)));
    }
    const recentAtr = trs.slice(-5).reduce((a, b) => a + b, 0) / Math.max(1, trs.slice(-5).length);
    const baseAtr = trs.slice(-25, -5).reduce((a, b) => a + b, 0) / Math.max(1, trs.slice(-25, -5).length);
    const atrRatio = baseAtr > 0 ? recentAtr / baseAtr : 1;
    const atrExpanding = atrRatio >= 1.25;

    // Impulse candle forming
    const lastCandle = ref[ref.length - 1];
    const avgBody =
      ref.slice(-20, -1).reduce((s, c) => s + Math.abs(c.close - c.open), 0) / Math.max(1, ref.slice(-20, -1).length);
    const lastBody = lastCandle ? Math.abs(lastCandle.close - lastCandle.open) : 0;
    const impulseForming = avgBody > 0 && lastBody >= avgBody * 1.45;

    // M5 trend confirmation
    const m5Recent = m5.slice(-10);
    const m5High = m5Recent.length ? Math.max(...m5Recent.map((c) => c.high)) : swingHigh;
    const m5Low = m5Recent.length ? Math.min(...m5Recent.map((c) => c.low)) : swingLow;
    const m5CloseNearEdge =
      m5High > m5Low &&
      (Math.abs(m5High - livePrice) / (m5High - m5Low) <= 0.25 ||
        Math.abs(livePrice - m5Low) / (m5High - m5Low) <= 0.25);

    const score =
      (isCompressed ? 1 : 0) +
      (bosApproaching ? 1 : 0) +
      (liquidityBuilt ? 1 : 0) +
      (atrExpanding ? 1 : 0) +
      (impulseForming ? 1 : 0) +
      (m5CloseNearEdge ? 1 : 0);

    return {
      score,
      maxScore: 6,
      isStrong: score >= 4 && (isCompressed || atrExpanding || impulseForming),
      nearestSide,
      triggerEstimate: Number(triggerEstimate.toFixed(decimals)),
      triggerDistance: Number(nearestDist.toFixed(decimals)),
      compressionRatio: Number(compressionRatio.toFixed(2)),
      isCompressed,
      liquidityBuilt,
      highTouches,
      lowTouches,
      bosApproaching,
      atrRatio: Number(atrRatio.toFixed(2)),
      atrExpanding,
      impulseForming,
      m5CloseNearEdge,
      swingHigh: Number(swingHigh.toFixed(decimals)),
      swingLow: Number(swingLow.toFixed(decimals)),
    };
  }

  // API endpoint for RAZGON EARLY WARNING (M1 + M5 background scanner, calls Gemini only when signs are strong)
  app.post('/api/razgon-early-warning', async (req, res) => {
    try {
      const { pair, livePrice, warningMinutes, forceAi } = req.body;
      const cleanPair = String(pair || 'XAUUSD').toUpperCase();
      const decimals = ['EURUSD', 'GBPUSD', 'AUDUSD'].includes(cleanPair) ? 4 : 2;
      const numericLive = Number(String(livePrice ?? '').replace(/[^0-9.-]/g, ''));
      const warnMin = Number(warningMinutes) || 3;

      if (!Number.isFinite(numericLive) || numericLive <= 0) {
        return res.status(400).json({ success: false, error: 'Avval jonli narx yuklanishini kuting' });
      }

      const [m1Res, m5Res] = await Promise.allSettled([
        fetchCandlesForPair(cleanPair, 'M1'),
        fetchCandlesForPair(cleanPair, 'M5'),
      ]);

      const m1Candles = m1Res.status === 'fulfilled' ? m1Res.value.candles.slice(-50) : [];
      const m5Candles = m5Res.status === 'fulfilled' ? m5Res.value.candles.slice(-50) : [];

      if (m1Candles.length === 0 && m5Candles.length === 0) {
        return res.status(502).json({ success: false, error: 'Shamlar tarixi yuklanmadi' });
      }

      const signs = evaluateEarlyWarningSigns(m1Candles, m5Candles, numericLive, decimals);

      // Save Gemini quota: only call AI when signs are strong (or user manually forced check)
      if (!signs.isStrong && !forceAi) {
        return res.json({
          success: true,
          checkedAi: false,
          pair: cleanPair,
          currentPrice: numericLive.toFixed(decimals),
          signs,
          alert: {
            status: "YO'Q",
            direction: signs.nearestSide,
            triggerPrice: signs.triggerEstimate.toFixed(decimals),
            confidence: Math.min(55, signs.score * 15),
            estimatedMinutes: warnMin,
          },
        });
      }

      // Return cached real AI result for 15 minutes on automated scans to preserve Free Tier quota
      const cached = earlyWarningAiCache.get(cleanPair);
      if (!forceAi && cached && Date.now() - cached.ts < EARLY_WARNING_AI_COOLDOWN_MS) {
        return res.json({
          ...cached.payload,
          checkedAi: false,
          cached: true,
          currentPrice: numericLive.toFixed(decimals),
          signs,
        });
      }

      // Avoid hammering Gemini during active 429 backoff on background scans
      if (!forceAi && Date.now() < geminiRateLimitUntil) {
        const remainingMs = geminiRateLimitUntil - Date.now();
        return res.status(429).json({
          success: false,
          rateLimited: true,
          retryAfterMs: remainingMs,
          error: `AI kunlik limiti tugadi (20 ta so'rov/kun). ${formatRetryUz(remainingMs)} dan keyin qayta tekshiriladi yoki tarifni oshiring.`,
        });
      }

      const prompt = `You are a RAZGON EARLY WARNING detector for ${cleanPair}. Analyze these real M1 (${m1Candles.length}) and M5 (${m5Candles.length}) candles to detect if a strong impulse breakout ("RAZGON") is about to start within the next ${warnMin} minutes (status "TAYYORLANMOQDA"), has already started right now ("TAYYOR"), or is not forming ("YO'Q").

Live Price: ${numericLive.toFixed(decimals)}
Target warning window: ${warnMin} minutes before launch
Computed Precursor Signs: ${JSON.stringify(signs)}
M1 Candles (last 50): ${JSON.stringify(m1Candles)}
M5 Candles (last 50): ${JSON.stringify(m5Candles)}

STRICT RULES:
1. "status" MUST be exactly one of: "TAYYORLANMOQDA", "TAYYOR", or "YO'Q".
2. "direction" MUST be "BUY" or "SELL" (or "KUTISH" if YO'Q).
3. Use ${decimals} decimal places for all prices.
4. "confidence" must be an integer 0-95 honestly reflecting the setup strength.
5. "estimatedMinutes" must be an integer (1-15, or 0 if already started).
6. "reason" must be concise Uzbek mentioning real candle prices, liquidity, and volatility.
7. Return ONLY raw valid JSON:
{
  "status": "TAYYORLANMOQDA | TAYYOR | YO'Q",
  "direction": "BUY | SELL",
  "triggerPrice": "...",
  "entry": "...",
  "stopLoss": "...",
  "takeProfit1": "...",
  "takeProfit2": "...",
  "takeProfit3": "...",
  "bigTarget": "...",
  "confidence": 80,
  "estimatedMinutes": ${warnMin},
  "reason": "..."
}`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
      });

      const rawText = interaction.output_text?.trim() || '';
      if (!rawText) throw new Error('Empty early warning AI response');

      let parsed: any;
      try {
        const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/\s*```$/, '').trim();
        parsed = JSON.parse(cleanJson);
      } catch {
        const firstBrace = rawText.indexOf('{');
        const lastBrace = rawText.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
          parsed = JSON.parse(rawText.substring(firstBrace, lastBrace + 1));
        } else {
          throw new Error('Early warning JSON parse failed');
        }
      }

      const rawStatus = String(parsed?.status || '').toUpperCase();
      const status = rawStatus.includes('TAYYORLANMOQDA')
        ? 'TAYYORLANMOQDA'
        : rawStatus.includes('TAYYOR')
        ? 'TAYYOR'
        : "YO'Q";

      const rawDir = String(parsed?.direction || signs.nearestSide).toUpperCase();
      const direction = rawDir.includes('SELL') ? 'SELL' : 'BUY';

      const fmt = (v: any) => {
        const n = parseFloat(String(v ?? '').replace(/[^0-9.-]/g, ''));
        return Number.isFinite(n) && n > 0 ? n.toFixed(decimals) : String(v || '---');
      };

      const confNum = parseInt(String(parsed?.confidence ?? ''), 10);
      const confidence = Number.isFinite(confNum) ? Math.min(98, Math.max(0, confNum)) : 60;
      const estMin = parseInt(String(parsed?.estimatedMinutes ?? warnMin), 10);

      const isXau = cleanPair === 'XAUUSD';
      const triggerOff = isXau ? 0.3 : numericLive * 0.0001;
      const slOff = isXau ? 1.2 : numericLive * 0.0004;
      const tpOff = isXau ? 1.8 : numericLive * 0.0006;
      const computedTrigger = direction === 'BUY' ? numericLive + triggerOff : numericLive - triggerOff;
      const computedSl = direction === 'BUY' ? numericLive - slOff : numericLive + slOff;
      const computedTp1 = direction === 'BUY' ? numericLive + tpOff : numericLive - tpOff;
      const computedTp2 = direction === 'BUY' ? numericLive + tpOff * 1.5 : numericLive - tpOff * 1.5;
      const computedTp3 = direction === 'BUY' ? numericLive + tpOff * 2 : numericLive - tpOff * 2;

      const responsePayload = {
        success: true,
        checkedAi: true,
        pair: cleanPair,
        currentPrice: numericLive.toFixed(decimals),
        signs,
        alert: {
          pair: cleanPair,
          status,
          direction,
          currentPrice: numericLive.toFixed(decimals),
          triggerPrice: computedTrigger.toFixed(decimals),
          entry: numericLive.toFixed(decimals),
          stopLoss: computedSl.toFixed(decimals),
          takeProfit1: computedTp1.toFixed(decimals),
          takeProfit2: computedTp2.toFixed(decimals),
          takeProfit3: computedTp3.toFixed(decimals),
          bigTarget: computedTp3.toFixed(decimals),
          confidence,
          estimatedMinutes: Number.isFinite(estMin) ? Math.max(0, estMin) : warnMin,
          reason: String(parsed?.reason || '').trim(),
          createdAt: new Date().toISOString(),
        },
      };
      earlyWarningAiCache.set(cleanPair, { ts: Date.now(), payload: responsePayload });
      res.json(responsePayload);
    } catch (error: any) {
      return handleGeminiError(res, error, 'Razgon Early Warning Error');
    }
  });

  // API endpoint for Robot Real AI Market Data Analysis (Strictly Gemini AI, zero formula fallback)
  app.post('/api/robot-analyze', async (req, res) => {
    try {
      const {
        pair,
        livePrice,
        candles,
        history,
        high,
        low,
        highestHigh,
        lowestLow,
        support,
        resistance,
        atr,
        last5Direction,
        volatility,
        trend,
        changePct,
        strategy,
        timeframe,
        risk,
        lot,
        candleSource,
      } = req.body;

      const numericLive = Number(String(livePrice ?? '').replace(/[^0-9.-]/g, ''));
      if (!pair || !Number.isFinite(numericLive) || numericLive <= 0) {
        return res.status(400).json({ success: false, error: 'Avval jonli narx yuklanishini kuting' });
      }

      const last50Candles = Array.isArray(candles) && candles.length > 0 ? candles.slice(-50) : [];
      const fallbackHistory = Array.isArray(history) ? history.slice(-50) : [];
      const candleCount = last50Candles.length > 0 ? last50Candles.length : fallbackHistory.length;
      const selectedStrategy = strategy || 'SMC / ICT';
      const selectedTf = String(timeframe || 'M15').toUpperCase();
      const selectedRisk = risk || "O'rtacha 2%";
      const selectedLot = lot || '0.05';

      const metricsSummary = {
        pair,
        currentLivePrice: numericLive,
        timeframe: selectedTf,
        candleCount,
        candleSource: candleSource || (last50Candles.length > 0 ? 'Real OHLC' : 'Live ticks fallback'),
        highestHigh: highestHigh ?? high ?? numericLive,
        lowestLow: lowestLow ?? low ?? numericLive,
        support: support ?? low ?? numericLive,
        resistance: resistance ?? high ?? numericLive,
        atrVolatility: atr ?? volatility ?? 'Noma\'lum',
        trend: trend ?? 'Yonlama / Konsolidatsiya',
        last5CandleDirection: last5Direction ?? 'Noma\'lum',
        changePct: changePct ?? '0.00%',
        strategy: selectedStrategy,
        riskLevel: selectedRisk,
        lotSize: selectedLot,
      };

      const dataSection =
        last50Candles.length > 0
          ? `Last ${last50Candles.length} REAL OHLC candles (chronological, {time, open, high, low, close}):\n${JSON.stringify(last50Candles)}`
          : `Collected live price ticks fallback (${fallbackHistory.length}):\n${JSON.stringify(fallbackHistory)}`;

      const prompt = `Analyze these REAL ${candleCount} candles using selected strategy "${selectedStrategy}". This is enough data, do not say data is insufficient. Find real Order Blocks, Liquidity, BOS/MSS, FVG from candle highs/lows if SMC selected. Give BUY or SELL when structure confirms, KUTISH only when really no confirmation. Entry near current live price or clear retest level, SL beyond invalidation level, TP1 TP2 TP3 at real liquidity/support/resistance levels from candles. Confidence based on confirmations count. Reason in Uzbek with real candle prices and times.

Market Metrics Snapshot:
${JSON.stringify(metricsSummary, null, 2)}

${dataSection}

STRICT OUTPUT RULES:
1. Signal MUST be one of: "BUY", "SELL", or "KUTISH".
2. Respect proper decimal places: 4 decimals for EURUSD/GBPUSD/AUDUSD, 2 decimals for XAUUSD/XAGUSD/USDJPY/BTCUSD/ETHUSD.
3. For BUY: stopLoss < entry < takeProfit1 < takeProfit2 < takeProfit3.
   For SELL: stopLoss > entry > takeProfit1 > takeProfit2 > takeProfit3.
   For KUTISH: still provide the real invalidation level as stopLoss and conditional TP1/TP2/TP3 from candle support/resistance.
4. NEVER use arbitrary fixed offsets like +9/-9 or +60/-90. Base SL and TP1/TP2/TP3 strictly on actual candle highs/lows, support/resistance, and ATR volatility.
5. "confidence" must be an integer 45-92 based on confirmations count.
6. "riskReward" must reflect the real ratio between Entry-SL and Entry-TP1/TP2 (e.g. "1:2.2").
7. "strategyElements" MUST be an array of 3 to 5 concise Uzbek strings citing REAL candle prices and times from the provided data (e.g. "Order Block <narx> (<vaqt>)", "Liquidity sweep <narx>", "BOS tasdiqlandi").
8. "reason" MUST be written in Uzbek citing real candle prices, times, ATR, trend, last 5 candles direction, risk (${selectedRisk}), and lot (${selectedLot}).

Return ONLY raw valid JSON (no markdown, no extra text):
{
  "pair": "${pair}",
  "currentPrice": "${numericLive}",
  "signal": "BUY | SELL | KUTISH",
  "confidence": 75,
  "entry": "...",
  "stopLoss": "...",
  "takeProfit1": "...",
  "takeProfit2": "...",
  "takeProfit3": "...",
  "riskReward": "1:2.2",
  "strategy": "${selectedStrategy}",
  "strategyElements": ["...", "...", "..."],
  "reason": "..."
}`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
        },
      });

      const rawText = interaction.output_text?.trim() || '';
      if (!rawText) {
        throw new Error('Empty Gemini response');
      }

      let analysisResult: any;
      try {
        const cleanJson = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/, '').replace(/\s*```$/, '').trim();
        analysisResult = JSON.parse(cleanJson);
      } catch {
        const firstBrace = rawText.indexOf('{');
        const lastBrace = rawText.lastIndexOf('}');
        if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
          analysisResult = JSON.parse(rawText.substring(firstBrace, lastBrace + 1));
        } else {
          throw new Error('AI javobini JSON formatida o\'qib bo\'lmadi');
        }
      }

      // Strict validation: never accept incomplete/malformed signal or invent formula SL/TP
      const rawSignal = String(analysisResult?.signal || '').trim().toUpperCase();
      const normalizedSignal =
        rawSignal === 'BUY' ? 'BUY' : rawSignal === 'SELL' ? 'SELL' : rawSignal === 'KUTISH' ? 'KUTISH' : '';

      const parseNum = (v: any) => parseFloat(String(v ?? '').replace(/[^0-9.-]/g, ''));
      const entryNum = parseNum(analysisResult?.entry);
      const slNum = parseNum(analysisResult?.stopLoss);
      const tp1Num = parseNum(analysisResult?.takeProfit1);
      const tp2Num = parseNum(analysisResult?.takeProfit2);
      const tp3Num = parseNum(analysisResult?.takeProfit3);

      if (
        !normalizedSignal ||
        !Number.isFinite(slNum) ||
        !Number.isFinite(tp1Num) ||
        !Number.isFinite(tp2Num) ||
        !Number.isFinite(tp3Num) ||
        !analysisResult?.reason
      ) {
        throw new Error('Gemini incomplete signal fields');
      }

      const decimals = ['EURUSD', 'GBPUSD', 'AUDUSD'].includes(String(pair).toUpperCase()) ? 4 : 2;
      const safeEntry =
        Number.isFinite(entryNum) && Math.abs(entryNum - numericLive) / numericLive <= 0.02
          ? entryNum
          : numericLive;
      const isOutOfRange = (v: number) => !Number.isFinite(v) || v <= 0 || Math.abs(v - safeEntry) / safeEntry > 0.25;
      if (isOutOfRange(slNum) || isOutOfRange(tp1Num) || isOutOfRange(tp2Num) || isOutOfRange(tp3Num)) {
        throw new Error('AI price levels out of live market range');
      }
      if (normalizedSignal === 'BUY' && !(slNum < safeEntry && tp1Num > safeEntry && tp2Num >= tp1Num && tp3Num >= tp2Num)) {
        throw new Error('AI BUY levels misaligned with live price');
      }
      if (normalizedSignal === 'SELL' && !(slNum > safeEntry && tp1Num < safeEntry && tp2Num <= tp1Num && tp3Num <= tp2Num)) {
        throw new Error('AI SELL levels misaligned with live price');
      }
      const confNum = parseInt(String(analysisResult?.confidence ?? ''), 10);
      const safeConf = Number.isFinite(confNum) ? Math.min(99, Math.max(1, confNum)) : 65;

      const elements = Array.isArray(analysisResult?.strategyElements)
        ? analysisResult.strategyElements.map((el: any) => String(el).trim()).filter(Boolean)
        : typeof analysisResult?.strategyElements === 'string'
        ? analysisResult.strategyElements.split(/[\n,]+/).map((s: string) => s.trim()).filter(Boolean)
        : [];

      if (elements.length === 0) {
        throw new Error('Gemini missing strategyElements');
      }

      const validatedAnalysis = {
        pair: String(pair).toUpperCase(),
        timeframe: selectedTf,
        candleCount,
        currentPrice: numericLive.toFixed(decimals),
        signal: normalizedSignal,
        confidence: safeConf,
        entry: safeEntry.toFixed(decimals),
        stopLoss: slNum.toFixed(decimals),
        takeProfit1: tp1Num.toFixed(decimals),
        takeProfit2: tp2Num.toFixed(decimals),
        takeProfit3: tp3Num.toFixed(decimals),
        riskReward: String(analysisResult?.riskReward || '---').trim(),
        strategy: String(analysisResult?.strategy || selectedStrategy).trim(),
        strategyElements: elements,
        reason: String(analysisResult.reason).trim(),
      };

      res.json({ success: true, analysis: validatedAnalysis });
    } catch (error: any) {
      return handleGeminiError(res, error, 'Robot AI Analysis Error');
    }
  });

  // Helper for timed fetch with JSON parsing
  async function fetchJsonWithTimeout(url: string, timeoutMs = 6000): Promise<any> {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'forex-genius-uz/1.0',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${url}`);
    }
    return res.json();
  }

  // Short-lived cache (3s) to protect upstream public APIs from bursts
  let livePriceCache: { ts: number; payload: any } | null = null;

  app.get('/api/live-prices', async (_req, res) => {
    try {
      if (livePriceCache && Date.now() - livePriceCache.ts < 3000) {
        return res.json(livePriceCache.payload);
      }

      let xauPrice: number | null = null;
      let xauChange: number | null = null;
      let xauSource = '---';

      let xagPrice: number | null = null;
      let xagSource = '---';

      let btcPrice: number | null = null;
      let btcChange: number | null = null;
      let btcSource = '---';

      let ethPrice: number | null = null;
      let ethChange: number | null = null;
      let ethSource = '---';

      let rates: Record<string, number> | null = null;
      let fxSource = '---';

      const errors: string[] = [];

      // Fetch Gold, Silver, BTC, ETH, and Forex in parallel
      const goldTask = (async () => {
        try {
          const data = await fetchJsonWithTimeout('https://api.gold-api.com/price/XAU');
          const p = parseFloat(String(data?.price));
          if (Number.isFinite(p) && p > 0) {
            xauPrice = Number(p.toFixed(2));
            xauSource = 'Gold API';
            return;
          }
          throw new Error('Invalid Gold API payload');
        } catch (err: any) {
          errors.push(`XAU Gold API: ${err?.message || err}`);
        }
      })();

      const silverTask = (async () => {
        try {
          const data = await fetchJsonWithTimeout('https://api.gold-api.com/price/XAG');
          const p = parseFloat(String(data?.price));
          if (Number.isFinite(p) && p > 0) {
            xagPrice = Number(p.toFixed(2));
            xagSource = 'Gold API';
          }
        } catch (err: any) {
          errors.push(`XAG Gold API: ${err?.message || err}`);
        }
      })();

      const cryptoTask = (async () => {
        try {
          const data = await fetchJsonWithTimeout(
            'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd&include_24hr_change=true'
          );
          const bp = parseFloat(String(data?.bitcoin?.usd));
          const bc = parseFloat(String(data?.bitcoin?.usd_24hr_change));
          if (Number.isFinite(bp) && bp > 0) {
            btcPrice = Number(bp.toFixed(2));
            btcChange = Number.isFinite(bc) ? Number(bc.toFixed(2)) : null;
            btcSource = 'CoinGecko';
          }
          const ep = parseFloat(String(data?.ethereum?.usd));
          const ec = parseFloat(String(data?.ethereum?.usd_24hr_change));
          if (Number.isFinite(ep) && ep > 0) {
            ethPrice = Number(ep.toFixed(2));
            ethChange = Number.isFinite(ec) ? Number(ec.toFixed(2)) : null;
            ethSource = 'CoinGecko';
          }
        } catch (err: any) {
          errors.push(`Crypto CoinGecko: ${err?.message || err}`);
        }

        if (btcPrice === null || ethPrice === null) {
          try {
            const data = await fetchJsonWithTimeout(
              'https://api.kraken.com/0/public/Ticker?pair=XBTUSD,ETHUSD'
            );
            const resultObj = data?.result;
            const krBtc = parseFloat(String(resultObj?.XXBTZUSD?.c?.[0] ?? resultObj?.XBTUSD?.c?.[0]));
            const krEth = parseFloat(String(resultObj?.XETHZUSD?.c?.[0] ?? resultObj?.ETHUSD?.c?.[0]));
            if (btcPrice === null && Number.isFinite(krBtc) && krBtc > 0) {
              btcPrice = Number(krBtc.toFixed(2));
              btcSource = 'Kraken';
            }
            if (ethPrice === null && Number.isFinite(krEth) && krEth > 0) {
              ethPrice = Number(krEth.toFixed(2));
              ethSource = 'Kraken';
            }
          } catch (err: any) {
            errors.push(`Crypto Kraken: ${err?.message || err}`);
          }
        }
      })();

      const fxTask = (async (): Promise<Record<string, number> | null> => {
        try {
          const data = await fetchJsonWithTimeout('https://open.er-api.com/v6/latest/USD');
          if (data && data.rates && typeof data.rates === 'object') {
            fxSource = 'ER-API';
            return data.rates as Record<string, number>;
          }
        } catch (err: any) {
          errors.push(`FX ER-API: ${err?.message || err}`);
        }
        return null;
      })();

      const [, , , fxResult] = await Promise.allSettled([
        goldTask,
        silverTask,
        cryptoTask,
        fxTask,
      ]);

      rates = fxResult.status === 'fulfilled' ? fxResult.value : null;

      const eurUsd = rates?.EUR ? Number((1 / rates.EUR).toFixed(4)) : null;
      const gbpUsd = rates?.GBP ? Number((1 / rates.GBP).toFixed(4)) : null;
      const usdJpy = rates?.JPY ? Number(Number(rates.JPY).toFixed(2)) : null;
      const audUsd = rates?.AUD ? Number((1 / rates.AUD).toFixed(4)) : null;

      const tickers = [
        { symbol: 'XAUUSD', name: 'Gold', price: xauPrice, change: xauChange, isUp: xauChange === null ? null : xauChange >= 0, source: xauSource },
        { symbol: 'XAGUSD', name: 'Silver', price: xagPrice, change: null, isUp: null, source: xagSource },
        { symbol: 'EURUSD', name: 'Euro / USD', price: eurUsd, change: null, isUp: null, source: fxSource },
        { symbol: 'GBPUSD', name: 'Pound / USD', price: gbpUsd, change: null, isUp: null, source: fxSource },
        { symbol: 'USDJPY', name: 'USD / Yen', price: usdJpy, change: null, isUp: null, source: fxSource },
        { symbol: 'AUDUSD', name: 'AUD / USD', price: audUsd, change: null, isUp: null, source: fxSource },
        { symbol: 'BTCUSD', name: 'Bitcoin', price: btcPrice, change: btcChange, isUp: btcChange === null ? null : btcChange >= 0, source: btcSource },
        { symbol: 'ETHUSD', name: 'Ethereum', price: ethPrice, change: ethChange, isUp: ethChange === null ? null : ethChange >= 0, source: ethSource },
      ];

      const hasAnyPrice = tickers.some((t) => t.price !== null);
      if (!hasAnyPrice) {
        return res.status(502).json({
          success: false,
          error: 'Ulanish xatosi, qayta urinilmoqda...',
          errors,
        });
      }

      const primarySource =
        xauSource !== '---' ? xauSource : btcSource !== '---' ? btcSource : fxSource;

      const payload = {
        success: true,
        source: primarySource,
        timestamp: new Date().toISOString(),
        tickers,
        errors: errors.length > 0 ? errors : undefined,
      };

      livePriceCache = { ts: Date.now(), payload };
      res.json(payload);
    } catch (error: any) {
      console.error('Live prices proxy error:', error);
      res.status(500).json({
        success: false,
        error: 'Ulanish xatosi, qayta urinilmoqda...',
      });
    }
  });

  // ================= TELEGRAM BOT SERVER-SIDE SEND (VIP + ADMIN ONLY) =================
  const SUPABASE_PROJECT_URL = (
    process.env.SUPABASE_URL || 'https://ytnkqvbvcedmfoiqlchg.supabase.co'
  ).replace(/\/+$/, '');
  const SUPABASE_KEY =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    'sb_publishable_VESKAwPOKau9LKPmdR7vew_wF3w7dQ6';
  const ADMIN_TELEGRAM_CHAT_ID = (process.env.ADMIN_TELEGRAM_CHAT_ID || '').trim();

  // In-memory runtime fallback if TELEGRAM_BOT_TOKEN env secret is not set yet
  let runtimeTelegramBotToken = '';

  function getActiveTelegramBotToken(): { token: string; source: 'env' | 'runtime' | 'none' } {
    const envToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    if (envToken) return { token: envToken, source: 'env' };
    if (runtimeTelegramBotToken) return { token: runtimeTelegramBotToken, source: 'runtime' };
    return { token: '', source: 'none' };
  }

  function isValidTelegramTokenFormat(token: string): boolean {
    return /^\d{5,}:[A-Za-z0-9_-]{20,}$/.test(token.trim());
  }

  function isTelegramVipActiveServer(
    sub: {
      chat_id?: string | number | null;
      telegram_chat_id?: string | number | null;
      is_vip?: boolean | null;
      vip_until?: string | null;
      is_admin?: boolean | null;
    },
    nowMs = Date.now()
  ): boolean {
    const chatIdStr = String(sub.telegram_chat_id ?? sub.chat_id ?? '').trim();
    if (!chatIdStr) return false;
    if (ADMIN_TELEGRAM_CHAT_ID && chatIdStr === ADMIN_TELEGRAM_CHAT_ID) return true;
    if (sub.is_admin === true) return true;
    if (sub.is_vip !== true) return false;
    if (!sub.vip_until) return false;
    const expiresAt = new Date(sub.vip_until).getTime();
    return !Number.isNaN(expiresAt) && expiresAt > nowMs;
  }

  function isSameOriginRequest(req: express.Request): boolean {
    const origin = req.headers.origin;
    if (!origin) return true;
    try {
      const originHost = new URL(origin).host;
      const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
      return Boolean(expectedHost && originHost === expectedHost);
    } catch {
      return false;
    }
  }

  async function verifyTelegramTokenWithApi(token: string): Promise<{
    ok: boolean;
    botUsername?: string;
    error?: string;
  }> {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/getMe`, {
        signal: AbortSignal.timeout(8000),
      });
      const data: any = await res.json().catch(() => null);
      if (res.ok && data?.ok === true) {
        return {
          ok: true,
          botUsername: typeof data?.result?.username === 'string' ? data.result.username : undefined,
        };
      }
      return {
        ok: false,
        error: data?.description ? String(data.description) : `Telegram HTTP ${res.status}`,
      };
    } catch (err: any) {
      return {
        ok: false,
        error: err?.message ? String(err.message) : 'Telegram API ulanish xatosi',
      };
    }
  }

  const SENDER_VERSION = 'VIP-ONLY v2';

  interface TelegramSendLog {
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

  let lastSendLog: TelegramSendLog = {
    senderVersion: SENDER_VERSION,
    lastSendTime: null,
    source: null,
    total: 0,
    vipEligible: 0,
    sent: 0,
    failed: 0,
    blocked: 0,
    blockedChatIds: [],
    telegramResponse: null,
  };

  /**
   * SINGLE unified Telegram sender used by BOTH Test button and real RAZGON signals.
   * Strict rule: is_admin === true OR (is_vip === true AND vip_until > now()).
   * Non-VIP and expired VIP subscribers are skipped and logged as "BLOCKED non-VIP <chat_id>".
   */
  async function sendTelegramVipOnly(
    requestedText: string,
    source: 'test' | 'razgon' | 'warning' = 'razgon'
  ) {
    const nowIso = new Date().toISOString();

    let subscribers: Array<{
      chat_id?: string | number | null;
      telegram_chat_id?: string | number | null;
      username?: string | null;
      first_name?: string | null;
      is_vip?: boolean | null;
      vip_until?: string | null;
      is_admin?: boolean | null;
    }> = [];

    try {
      const dbRes = await fetch(
        `${SUPABASE_PROJECT_URL}/rest/v1/telegram_subscribers_all?select=chat_id,telegram_chat_id,username,first_name,is_vip,vip_until,is_admin`,
        {
          headers: {
            apikey: SUPABASE_KEY,
            Authorization: `Bearer ${SUPABASE_KEY}`,
            Accept: 'application/json',
          },
          signal: AbortSignal.timeout(8000),
        }
      );
      if (!dbRes.ok) {
        const errBody = await dbRes.text().catch(() => '');
        const errMsg = `Supabase xatosi (${dbRes.status}): ${errBody || 'unknown'}`;
        lastSendLog = {
          senderVersion: SENDER_VERSION,
          lastSendTime: nowIso,
          source,
          total: 0,
          vipEligible: 0,
          sent: 0,
          failed: 0,
          blocked: 0,
          blockedChatIds: [],
          telegramResponse: errMsg,
        };
        return {
          status: 502,
          body: {
            ok: false,
            senderVersion: SENDER_VERSION,
            lastSendTime: nowIso,
            total: 0,
            vipEligible: 0,
            blocked: 0,
            sent: 0,
            failed: 0,
            telegramResponse: errMsg,
            error: errMsg,
            lastSendLog,
            results: [],
          },
        };
      }
      const parsed = await dbRes.json();
      subscribers = Array.isArray(parsed) ? parsed : [];
    } catch (err: any) {
      const errMsg = `Supabase ulanish xatosi: ${err?.message || String(err)}`;
      lastSendLog = {
        senderVersion: SENDER_VERSION,
        lastSendTime: nowIso,
        source,
        total: 0,
        vipEligible: 0,
        sent: 0,
        failed: 0,
        blocked: 0,
        blockedChatIds: [],
        telegramResponse: errMsg,
      };
      return {
        status: 502,
        body: {
          ok: false,
          senderVersion: SENDER_VERSION,
          lastSendTime: nowIso,
          total: 0,
          vipEligible: 0,
          blocked: 0,
          sent: 0,
          failed: 0,
          telegramResponse: errMsg,
          error: errMsg,
          lastSendLog,
          results: [],
        },
      };
    }

    const nowMs = Date.now();
    const eligibleRecipients: Array<{ chatId: string; username: string | null }> = [];
    const seenChatIds = new Set<string>();
    const blockedChatIds: string[] = [];
    let blocked = 0;

    for (const sub of subscribers) {
      const chatIdStr = String(sub.telegram_chat_id ?? sub.chat_id ?? '').trim();
      if (!chatIdStr) continue;
      if (!isTelegramVipActiveServer(sub, nowMs)) {
        blocked++;
        blockedChatIds.push(chatIdStr);
        console.log(`BLOCKED non-VIP ${chatIdStr}`);
        continue;
      }
      if (!seenChatIds.has(chatIdStr)) {
        seenChatIds.add(chatIdStr);
        eligibleRecipients.push({
          chatId: chatIdStr,
          username: sub.username ? String(sub.username) : null,
        });
      }
    }

    if (ADMIN_TELEGRAM_CHAT_ID && !seenChatIds.has(ADMIN_TELEGRAM_CHAT_ID)) {
      seenChatIds.add(ADMIN_TELEGRAM_CHAT_ID);
      eligibleRecipients.push({ chatId: ADMIN_TELEGRAM_CHAT_ID, username: 'admin' });
    }

    const total = subscribers.length;
    const vipEligible = eligibleRecipients.length;

    const { token } = getActiveTelegramBotToken();
    if (!token) {
      lastSendLog = {
        senderVersion: SENDER_VERSION,
        lastSendTime: nowIso,
        source,
        total,
        vipEligible,
        sent: 0,
        failed: 0,
        blocked,
        blockedChatIds,
        telegramResponse: "Bot token yo'q",
      };
      return {
        status: 400,
        body: {
          ok: false,
          missingToken: true,
          senderVersion: SENDER_VERSION,
          lastSendTime: nowIso,
          total,
          vipEligible,
          blocked,
          sent: 0,
          failed: 0,
          telegramResponse: "Bot token yo'q",
          error: "Bot token yo'q",
          lastSendLog,
          results: [],
        },
      };
    }

    const messageText =
      requestedText.trim() ||
      [
        '🧪 TEST RAZGON SIGNAL (FOREX GENIUS UZ)',
        'Bu sinov xabari faqat faol VIP va Admin foydalanuvchilarga yuborildi.',
        `VIP + Admin: ${vipEligible} | Bloklangan (VIP emas): ${blocked}`,
      ].join('\n');

    const results: Array<{
      chat_id: string;
      username: string | null;
      ok: boolean;
      status: number;
      description?: string;
      message_id?: number;
    }> = [];

    let sent = 0;
    let failed = 0;

    for (const target of eligibleRecipients) {
      try {
        const tgRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: target.chatId,
            text: messageText,
          }),
          signal: AbortSignal.timeout(10000),
        });
        const tgJson: any = await tgRes.json().catch(() => null);
        if (tgRes.ok && tgJson?.ok === true) {
          sent++;
          results.push({
            chat_id: target.chatId,
            username: target.username,
            ok: true,
            status: tgRes.status,
            message_id: tgJson?.result?.message_id,
          });
        } else {
          failed++;
          results.push({
            chat_id: target.chatId,
            username: target.username,
            ok: false,
            status: tgRes.status,
            description: tgJson?.description ? String(tgJson.description) : `HTTP ${tgRes.status}`,
          });
        }
      } catch (err: any) {
        failed++;
        results.push({
          chat_id: target.chatId,
          username: target.username,
          ok: false,
          status: 0,
          description: err?.message ? String(err.message) : 'Telegram network error',
        });
      }
    }

    const firstFailure = results.find((r) => !r.ok);
    const overallOk = vipEligible === 0 ? true : sent > 0 && failed === 0;
    const telegramResponse = overallOk
      ? 'ok=true'
      : firstFailure?.description || 'Telegram yuborishda xatolik';

    lastSendLog = {
      senderVersion: SENDER_VERSION,
      lastSendTime: nowIso,
      source,
      total,
      vipEligible,
      sent,
      failed,
      blocked,
      blockedChatIds,
      telegramResponse,
    };

    return {
      status: overallOk ? 200 : 502,
      body: {
        ok: overallOk,
        senderVersion: SENDER_VERSION,
        lastSendTime: nowIso,
        total,
        vipEligible,
        blocked,
        sent,
        failed,
        telegramResponse,
        results,
        lastSendLog,
        error: overallOk ? undefined : telegramResponse,
      },
    };
  }

  // ================= AUTOMATIC 1-MINUTE SERVER-SIDE RAZGON SENDER =================
  const RAZGON_CHECK_INTERVAL_MS = 60 * 1000;
  const RAZGON_COOLDOWN_MS = 15 * 60 * 1000; // Prevent sending the same signal twice
  const XAU_MOVE_THRESHOLD = 3.0;
  const XAU_TRIGGER_OFFSET = 0.3;
  const XAU_SL_OFFSET = 1.2;
  const XAU_TP_OFFSET = 1.8;

  const autoSenderState: {
    enabled: boolean;
    lastCheckTime: string | null;
    lastSignalTime: string | null;
    lastSignalId: string | null;
    lastSignalDirection: 'BUY' | 'SELL' | null;
    lastSignalPrice: number | null;
    lastPrice: number | null;
    lastMove5m: number | null;
    lastSentCount: number;
    lastBlockedCount: number;
    lastStatusNote: string;
    inFlight: boolean;
  } = {
    enabled: true,
    lastCheckTime: null,
    lastSignalTime: null,
    lastSignalId: null,
    lastSignalDirection: null,
    lastSignalPrice: null,
    lastPrice: null,
    lastMove5m: null,
    lastSentCount: 0,
    lastBlockedCount: 0,
    lastStatusNote: 'Tayyor',
    inFlight: false,
  };

  const xauPriceSamples: Array<{ ts: number; price: number }> = [];

  async function fetchLiveXauPriceServer(): Promise<number | null> {
    try {
      const data = await fetchJsonWithTimeout('https://api.gold-api.com/price/XAU', 7000);
      const p = parseFloat(String(data?.price));
      if (Number.isFinite(p) && p > 0) return Number(p.toFixed(2));
    } catch {
      // fall through to Yahoo Finance fallback
    }
    try {
      const payload = await fetchCandlesForPair('XAUUSD', 'M1');
      const last = payload.candles[payload.candles.length - 1];
      if (last && Number.isFinite(last.close) && last.close > 0) {
        return Number(last.close.toFixed(2));
      }
    } catch {
      // unavailable
    }
    return null;
  }

  async function getXau5mMoveServer(currentPrice: number, nowTs: number): Promise<number> {
    const fiveMinAgo = nowTs - 5 * 60 * 1000;
    xauPriceSamples.push({ ts: nowTs, price: currentPrice });
    while (xauPriceSamples.length > 0 && xauPriceSamples[0].ts < nowTs - 15 * 60 * 1000) {
      xauPriceSamples.shift();
    }

    const recentSamples = xauPriceSamples.filter((s) => s.ts >= fiveMinAgo);
    if (recentSamples.length >= 2) {
      return Number((currentPrice - recentSamples[0].price).toFixed(2));
    }

    // Immediate baseline from real M1 candles (same source open/close spread-free delta)
    try {
      const payload = await fetchCandlesForPair('XAUUSD', 'M1');
      if (payload.candles.length >= 6) {
        const latestCandle = payload.candles[payload.candles.length - 1];
        const refCandle = payload.candles[payload.candles.length - 6];
        if (latestCandle && refCandle && latestCandle.close > 0 && refCandle.close > 0) {
          return Number((latestCandle.close - refCandle.close).toFixed(2));
        }
      }
    } catch {
      // keep 0
    }
    return 0;
  }

  async function checkDuplicateAlertInSupabase(
    pair: string,
    direction: 'BUY' | 'SELL'
  ): Promise<{ duplicate: boolean; latestId?: string; latestCreatedAt?: string; latestSent?: boolean }> {
    try {
      const sinceIso = new Date(Date.now() - RAZGON_COOLDOWN_MS).toISOString();
      const url =
        `${SUPABASE_PROJECT_URL}/rest/v1/forex_alerts` +
        `?pair=eq.${encodeURIComponent(pair)}` +
        `&direction=eq.${encodeURIComponent(direction)}` +
        `&vip_sent=eq.true` +
        `&created_at=gte.${encodeURIComponent(sinceIso)}` +
        `&order=created_at.desc&limit=1&select=id,created_at,vip_sent`;
      const res = await fetch(url, {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return { duplicate: false };
      const rows: any = await res.json().catch(() => []);
      if (Array.isArray(rows) && rows.length > 0) {
        return {
          duplicate: true,
          latestId: String(rows[0].id ?? ''),
          latestCreatedAt: String(rows[0].created_at ?? ''),
          latestSent: Boolean(rows[0].vip_sent),
        };
      }
    } catch {
      // fall through to local memory cooldown
    }
    return { duplicate: false };
  }

  async function recordSentAlertInSupabase(params: {
    pair: string;
    direction: 'BUY' | 'SELL';
    triggerPrice: number;
    confidence: number;
  }): Promise<string | null> {
    try {
      const res = await fetch(`${SUPABASE_PROJECT_URL}/rest/v1/forex_alerts`, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          pair: params.pair,
          direction: params.direction,
          trigger_price: params.triggerPrice,
          confidence: Math.round(params.confidence),
          vip_sent: true,
        }),
        signal: AbortSignal.timeout(7000),
      });
      if (!res.ok) return null;
      const rows: any = await res.json().catch(() => []);
      if (Array.isArray(rows) && rows[0]?.id !== undefined) {
        return String(rows[0].id);
      }
    } catch {
      // ignore non-fatal insert error
    }
    return null;
  }

  async function hydrateLastRealSignalFromSupabase(): Promise<void> {
    try {
      const url =
        `${SUPABASE_PROJECT_URL}/rest/v1/forex_alerts` +
        `?pair=eq.XAUUSD&vip_sent=eq.true&order=created_at.desc&limit=1` +
        `&select=id,direction,trigger_price,created_at`;
      const res = await fetch(url, {
        headers: {
          apikey: SUPABASE_KEY,
          Authorization: `Bearer ${SUPABASE_KEY}`,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) return;
      const rows: any = await res.json().catch(() => []);
      if (Array.isArray(rows) && rows[0]) {
        autoSenderState.lastSignalId = String(rows[0].id ?? '');
        autoSenderState.lastSignalTime = rows[0].created_at || null;
        autoSenderState.lastSignalDirection =
          rows[0].direction === 'BUY' || rows[0].direction === 'SELL' ? rows[0].direction : null;
        const tp = Number(rows[0].trigger_price);
        autoSenderState.lastSignalPrice = Number.isFinite(tp) ? tp : null;
      }
    } catch {
      // non-fatal
    }
  }

  async function runAutoRazgonCheck(manual = false) {
    if (autoSenderState.inFlight) return;
    if (!manual && !autoSenderState.enabled) return;

    autoSenderState.inFlight = true;
    const nowTs = Date.now();
    const nowIso = new Date(nowTs).toISOString();
    autoSenderState.lastCheckTime = nowIso;

    try {
      const currentPrice = await fetchLiveXauPriceServer();
      if (!currentPrice) {
        autoSenderState.lastStatusNote = 'XAUUSD narxi yuklanmadi';
        return;
      }

      const move5m = await getXau5mMoveServer(currentPrice, nowTs);
      const absMove = Math.abs(move5m);
      autoSenderState.lastPrice = currentPrice;
      autoSenderState.lastMove5m = move5m;

      // Same condition as app: RAZGON YAQIN (~3 daqiqa) at 60% threshold (1.8), TAYYOR at 3.0
      if (absMove < XAU_MOVE_THRESHOLD * 0.6) {
        autoSenderState.lastStatusNote = `Kutilmoqda (5m: ${move5m >= 0 ? '+' : ''}${move5m.toFixed(2)})`;
        return;
      }

      const direction: 'BUY' | 'SELL' = move5m >= 0 ? 'BUY' : 'SELL';
      const isReadyNow = absMove >= XAU_MOVE_THRESHOLD;
      const triggerNum = Number(
        (direction === 'BUY' ? currentPrice + XAU_TRIGGER_OFFSET : currentPrice - XAU_TRIGGER_OFFSET).toFixed(2)
      );
      const slNum = Number(
        (direction === 'BUY' ? currentPrice - XAU_SL_OFFSET : currentPrice + XAU_SL_OFFSET).toFixed(2)
      );
      const tpNum = Number(
        (direction === 'BUY' ? currentPrice + XAU_TP_OFFSET : currentPrice - XAU_TP_OFFSET).toFixed(2)
      );
      const confidence = isReadyNow
        ? Math.min(95, Math.round(70 + ((absMove - XAU_MOVE_THRESHOLD) / XAU_MOVE_THRESHOLD) * 20))
        : Math.min(79, Math.round(60 + (absMove / XAU_MOVE_THRESHOLD) * 15));

      // Duplicate prevention (memory + Supabase forex_alerts)
      if (
        autoSenderState.lastSignalDirection === direction &&
        autoSenderState.lastSignalTime &&
        nowTs - new Date(autoSenderState.lastSignalTime).getTime() < RAZGON_COOLDOWN_MS
      ) {
        autoSenderState.lastStatusNote = `Dublikat bloklandi (${direction})`;
        return;
      }

      const dbDup = await checkDuplicateAlertInSupabase('XAUUSD', direction);
      if (dbDup.duplicate) {
        autoSenderState.lastSignalId = dbDup.latestId || autoSenderState.lastSignalId;
        autoSenderState.lastSignalTime = dbDup.latestCreatedAt || autoSenderState.lastSignalTime;
        autoSenderState.lastSignalDirection = direction;
        autoSenderState.lastStatusNote = `Dublikat bloklandi (DB ${direction})`;
        return;
      }

      const signalHeader = isReadyNow
        ? `🚀 RAZGON BOSHLANDI | XAUUSD ${direction}`
        : `🚀 RAZGON OGOHLANTIRISH (~3 daqiqa) | XAUUSD ${direction}`;
      const messageText = [
        signalHeader,
        `Narx: ${currentPrice.toFixed(2)} (5m: ${move5m >= 0 ? '+' : ''}${move5m.toFixed(2)})`,
        `Trigger: ${triggerNum.toFixed(2)}`,
        `SL: ${slNum.toFixed(2)}`,
        `TP: ${tpNum.toFixed(2)}`,
        `Ishonch: ${confidence}%`,
      ].join('\n');

      // Send ONLY through our single unified VIP-ONLY v2 sender function
      const outcome = await sendTelegramVipOnly(messageText, 'razgon');
      autoSenderState.lastSentCount = Number(outcome.body.sent || 0);
      autoSenderState.lastBlockedCount = Number(outcome.body.blocked || 0);

      if (outcome.body.ok) {
        const savedId = await recordSentAlertInSupabase({
          pair: 'XAUUSD',
          direction,
          triggerPrice: triggerNum,
          confidence,
        });
        autoSenderState.lastSignalId = savedId || `local-${nowTs}`;
        autoSenderState.lastSignalTime = nowIso;
        autoSenderState.lastSignalDirection = direction;
        autoSenderState.lastSignalPrice = triggerNum;
        autoSenderState.lastStatusNote = `Signal yuborildi (${direction})`;
      } else {
        autoSenderState.lastStatusNote = outcome.body.missingToken
          ? "Bot token yo'q"
          : String(outcome.body.error || 'Yuborishda xatolik');
      }
    } finally {
      autoSenderState.inFlight = false;
    }
  }

  function getAutoSenderSnapshot() {
    return {
      enabled: autoSenderState.enabled,
      lastCheckTime: autoSenderState.lastCheckTime,
      lastSignalTime: autoSenderState.lastSignalTime,
      lastSignalId: autoSenderState.lastSignalId,
      lastSignalDirection: autoSenderState.lastSignalDirection,
      lastPrice: autoSenderState.lastPrice,
      lastMove5m: autoSenderState.lastMove5m,
      sent: autoSenderState.lastSentCount,
      blocked: autoSenderState.lastBlockedCount,
      note: autoSenderState.lastStatusNote,
      senderVersion: SENDER_VERSION,
    };
  }

  app.get('/api/telegram/status', async (_req, res) => {
    const { token, source } = getActiveTelegramBotToken();
    if (!token) {
      return res.json({
        configured: false,
        source: 'none',
        senderVersion: SENDER_VERSION,
        lastSendLog,
        autoSender: getAutoSenderSnapshot(),
        error: "Bot token yo'q",
      });
    }
    const check = await verifyTelegramTokenWithApi(token);
    return res.json({
      configured: check.ok,
      source,
      botUsername: check.botUsername,
      senderVersion: SENDER_VERSION,
      lastSendLog,
      autoSender: getAutoSenderSnapshot(),
      error: check.ok ? undefined : check.error,
    });
  });

  app.post('/api/telegram/auto-sender', async (req, res) => {
    if (!isSameOriginRequest(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden origin' });
    }
    if (typeof req.body?.enabled === 'boolean') {
      autoSenderState.enabled = req.body.enabled;
    }
    if (req.body?.checkNow === true) {
      await runAutoRazgonCheck(true);
    }
    return res.json({
      ok: true,
      autoSender: getAutoSenderSnapshot(),
      lastSendLog,
    });
  });

  app.post('/api/telegram/token', async (req, res) => {
    if (!isSameOriginRequest(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden origin' });
    }
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!rawToken) {
      return res.status(400).json({ ok: false, error: "Bot token bo'sh bo'lmasligi kerak" });
    }
    if (!isValidTelegramTokenFormat(rawToken)) {
      return res.status(400).json({
        ok: false,
        error: "Bot token formati noto'g'ri (masalan: 123456789:AA...)",
      });
    }
    const check = await verifyTelegramTokenWithApi(rawToken);
    if (!check.ok) {
      return res.status(400).json({
        ok: false,
        configured: false,
        error: check.error || 'Telegram getMe xatosi',
      });
    }
    runtimeTelegramBotToken = rawToken;
    return res.json({
      ok: true,
      configured: true,
      source: 'runtime',
      botUsername: check.botUsername,
      senderVersion: SENDER_VERSION,
      lastSendLog,
      autoSender: getAutoSenderSnapshot(),
    });
  });

  // Single unified endpoint used by BOTH Test button and real RAZGON signals
  app.post('/api/telegram/send', async (req, res) => {
    if (!isSameOriginRequest(req)) {
      return res.status(403).json({ ok: false, error: 'Forbidden origin' });
    }
    const requestedText = String(req.body?.message ?? req.body?.text ?? '');
    const source: 'test' | 'razgon' | 'warning' = req.body?.test
      ? 'test'
      : req.body?.source === 'warning'
      ? 'warning'
      : 'razgon';
    const outcome = await sendTelegramVipOnly(requestedText, source);
    return res.status(outcome.status).json({
      ...outcome.body,
      autoSender: getAutoSenderSnapshot(),
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const port = process.env.PORT || 3000;
  app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
    // Hydrate last sent alert from Supabase and start server-side 1-minute scheduler
    hydrateLastRealSignalFromSupabase().finally(() => {
      setTimeout(() => {
        runAutoRazgonCheck(false).catch(() => {});
      }, 10_000);
      setInterval(() => {
        runAutoRazgonCheck(false).catch(() => {});
      }, RAZGON_CHECK_INTERVAL_MS);
    });
  });
}

startServer();
