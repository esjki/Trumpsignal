export type MarketCategory = 'crypto' | 'forex';
export type SignalDirection = 'LONG' | 'SHORT';
export type SignalStatus = 'ACTIVE' | 'TRIGGERED' | 'CLOSED_TP' | 'CLOSED_SL';

export interface TimedPricePoint {
  t: number;
  p: number;
}

export interface MarketPrice {
  symbol: string;
  nameFa: string;
  category: MarketCategory;
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  decimals: number;
  pipSize: number;
  source: string;
  updatedAt: string;
  sparkline: number[];
  historySeries: number[];
  timedHistory: TimedPricePoint[];
}

export interface PoliticalProfile {
  id: string;
  nameFa: string;
  nameEn: string;
  initials: string;
  institutionFa: string;
  disclosureSourceFa: string;
  jurisdiction: string;
  focusMarkets: MarketCategory[];
  avgFilingLagDays: number;
  recentFilingsCount: number;
  primaryAssets: string[];
  summaryFa: string;
  officialRegistryUrl: string;
}

export interface PoliticalDisclosure {
  id: string;
  profileId: string;
  profileNameFa: string;
  institutionFa: string;
  filingType: string;
  filingCode: string;
  assetReported: string;
  linkedSymbols: string[];
  marketCategory: MarketCategory;
  actionType: 'BUY' | 'SELL' | 'POLICY_SHIFT';
  reportedAmountRange: string;
  transactionDate: string;
  disclosureDate: string;
  transactionTimeIso: string;
  disclosureTimeIso: string;
  lagDays: number;
  summaryFa: string;
  sourceAttributionFa: string;
}

export interface PoliticalHistoricalTrade {
  id: string;
  profileId: string;
  profileNameFa: string;
  symbol: string;
  marketCategory: MarketCategory;
  direction: SignalDirection;
  entryPrice: number;
  exitPrice: number;
  decimals: number;
  returnPct: number;
  entryTimeIso: string;
  exitTimeIso: string;
  filingCode: string;
  sourceAttributionFa: string;
  summaryFa: string;
}

export interface TradeSignal {
  id: string;
  disclosureId: string;
  profileId: string;
  profileNameFa: string;
  institutionFa: string;
  symbol: string;
  nameFa: string;
  category: MarketCategory;
  direction: SignalDirection;
  timeframe: '4H' | '1D' | '1W';
  status: SignalStatus;
  livePrice: number;
  priceAtSignal: number;
  currentProfitPct: number;
  leveragedProfitPct: number;
  profitPer1000Usd: number;
  pipGain: number;
  tradeTimeIso: string;
  disclosureTimeIso: string;
  entryMin: number;
  entryMax: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  riskReward: number;
  stopDistancePct: number;
  tp1DistancePct: number;
  leverageSuggested: number;
  filingLagDays: number;
  sourceAttributionFa: string;
  rationaleFa: string;
  invalidationFa: string;
  createdAt: string;
  decimals: number;
  sparkline: number[];
  chartSeries: TimedPricePoint[];
}

export interface CopiedTrade {
  id: string;
  signalId: string;
  profileId: string;
  profileNameFa: string;
  symbol: string;
  category: MarketCategory;
  direction: SignalDirection;
  entryPrice: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  marginUsd: number;
  leverage: number;
  positionSizeUsd: number;
  units: number;
  status: 'OPEN' | 'CLOSED';
  openedAt: string;
  closedAt?: string;
  closePrice?: number;
  realizedPnlUsd?: number;
  noteFa?: string;
}

export interface AutoCopyRule {
  profileId: string;
  enabled: boolean;
  maxMarginPerTradeUsd: number;
  leverageCrypto: number;
  leverageForex: number;
  markets: MarketCategory[];
}

export interface RiskSettings {
  accountBalanceUsd: number;
  riskPerTradePct: number;
  defaultCryptoLeverage: number;
  defaultForexLeverage: number;
  maxOpenPositions: number;
}

export interface PortfolioState {
  balanceUsd: number;
  initialBalanceUsd: number;
  riskSettings: RiskSettings;
  autoCopyRules: AutoCopyRule[];
  trades: CopiedTrade[];
  updatedAt: string;
}

export interface AlertConfig {
  monitorEnabled: boolean;
  pollIntervalSec: number;
  telegramEnabled: boolean;
  telegramChatId: string;
  emailEnabled: boolean;
  recipientEmail: string;
  notifyOnNewBuy: boolean;
  notifyOnNewSell: boolean;
  notifyOnTpSl: boolean;
  watchedProfileIds: string[];
}

export interface AlertDeliveryResult {
  channel: 'telegram' | 'smtp' | 'gmail';
  status: 'sent' | 'skipped' | 'failed';
  detail: string;
}

export interface AlertLogItem {
  id: string;
  createdAt: string;
  eventType: 'NEW_SIGNAL' | 'TP_HIT' | 'SL_HIT' | 'TEST';
  signalId?: string;
  profileNameFa: string;
  symbol: string;
  direction?: SignalDirection;
  priceAtEvent?: number;
  decimals?: number;
  returnPct?: number;
  titleFa: string;
  messageFa: string;
  deliveries: AlertDeliveryResult[];
}

export interface AlertDashboardState {
  config: AlertConfig;
  logs: AlertLogItem[];
  lastCheckAt: string | null;
  watcherRunning: boolean;
  serverStartedAt: string;
  channelsConfigured: {
    telegramBot: boolean;
    smtp: boolean;
  };
}

