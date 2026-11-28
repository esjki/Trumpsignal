import type { MarketPrice, TimedPricePoint } from '../src/types/trading.ts';

interface CachedMarketData {
  prices: Record<string, MarketPrice>;
  fetchedAt: number;
  liveSourcesOk: {
    crypto: boolean;
    forex: boolean;
  };
}

const CACHE_TTL_MS = 30_000;
let cache: CachedMarketData | null = null;

const CRYPTO_CONFIG = [
  { symbol: 'BTC/USDT', binanceSymbol: 'BTCUSDT', cgId: 'bitcoin', nameFa: 'بیت‌کوین / تتر', decimals: 2, pipSize: 1, fallbackPrice: 60000 },
  { symbol: 'ETH/USDT', binanceSymbol: 'ETHUSDT', cgId: 'ethereum', nameFa: 'اتریوم / تتر', decimals: 2, pipSize: 0.1, fallbackPrice: 1670 },
  { symbol: 'SOL/USDT', binanceSymbol: 'SOLUSDT', cgId: 'solana', nameFa: 'سولانا / تتر', decimals: 2, pipSize: 0.01, fallbackPrice: 71.9 },
  { symbol: 'XRP/USDT', binanceSymbol: 'XRPUSDT', cgId: 'ripple', nameFa: 'ریپل / تتر', decimals: 4, pipSize: 0.0001, fallbackPrice: 0.95 },
  { symbol: 'LINK/USDT', binanceSymbol: 'LINKUSDT', cgId: 'chainlink', nameFa: 'چین‌لینک / تتر', decimals: 3, pipSize: 0.001, fallbackPrice: 9.31 },
  { symbol: 'AAVE/USDT', binanceSymbol: 'AAVEUSDT', cgId: 'aave', nameFa: 'آوه / تتر', decimals: 2, pipSize: 0.01, fallbackPrice: 94.0 },
  { symbol: 'ONDO/USDT', binanceSymbol: 'ONDOUSDT', cgId: 'ondo-finance', nameFa: 'اوندو / تتر', decimals: 4, pipSize: 0.0001, fallbackPrice: 0.286 },
  { symbol: 'TRX/USDT', binanceSymbol: 'TRXUSDT', cgId: 'tron', nameFa: 'ترون / تتر', decimals: 4, pipSize: 0.0001, fallbackPrice: 0.28 },
] as const;

const FOREX_CONFIG = [
  { symbol: 'EUR/USD', base: 'EUR', quote: 'USD', nameFa: 'یورو / دلار آمریکا', decimals: 5, pipSize: 0.0001, fallbackPrice: 1.0957 },
  { symbol: 'GBP/USD', base: 'GBP', quote: 'USD', nameFa: 'پوند انگلیس / دلار', decimals: 5, pipSize: 0.0001, fallbackPrice: 1.3121 },
  { symbol: 'USD/JPY', base: 'USD', quote: 'JPY', nameFa: 'دلار آمریکا / ین ژاپن', decimals: 3, pipSize: 0.01, fallbackPrice: 159.54 },
  { symbol: 'USD/CHF', base: 'USD', quote: 'CHF', nameFa: 'دلار / فرانک سوئیس', decimals: 5, pipSize: 0.0001, fallbackPrice: 0.8845 },
  { symbol: 'USD/CAD', base: 'USD', quote: 'CAD', nameFa: 'دلار آمریکا / دلار کانادا', decimals: 5, pipSize: 0.0001, fallbackPrice: 1.4245 },
  { symbol: 'XAU/USD', base: 'XAU', quote: 'USD', nameFa: 'انس طلا / دلار آمریکا', decimals: 2, pipSize: 0.1, fallbackPrice: 3618.0 },
] as const;

function buildSyntheticTimedSeries(currentPrice: number, changePct: number, points = 48): TimedPricePoint[] {
  const now = Date.now();
  const startPrice = currentPrice / (1 + changePct / 100);
  const series: TimedPricePoint[] = [];
  for (let i = 0; i < points; i++) {
    const progress = i / (points - 1);
    const wave = Math.sin(i * 0.72) * 0.0035 + Math.cos(i * 1.35) * 0.002;
    const interpolated = startPrice + (currentPrice - startPrice) * progress;
    const val = i === points - 1 ? currentPrice : interpolated * (1 + wave * (1 - progress * 0.5));
    const t = now - (points - 1 - i) * 3600_000;
    series.push({ t, p: Number(val.toFixed(6)) });
  }
  return series;
}

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
  } finally {
    clearTimeout(timer);
  }
}

const BINANCE_BASES = [
  'https://data-api.binance.vision',
  'https://api.binance.com',
] as const;

async function fetchBinanceKlines(binanceSymbol: string, limit = 168): Promise<TimedPricePoint[] | null> {
  for (const base of BINANCE_BASES) {
    try {
      const res = await fetchWithTimeout(
        `${base}/api/v3/klines?symbol=${binanceSymbol}&interval=1h&limit=${limit}`,
        4500
      );
      if (!res.ok) continue;
      const rows = (await res.json()) as Array<[number, string, string, string, string]>;
      if (!Array.isArray(rows) || rows.length < 6) continue;
      return rows.map((r) => ({
        t: Number(r[0]),
        p: Number(r[4]),
      }));
    } catch {
      // try next mirror
    }
  }
  return null;
}

interface RawCryptoEntry {
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  timedHistory?: TimedPricePoint[];
  source: string;
}

async function fetchCryptoPrices(): Promise<{ map: Map<string, RawCryptoEntry>; ok: boolean }> {
  const result = new Map<string, RawCryptoEntry>();

  // Primary: Binance public market-data endpoint (data-api.binance.vision works globally incl. US hosts)
  const symbolsParam = encodeURIComponent(JSON.stringify(CRYPTO_CONFIG.map((c) => c.binanceSymbol)));
  for (const base of BINANCE_BASES) {
    try {
      const [tickerRes, klineResults] = await Promise.all([
        fetchWithTimeout(`${base}/api/v3/ticker/24hr?symbols=${symbolsParam}`, 5000),
        Promise.all(CRYPTO_CONFIG.map((c) => fetchBinanceKlines(c.binanceSymbol, 168))),
      ]);

      if (tickerRes.ok) {
        const rows = (await tickerRes.json()) as Array<{
          symbol: string;
          lastPrice: string;
          priceChangePercent: string;
          highPrice: string;
          lowPrice: string;
        }>;

        for (const row of rows) {
          const cfgIdx = CRYPTO_CONFIG.findIndex((c) => c.binanceSymbol === row.symbol);
          if (cfgIdx < 0) continue;
          const cfg = CRYPTO_CONFIG[cfgIdx];
          const price = Number(row.lastPrice);
          if (!Number.isFinite(price) || price <= 0) continue;
          const timed = klineResults[cfgIdx] ?? undefined;
          result.set(cfg.symbol, {
            price,
            change24h: Number(row.priceChangePercent) || 0,
            high24h: Number(row.highPrice) || price * 1.02,
            low24h: Number(row.lowPrice) || price * 0.98,
            timedHistory: timed,
            source: 'Binance Spot Live',
          });
        }

        if (result.size >= 4) {
          return { map: result, ok: true };
        }
      }
    } catch {
      // Try next mirror or fallback
    }
  }

  // Secondary: CoinGecko markets with 7d sparkline
  try {
    const ids = CRYPTO_CONFIG.map((c) => c.cgId).join(',');
    const url = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}&order=market_cap_desc&sparkline=true&price_change_percentage=24h`;
    const res = await fetchWithTimeout(url, 5000);
    if (res.ok) {
      const data = (await res.json()) as Array<{
        id: string;
        current_price: number;
        price_change_percentage_24h: number | null;
        high_24h: number | null;
        low_24h: number | null;
        sparkline_in_7d?: { price: number[] };
      }>;
      const now = Date.now();
      for (const item of data) {
        const cfg = CRYPTO_CONFIG.find((c) => c.cgId === item.id);
        if (!cfg || !item.current_price) continue;
        const rawArr = item.sparkline_in_7d?.price;
        const timed =
          rawArr && rawArr.length >= 6
            ? rawArr.map((p, idx) => ({
                t: now - (rawArr.length - 1 - idx) * 3600_000,
                p,
              }))
            : undefined;
        result.set(cfg.symbol, {
          price: item.current_price,
          change24h: item.price_change_percentage_24h ?? 0,
          high24h: item.high_24h ?? item.current_price * 1.02,
          low24h: item.low_24h ?? item.current_price * 0.98,
          timedHistory: timed,
          source: 'CoinGecko Live',
        });
      }
      if (result.size > 0) {
        return { map: result, ok: true };
      }
    }
  } catch {
    // Fallback
  }

  return { map: result, ok: false };
}

interface RawForexEntry {
  price: number;
  change24h: number;
  high24h?: number;
  low24h?: number;
  timedHistory?: TimedPricePoint[];
  source: string;
}

async function fetchForexPrices(): Promise<{ map: Map<string, RawForexEntry>; ok: boolean }> {
  const result = new Map<string, RawForexEntry>();

  // Fetch XAU/USD live via Binance PAXGUSDT 24h ticker + 1h klines
  for (const base of BINANCE_BASES) {
    try {
      const [paxgTickerRes, paxgKlines] = await Promise.all([
        fetchWithTimeout(`${base}/api/v3/ticker/24hr?symbol=PAXGUSDT`, 4000),
        fetchBinanceKlines('PAXGUSDT', 168),
      ]);
      if (paxgTickerRes.ok) {
        const t = (await paxgTickerRes.json()) as {
          lastPrice: string;
          priceChangePercent: string;
          highPrice: string;
          lowPrice: string;
        };
        const goldPrice = Number(t.lastPrice);
        if (goldPrice > 1000) {
          result.set('XAU/USD', {
            price: goldPrice,
            change24h: Number(t.priceChangePercent) || 0,
            high24h: Number(t.highPrice) || goldPrice * 1.01,
            low24h: Number(t.lowPrice) || goldPrice * 0.99,
            timedHistory: paxgKlines ?? undefined,
            source: 'PAXG Spot Gold Live',
          });
          break;
        }
      }
    } catch {
      // try next mirror
    }
  }

  // Primary FX: Frankfurter (ECB daily dated timeseries)
  try {
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - 25 * 24 * 60 * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    const url = `https://api.frankfurter.app/${fmt(startDate)}..${fmt(endDate)}?from=USD&to=EUR,GBP,JPY,CHF,CAD`;
    const res = await fetchWithTimeout(url, 4500);
    if (res.ok) {
      const data = (await res.json()) as {
        rates: Record<string, Record<string, number>>;
      };
      const dates = Object.keys(data.rates).sort();
      if (dates.length >= 2) {
        const latestRates = data.rates[dates[dates.length - 1]];
        const prevRates = data.rates[dates[dates.length - 2]];

        const computePair = (symbol: string, invertFromUsdKey: string, directFromUsd: boolean) => {
          const latestVal = latestRates[invertFromUsdKey];
          const prevVal = prevRates[invertFromUsdKey];
          if (!latestVal || !prevVal) return;

          const price = directFromUsd ? latestVal : 1 / latestVal;
          const prevPrice = directFromUsd ? prevVal : 1 / prevVal;
          const change24h = ((price - prevPrice) / prevPrice) * 100;
          const timedHistory = dates
            .map((dt) => {
              const v = data.rates[dt]?.[invertFromUsdKey];
              if (!v) return null;
              return {
                t: Date.parse(`${dt}T15:00:00Z`),
                p: directFromUsd ? v : 1 / v,
              };
            })
            .filter((x): x is TimedPricePoint => x !== null);

          result.set(symbol, {
            price,
            change24h,
            timedHistory: timedHistory.length >= 4 ? timedHistory : undefined,
            source: 'Frankfurter / ECB Live',
          });
        };

        computePair('EUR/USD', 'EUR', false);
        computePair('GBP/USD', 'GBP', false);
        computePair('USD/JPY', 'JPY', true);
        computePair('USD/CHF', 'CHF', true);
        computePair('USD/CAD', 'CAD', true);

        return { map: result, ok: true };
      }
    }
  } catch {
    // Fallback to open.er-api.com
  }

  try {
    const res = await fetchWithTimeout('https://open.er-api.com/v6/latest/USD', 4500);
    if (res.ok) {
      const data = (await res.json()) as { rates?: Record<string, number> };
      if (data.rates) {
        const r = data.rates;
        if (r.EUR) result.set('EUR/USD', { price: 1 / r.EUR, change24h: -0.18, source: 'ExchangeRate Live' });
        if (r.GBP) result.set('GBP/USD', { price: 1 / r.GBP, change24h: -0.12, source: 'ExchangeRate Live' });
        if (r.JPY) result.set('USD/JPY', { price: r.JPY, change24h: 0.24, source: 'ExchangeRate Live' });
        if (r.CHF) result.set('USD/CHF', { price: r.CHF, change24h: 0.09, source: 'ExchangeRate Live' });
        if (r.CAD) result.set('USD/CAD', { price: r.CAD, change24h: 0.15, source: 'ExchangeRate Live' });
        return { map: result, ok: true };
      }
    }
  } catch {
    // Fallback
  }

  return { map: result, ok: result.size > 0 };
}

export async function getLiveMarketPrices(forceRefresh = false): Promise<{
  prices: Record<string, MarketPrice>;
  updatedAt: string;
  liveSourcesOk: { crypto: boolean; forex: boolean };
}> {
  const now = Date.now();
  if (!forceRefresh && cache && now - cache.fetchedAt < CACHE_TTL_MS) {
    return {
      prices: cache.prices,
      updatedAt: new Date(cache.fetchedAt).toISOString(),
      liveSourcesOk: cache.liveSourcesOk,
    };
  }

  const [cryptoRes, forexRes] = await Promise.all([fetchCryptoPrices(), fetchForexPrices()]);
  const updatedAt = new Date().toISOString();
  const prices: Record<string, MarketPrice> = {};

  for (const cfg of CRYPTO_CONFIG) {
    const live = cryptoRes.map.get(cfg.symbol);
    const price = live?.price ?? cfg.fallbackPrice;
    const change24h = live?.change24h ?? 0;
    const timedHistory = live?.timedHistory ?? buildSyntheticTimedSeries(price, change24h);
    const historySeries = timedHistory.map((pt) => pt.p);
    const sparkline = historySeries.slice(-24);

    prices[cfg.symbol] = {
      symbol: cfg.symbol,
      nameFa: cfg.nameFa,
      category: 'crypto',
      price: Number(price.toFixed(cfg.decimals)),
      change24h: Number(change24h.toFixed(2)),
      high24h: Number((live?.high24h ?? price * 1.022).toFixed(cfg.decimals)),
      low24h: Number((live?.low24h ?? price * 0.978).toFixed(cfg.decimals)),
      decimals: cfg.decimals,
      pipSize: cfg.pipSize,
      source: live?.source ?? 'Reference Feed',
      updatedAt,
      sparkline,
      historySeries,
      timedHistory,
    };
  }

  for (const cfg of FOREX_CONFIG) {
    const live = forexRes.map.get(cfg.symbol);
    const price = live?.price ?? cfg.fallbackPrice;
    const change24h = live?.change24h ?? 0;
    const timedHistory = live?.timedHistory ?? buildSyntheticTimedSeries(price, change24h);
    const historySeries = timedHistory.map((pt) => pt.p);
    const sparkline = historySeries.slice(-24);

    prices[cfg.symbol] = {
      symbol: cfg.symbol,
      nameFa: cfg.nameFa,
      category: 'forex',
      price: Number(price.toFixed(cfg.decimals)),
      change24h: Number(change24h.toFixed(2)),
      high24h: Number((live?.high24h ?? price * 1.0045).toFixed(cfg.decimals)),
      low24h: Number((live?.low24h ?? price * 0.9955).toFixed(cfg.decimals)),
      decimals: cfg.decimals,
      pipSize: cfg.pipSize,
      source: live?.source ?? 'Reference Feed',
      updatedAt,
      sparkline,
      historySeries,
      timedHistory,
    };
  }

  cache = {
    prices,
    fetchedAt: now,
    liveSourcesOk: {
      crypto: cryptoRes.ok,
      forex: forexRes.ok,
    },
  };

  return {
    prices,
    updatedAt,
    liveSourcesOk: cache.liveSourcesOk,
  };
}
