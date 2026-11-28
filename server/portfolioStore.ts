import fs from 'node:fs';
import path from 'node:path';
import type { AutoCopyRule, CopiedTrade, MarketPrice, PortfolioState, RiskSettings, TradeSignal } from '../src/types/trading.ts';
import { POLITICAL_PROFILES } from './politicalData.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const PORTFOLIO_FILE = path.join(DATA_DIR, 'portfolio.json');

function createDefaultState(): PortfolioState {
  const defaultAutoCopy: AutoCopyRule[] = POLITICAL_PROFILES.map((p, idx) => ({
    profileId: p.id,
    enabled: idx === 0 || idx === 1,
    maxMarginPerTradeUsd: idx === 0 ? 500 : 350,
    leverageCrypto: 5,
    leverageForex: 15,
    markets: p.focusMarkets,
  }));

  const defaultRisk: RiskSettings = {
    accountBalanceUsd: 10000,
    riskPerTradePct: 2,
    defaultCryptoLeverage: 5,
    defaultForexLeverage: 15,
    maxOpenPositions: 8,
  };

  return {
    balanceUsd: 10000,
    initialBalanceUsd: 10000,
    riskSettings: defaultRisk,
    autoCopyRules: defaultAutoCopy,
    trades: [],
    updatedAt: new Date().toISOString(),
  };
}

function ensureLoaded(): PortfolioState {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(PORTFOLIO_FILE)) {
      const init = createDefaultState();
      fs.writeFileSync(PORTFOLIO_FILE, JSON.stringify(init, null, 2), 'utf8');
      return init;
    }
    const raw = fs.readFileSync(PORTFOLIO_FILE, 'utf8');
    const parsed = JSON.parse(raw) as PortfolioState;
    if (!parsed || typeof parsed.balanceUsd !== 'number' || !Array.isArray(parsed.trades)) {
      const init = createDefaultState();
      fs.writeFileSync(PORTFOLIO_FILE, JSON.stringify(init, null, 2), 'utf8');
      return init;
    }
    return parsed;
  } catch {
    return createDefaultState();
  }
}

function saveState(state: PortfolioState): PortfolioState {
  state.updatedAt = new Date().toISOString();
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(PORTFOLIO_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only environments
  }
  return state;
}

export function getPortfolio(): PortfolioState {
  return ensureLoaded();
}

export function copySignalTrade(
  signal: TradeSignal,
  marginUsd: number,
  leverage: number,
  customNoteFa?: string
): { state: PortfolioState; trade: CopiedTrade } {
  const state = ensureLoaded();
  const safeMargin = Math.max(25, Math.min(marginUsd, state.balanceUsd));
  const safeLeverage = Math.max(1, Math.min(leverage, signal.category === 'forex' ? 50 : 25));

  if (state.balanceUsd < safeMargin) {
    throw new Error('موجودی آزاد حساب برای باز کردن این معامله کافی نیست.');
  }

  const openCount = state.trades.filter((t) => t.status === 'OPEN').length;
  if (openCount >= state.riskSettings.maxOpenPositions) {
    throw new Error(`حداکثر تعداد پوزیشن‌های باز (${state.riskSettings.maxOpenPositions}) تکمیل شده است.`);
  }

  const positionSizeUsd = Number((safeMargin * safeLeverage).toFixed(2));
  const units = Number((positionSizeUsd / signal.livePrice).toFixed(6));

  const trade: CopiedTrade = {
    id: `trd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    signalId: signal.id,
    profileId: signal.profileId,
    profileNameFa: signal.profileNameFa,
    symbol: signal.symbol,
    category: signal.category,
    direction: signal.direction,
    entryPrice: signal.livePrice,
    stopLoss: signal.stopLoss,
    takeProfit1: signal.takeProfit1,
    takeProfit2: signal.takeProfit2,
    marginUsd: Number(safeMargin.toFixed(2)),
    leverage: safeLeverage,
    positionSizeUsd,
    units,
    status: 'OPEN',
    openedAt: new Date().toISOString(),
    noteFa: customNoteFa,
  };

  state.balanceUsd = Number((state.balanceUsd - safeMargin).toFixed(2));
  state.trades.unshift(trade);
  return { state: saveState(state), trade };
}

export function closeCopiedTrade(
  tradeId: string,
  prices: Record<string, MarketPrice>
): { state: PortfolioState; trade: CopiedTrade } {
  const state = ensureLoaded();
  const trade = state.trades.find((t) => t.id === tradeId);
  if (!trade) {
    throw new Error('معامله مورد نظر یافت نشد.');
  }
  if (trade.status === 'CLOSED') {
    throw new Error('این معامله قبلاً بسته شده است.');
  }

  const livePrice = prices[trade.symbol]?.price ?? trade.entryPrice;
  const priceDiffPct =
    trade.direction === 'LONG'
      ? (livePrice - trade.entryPrice) / trade.entryPrice
      : (trade.entryPrice - livePrice) / trade.entryPrice;

  const realizedPnlUsd = Number((trade.positionSizeUsd * priceDiffPct).toFixed(2));
  const returnedCapital = Math.max(0, trade.marginUsd + realizedPnlUsd);

  trade.status = 'CLOSED';
  trade.closedAt = new Date().toISOString();
  trade.closePrice = livePrice;
  trade.realizedPnlUsd = realizedPnlUsd;

  state.balanceUsd = Number((state.balanceUsd + returnedCapital).toFixed(2));
  return { state: saveState(state), trade };
}

export function updateAutoCopyRule(rule: AutoCopyRule): PortfolioState {
  const state = ensureLoaded();
  const idx = state.autoCopyRules.findIndex((r) => r.profileId === rule.profileId);
  if (idx >= 0) {
    state.autoCopyRules[idx] = rule;
  } else {
    state.autoCopyRules.push(rule);
  }
  return saveState(state);
}

export function updateRiskSettings(riskSettings: RiskSettings): PortfolioState {
  const state = ensureLoaded();
  state.riskSettings = {
    ...state.riskSettings,
    ...riskSettings,
    riskPerTradePct: Math.max(0.25, Math.min(10, Number(riskSettings.riskPerTradePct) || 2)),
    defaultCryptoLeverage: Math.max(1, Math.min(25, Number(riskSettings.defaultCryptoLeverage) || 5)),
    defaultForexLeverage: Math.max(1, Math.min(50, Number(riskSettings.defaultForexLeverage) || 15)),
    maxOpenPositions: Math.max(1, Math.min(20, Number(riskSettings.maxOpenPositions) || 8)),
  };
  return saveState(state);
}

export function runAutoCopyBatch(signals: TradeSignal[]): { state: PortfolioState; openedCount: number } {
  const state = ensureLoaded();
  let openedCount = 0;

  for (const rule of state.autoCopyRules) {
    if (!rule.enabled) continue;
    const matchingSignals = signals.filter(
      (s) => s.profileId === rule.profileId && rule.markets.includes(s.category)
    );

    for (const sig of matchingSignals) {
      const alreadyOpen = state.trades.some(
        (t) => t.status === 'OPEN' && t.signalId === sig.id
      );
      if (alreadyOpen) continue;

      const openTotal = state.trades.filter((t) => t.status === 'OPEN').length;
      if (openTotal >= state.riskSettings.maxOpenPositions) break;
      if (state.balanceUsd < rule.maxMarginPerTradeUsd) break;

      const leverage = sig.category === 'crypto' ? rule.leverageCrypto : rule.leverageForex;
      const margin = Math.min(rule.maxMarginPerTradeUsd, state.balanceUsd);
      const positionSizeUsd = Number((margin * leverage).toFixed(2));
      const units = Number((positionSizeUsd / sig.livePrice).toFixed(6));

      state.trades.unshift({
        id: `trd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        signalId: sig.id,
        profileId: sig.profileId,
        profileNameFa: sig.profileNameFa,
        symbol: sig.symbol,
        category: sig.category,
        direction: sig.direction,
        entryPrice: sig.livePrice,
        stopLoss: sig.stopLoss,
        takeProfit1: sig.takeProfit1,
        takeProfit2: sig.takeProfit2,
        marginUsd: Number(margin.toFixed(2)),
        leverage,
        positionSizeUsd,
        units,
        status: 'OPEN',
        openedAt: new Date().toISOString(),
        noteFa: 'اجرای خودکار بر اساس قانون کپی‌ترید',
      });
      state.balanceUsd = Number((state.balanceUsd - margin).toFixed(2));
      openedCount++;
    }
  }

  return { state: saveState(state), openedCount };
}

export function resetPortfolio(initialBalance = 10000): PortfolioState {
  const fresh = createDefaultState();
  const safeInit = Math.max(500, Math.min(1_000_000, initialBalance));
  fresh.balanceUsd = safeInit;
  fresh.initialBalanceUsd = safeInit;
  fresh.riskSettings.accountBalanceUsd = safeInit;
  return saveState(fresh);
}
