import type { MarketPrice, SignalDirection, TimedPricePoint, TradeSignal } from '../src/types/trading.ts';
import { POLITICAL_DISCLOSURES } from './politicalData.ts';

interface SignalTemplate {
  id: string;
  disclosureId: string;
  symbol: string;
  direction: SignalDirection;
  timeframe: '4H' | '1D' | '1W';
  entryBufferPct: number;
  stopPct: number;
  tp1Pct: number;
  tp2Pct: number;
  leverageSuggested: number;
  rationaleFa: string;
  invalidationFa: string;
}

const SIGNAL_TEMPLATES: SignalTemplate[] = [
  {
    id: 'sig-wlfi-eth',
    disclosureId: 'disc-wlfi-eth-aave',
    symbol: 'ETH/USDT',
    direction: 'LONG',
    timeframe: '1D',
    entryBufferPct: 0.65,
    stopPct: 3.4,
    tp1Pct: 7.8,
    tp2Pct: 14.5,
    leverageSuggested: 5,
    rationaleFa:
      'انباشت مستقیم اتریوم در کیف‌پول خزانه World Liberty Financial به‌عنوان بزرگ‌ترین وزن پرتفوی آن‌چین این نهاد، هم‌زمان با حفظ ساختار صعودی قیمت.',
    invalidationFa: 'بسته شدن کندل روزانه زیر ناحیه ابطال و خروج نقدینگی خالص از آدرس خزانه.',
  },
  {
    id: 'sig-wlfi-link',
    disclosureId: 'disc-wlfi-eth-aave',
    symbol: 'LINK/USDT',
    direction: 'LONG',
    timeframe: '4H',
    entryBufferPct: 0.85,
    stopPct: 4.1,
    tp1Pct: 9.2,
    tp2Pct: 16.8,
    leverageSuggested: 5,
    rationaleFa:
      'ادغام استانداردهای اوراکل Chainlink در زیرساخت پروتکل‌های دیفای و خریدهای مستند آن‌چین خزانه منتسب به خانواده ترامپ.',
    invalidationFa: 'شکست حمایت میان‌مدت در تایم‌فریم ۴ ساعته و کاهش حجم معاملات اسپات.',
  },
  {
    id: 'sig-wlfi-aave',
    disclosureId: 'disc-wlfi-eth-aave',
    symbol: 'AAVE/USDT',
    direction: 'LONG',
    timeframe: '1D',
    entryBufferPct: 0.8,
    stopPct: 4.2,
    tp1Pct: 9.5,
    tp2Pct: 17.5,
    leverageSuggested: 4,
    rationaleFa:
      'انتخاب پروتکل Aave برای استقرار بازارهای وام‌دهی در افشاگری‌های خزانه WLFI و خرید مستقیم توکن حاکمیتی AAVE.',
    invalidationFa: 'از دست رفتن کف ساختار صعودی روزانه با حجم فروش بالاتر از میانگین ۲۰ روزه.',
  },
  {
    id: 'sig-wlfi-ondo',
    disclosureId: 'disc-wlfi-ondo-trx',
    symbol: 'ONDO/USDT',
    direction: 'LONG',
    timeframe: '1D',
    entryBufferPct: 0.9,
    stopPct: 4.6,
    tp1Pct: 10.4,
    tp2Pct: 19.0,
    leverageSuggested: 4,
    rationaleFa:
      'تمرکز خزانه آن‌چین بر توکنیزه‌سازی اوراق قرضه خزانه آمریکا (RWA) و ورود سرمایه نهادی در امتداد مقررات‌زدایی مالی.',
    invalidationFa: 'افت بازده و شکست سطح ابطال در تایم‌فریم روزانه.',
  },
  {
    id: 'sig-tariff-eurusd',
    disclosureId: 'disc-tariff-eurusd',
    symbol: 'EUR/USD',
    direction: 'SHORT',
    timeframe: '1D',
    entryBufferPct: 0.14,
    stopPct: 0.62,
    tp1Pct: 1.45,
    tp2Pct: 2.35,
    leverageSuggested: 15,
    rationaleFa:
      'سیاست‌های تعرفه‌ای کاخ سفید و واگرایی سیاست پولی فدرال‌رزرو و بانک مرکزی اروپا که به تقویت شاخص دلار (DXY) و فشار فروش بر یورو منجر می‌شود.',
    invalidationFa: 'تثبیت کندل روزانه بالای مقاومت کلیدی همراه با عقب‌نشینی تعرفه‌ای.',
  },
  {
    id: 'sig-tariff-usdcad',
    disclosureId: 'disc-tariff-eurusd',
    symbol: 'USD/CAD',
    direction: 'LONG',
    timeframe: '4H',
    entryBufferPct: 0.12,
    stopPct: 0.55,
    tp1Pct: 1.25,
    tp2Pct: 2.1,
    leverageSuggested: 15,
    rationaleFa:
      'تشدید ریسک‌های تجاری آمریکای شمالی و تضعیف دلار کانادا در برابر دلار آمریکا بر مبنای دستورالعمل‌های تعرفه‌ای اخیر.',
    invalidationFa: 'بازگشت قیمت به زیر حمایت ۴ ساعته و کاهش بازده اوراق ۲ ساله آمریکا.',
  },
  {
    id: 'sig-lummis-btc',
    disclosureId: 'disc-lummis-btc',
    symbol: 'BTC/USDT',
    direction: 'LONG',
    timeframe: '1W',
    entryBufferPct: 0.6,
    stopPct: 3.1,
    tp1Pct: 7.4,
    tp2Pct: 13.8,
    leverageSuggested: 5,
    rationaleFa:
      'پیشرفت لایحه ذخیره استراتژیک بیت‌کوین در کمیته بانکداری سنا به گزارش رسمی Senate EFD و هم‌زمانی با تقاضای صندوق‌های ETF.',
    invalidationFa: 'بسته شدن کندل هفتگی زیر محدوده حد ضرر ساختاری.',
  },
  {
    id: 'sig-gottheimer-xrp',
    disclosureId: 'disc-gottheimer-xrp-sol',
    symbol: 'XRP/USDT',
    direction: 'LONG',
    timeframe: '4H',
    entryBufferPct: 0.95,
    stopPct: 4.4,
    tp1Pct: 9.8,
    tp2Pct: 18.2,
    leverageSuggested: 4,
    rationaleFa:
      'گزارش‌های STOCK Act کمیته خدمات مالی مجلس نمایندگان در حوزه زیرساخت تسویه پرداخت‌های فرامرزی و کاهش ریسک حقوقی شبکه‌های پرداخت.',
    invalidationFa: 'شکست حمایت کلیدی ۴ ساعته و واگرایی منفی در مومنتوم.',
  },
  {
    id: 'sig-tuberville-xauusd',
    disclosureId: 'disc-tuberville-gold-jpy',
    symbol: 'XAU/USD',
    direction: 'LONG',
    timeframe: '1D',
    entryBufferPct: 0.28,
    stopPct: 1.15,
    tp1Pct: 2.65,
    tp2Pct: 4.5,
    leverageSuggested: 10,
    rationaleFa:
      'خریدهای گزارش‌شده در بخش فلزات گران‌بها و پوشش ریسک ژئوپلیتیک و کسری بودجه در گزارش‌های سنای آمریکا (Senate EFD).',
    invalidationFa: 'شکست خط روند صعودی روزانه هم‌زمان با جهش غیرمنتظره بازده واقعی اوراق خزانه.',
  },
  {
    id: 'sig-tuberville-usdjpy',
    disclosureId: 'disc-tuberville-gold-jpy',
    symbol: 'USD/JPY',
    direction: 'SHORT',
    timeframe: '4H',
    entryBufferPct: 0.16,
    stopPct: 0.68,
    tp1Pct: 1.55,
    tp2Pct: 2.6,
    leverageSuggested: 12,
    rationaleFa:
      'افزایش موقعیت‌های دفاعی و پوشش ریسک در اسناد سنا که معمولاً با افزایش تقاضا برای ارزهای پناهگاه امن (ین ژاپن) در دوره‌های تنش همراه است.',
    invalidationFa: 'عبور پرقدرت از سقف نوسانی اخیر و تثبیت بالای آن.',
  },
  {
    id: 'sig-pelosi-sol',
    disclosureId: 'disc-pelosi-gbp-sol',
    symbol: 'SOL/USDT',
    direction: 'LONG',
    timeframe: '1D',
    entryBufferPct: 0.85,
    stopPct: 4.0,
    tp1Pct: 8.8,
    tp2Pct: 16.2,
    leverageSuggested: 5,
    rationaleFa:
      'چرخش سرمایه ریسک‌پذیر پس از افشای اختیار معامله‌های فناوری بزرگ در مجلس نمایندگان و افزایش سهم اکوسیستم‌های پرسرعت.',
    invalidationFa: 'بسته شدن کندل روزانه زیر سطح حد ضرر مشخص‌شده.',
  },
  {
    id: 'sig-pelosi-gbpusd',
    disclosureId: 'disc-pelosi-gbp-sol',
    symbol: 'GBP/USD',
    direction: 'SHORT',
    timeframe: '4H',
    entryBufferPct: 0.14,
    stopPct: 0.58,
    tp1Pct: 1.32,
    tp2Pct: 2.2,
    leverageSuggested: 15,
    rationaleFa:
      'تغییر جریان سرمایه به سمت دارایی‌های دلاری آمریکا هم‌سو با بازده بالاتر فناوری و نرخ بهره آمریکا در مقایسه با اقتصاد بریتانیا.',
    invalidationFa: 'بازگشت قیمت به بالای سقف ساختار نزولی ۴ ساعته.',
  },
];

function roundTo(val: number, decimals: number): number {
  return Number(val.toFixed(decimals));
}

function resolvePriceAtTimestamp(market: MarketPrice, isoTime: string): number {
  const series = market.timedHistory;
  if (!series || series.length === 0) return market.price;

  const targetMs = new Date(isoTime).getTime();
  if (!Number.isFinite(targetMs)) return market.price;

  if (targetMs <= series[0].t) {
    return roundTo(series[0].p, market.decimals);
  }
  if (targetMs >= series[series.length - 1].t) {
    return roundTo(series[series.length - 1].p, market.decimals);
  }

  for (let i = 0; i < series.length - 1; i++) {
    const a = series[i];
    const b = series[i + 1];
    if (targetMs >= a.t && targetMs <= b.t) {
      const span = b.t - a.t;
      if (span <= 0) return roundTo(a.p, market.decimals);
      const ratio = (targetMs - a.t) / span;
      return roundTo(a.p + (b.p - a.p) * ratio, market.decimals);
    }
  }

  return market.price;
}

function buildChartSeries(market: MarketPrice, entryIso: string): TimedPricePoint[] {
  const series = market.timedHistory ?? [];
  if (series.length === 0) {
    return [{ t: Date.now(), p: market.price }];
  }

  const entryMs = new Date(entryIso).getTime();
  const entryIdx = series.findIndex((pt) => pt.t >= entryMs);
  // Start ~8 candles before entry so user sees context leading up to entry, or show full available window
  const startIdx = entryIdx >= 0 ? Math.max(0, entryIdx - 8) : Math.max(0, series.length - 48);
  const sliced = series.slice(startIdx).map((pt) => ({ t: pt.t, p: pt.p }));

  const lastPt = sliced[sliced.length - 1];
  const nowMs = Date.now();
  if (!lastPt || Math.abs(lastPt.p - market.price) > market.pipSize * 0.1 || nowMs - lastPt.t > 300_000) {
    sliced.push({ t: nowMs, p: market.price });
  }
  return sliced;
}

export function buildLiveSignals(prices: Record<string, MarketPrice>): TradeSignal[] {
  const signals: TradeSignal[] = [];

  for (const tpl of SIGNAL_TEMPLATES) {
    const market = prices[tpl.symbol];
    const disclosure = POLITICAL_DISCLOSURES.find((d) => d.id === tpl.disclosureId);
    if (!market || !disclosure) continue;

    const p = market.price;
    const dec = market.decimals;

    const priceAtSignal = resolvePriceAtTimestamp(market, disclosure.disclosureTimeIso);
    const rawMovePct =
      tpl.direction === 'LONG'
        ? ((p - priceAtSignal) / priceAtSignal) * 100
        : ((priceAtSignal - p) / priceAtSignal) * 100;

    const currentProfitPct = Number(rawMovePct.toFixed(2));
    const leveragedProfitPct = Number((rawMovePct * tpl.leverageSuggested).toFixed(2));
    const profitPer1000Usd = Number(((1000 * leveragedProfitPct) / 100).toFixed(2));
    const pipGainRaw =
      tpl.direction === 'LONG'
        ? (p - priceAtSignal) / market.pipSize
        : (priceAtSignal - p) / market.pipSize;
    const pipGain = Number(pipGainRaw.toFixed(1));

    let entryMin: number;
    let entryMax: number;
    let stopLoss: number;
    let takeProfit1: number;
    let takeProfit2: number;

    if (tpl.direction === 'LONG') {
      entryMin = roundTo(p * (1 - tpl.entryBufferPct / 100), dec);
      entryMax = roundTo(p * (1 + (tpl.entryBufferPct * 0.45) / 100), dec);
      stopLoss = roundTo(p * (1 - tpl.stopPct / 100), dec);
      takeProfit1 = roundTo(p * (1 + tpl.tp1Pct / 100), dec);
      takeProfit2 = roundTo(p * (1 + tpl.tp2Pct / 100), dec);
    } else {
      entryMin = roundTo(p * (1 - (tpl.entryBufferPct * 0.45) / 100), dec);
      entryMax = roundTo(p * (1 + tpl.entryBufferPct / 100), dec);
      stopLoss = roundTo(p * (1 + tpl.stopPct / 100), dec);
      takeProfit1 = roundTo(p * (1 - tpl.tp1Pct / 100), dec);
      takeProfit2 = roundTo(p * (1 - tpl.tp2Pct / 100), dec);
    }

    const riskReward = Number((tpl.tp1Pct / tpl.stopPct).toFixed(2));

    signals.push({
      id: tpl.id,
      disclosureId: disclosure.id,
      profileId: disclosure.profileId,
      profileNameFa: disclosure.profileNameFa,
      institutionFa: disclosure.institutionFa,
      symbol: tpl.symbol,
      nameFa: market.nameFa,
      category: market.category,
      direction: tpl.direction,
      timeframe: tpl.timeframe,
      status: 'ACTIVE',
      livePrice: p,
      priceAtSignal,
      currentProfitPct,
      leveragedProfitPct,
      profitPer1000Usd,
      pipGain,
      tradeTimeIso: disclosure.transactionTimeIso,
      disclosureTimeIso: disclosure.disclosureTimeIso,
      entryMin,
      entryMax,
      stopLoss,
      takeProfit1,
      takeProfit2,
      riskReward,
      stopDistancePct: tpl.stopPct,
      tp1DistancePct: tpl.tp1Pct,
      leverageSuggested: tpl.leverageSuggested,
      filingLagDays: disclosure.lagDays,
      sourceAttributionFa: disclosure.sourceAttributionFa,
      rationaleFa: tpl.rationaleFa,
      invalidationFa: tpl.invalidationFa,
      createdAt: market.updatedAt,
      decimals: dec,
      sparkline: market.sparkline,
      chartSeries: buildChartSeries(market, disclosure.disclosureTimeIso),
    });
  }

  return signals;
}
