import fs from 'node:fs';
import path from 'node:path';
import nodemailer from 'nodemailer';
import type {
  AlertConfig,
  AlertDashboardState,
  AlertDeliveryResult,
  AlertLogItem,
  TradeSignal,
} from '../src/types/trading.ts';
import { getLiveMarketPrices } from './marketService.ts';
import { POLITICAL_PROFILES } from './politicalData.ts';
import { buildLiveSignals } from './signalEngine.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const ALERTS_FILE = path.join(DATA_DIR, 'alerts.json');

interface PersistedAlertsStore {
  config: AlertConfig;
  logs: AlertLogItem[];
  seenSignalIds: string[];
  lastStatusBySignal: Record<string, string>;
  lastCheckAt: string | null;
}

const SERVER_STARTED_AT = new Date().toISOString();
let watcherTimer: NodeJS.Timeout | null = null;
let checkInFlight = false;

function hasTelegramSecret(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_TOKEN.trim().length > 10);
}

function hasSmtpSecret(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

function createDefaultStore(): PersistedAlertsStore {
  return {
    config: {
      monitorEnabled: true,
      pollIntervalSec: 60,
      telegramEnabled: true,
      telegramChatId: process.env.TELEGRAM_CHAT_ID?.trim() ?? '',
      emailEnabled: true,
      recipientEmail: process.env.ALERT_RECIPIENT_EMAIL?.trim() ?? '',
      notifyOnNewBuy: true,
      notifyOnNewSell: true,
      notifyOnTpSl: true,
      watchedProfileIds: POLITICAL_PROFILES.map((p) => p.id),
    },
    logs: [],
    seenSignalIds: [],
    lastStatusBySignal: {},
    lastCheckAt: null,
  };
}

function ensureLoaded(): PersistedAlertsStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(ALERTS_FILE)) {
      const init = createDefaultStore();
      fs.writeFileSync(ALERTS_FILE, JSON.stringify(init, null, 2), 'utf8');
      return init;
    }
    const raw = fs.readFileSync(ALERTS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as PersistedAlertsStore;
    if (!parsed || !parsed.config || !Array.isArray(parsed.logs)) {
      const init = createDefaultStore();
      fs.writeFileSync(ALERTS_FILE, JSON.stringify(init, null, 2), 'utf8');
      return init;
    }
    return parsed;
  } catch {
    return createDefaultStore();
  }
}

function saveStore(store: PersistedAlertsStore): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    store.logs = store.logs.slice(0, 60);
    fs.writeFileSync(ALERTS_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch {
    // Non-fatal in read-only environments
  }
}

export function validateTelegramChatId(chatId: string): string {
  const trimmed = chatId.trim();
  if (!trimmed) return '';
  if (!/^(-?\d{5,20}|@[a-zA-Z0-9_]{5,32})$/.test(trimmed)) {
    throw new Error('شناسه تلگرام باید عدد چت (مثل 123456789 یا -100...) یا نام کاربری کانال (@channel) باشد.');
  }
  return trimmed;
}

export function validateEmailAddress(email: string): string {
  const trimmed = email.trim();
  if (!trimmed) return '';
  if (/[\r\n]/.test(trimmed) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    throw new Error('فرمت آدرس ایمیل معتبر نیست.');
  }
  return trimmed;
}

function formatTehranTimeFa(iso: string): string {
  try {
    const datePart = new Intl.DateTimeFormat('fa-IR', {
      calendar: 'persian',
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(iso));
    const timePart = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(iso));
    return `${datePart} - ${timePart} (تهران)`;
  } catch {
    return iso;
  }
}

function formatSignalAlertBody(sig: TradeSignal, reasonFa: string): { titleFa: string; messageFa: string } {
  const dirFa = sig.direction === 'LONG' ? 'خرید (LONG)' : 'فروش (SHORT)';
  const profitSign = sig.currentProfitPct >= 0 ? '+' : '';
  const titleFa = `${reasonFa}: ${sig.symbol} | ${dirFa} (${sig.profileNameFa})`;
  const messageFa = [
    `🔔 ${reasonFa}`,
    `منبع سیاسی: ${sig.profileNameFa} (${sig.institutionFa})`,
    `نماد و جهت: ${sig.symbol} — ${dirFa}`,
    `نرخ ورود افشا: ${sig.priceAtSignal} | نرخ لحظه‌ای: ${sig.livePrice}`,
    `سود/زیان فعلی: ${profitSign}${sig.currentProfitPct.toFixed(2)}%`,
    `حد ضرر (SL): ${sig.stopLoss} | تارگت ۱ (TP1): ${sig.takeProfit1}`,
    `زمان افشا: ${formatTehranTimeFa(sig.disclosureTimeIso)}`,
    `استناد: ${sig.sourceAttributionFa}`,
  ].join('\n');
  return { titleFa, messageFa };
}

async function sendTelegramMessage(chatId: string, text: string): Promise<AlertDeliveryResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return {
      channel: 'telegram',
      status: 'skipped',
      detail: 'کلید TELEGRAM_BOT_TOKEN در بخش Secrets سرور تنظیم نشده است.',
    };
  }
  if (!chatId) {
    return {
      channel: 'telegram',
      status: 'skipped',
      detail: 'شناسه چت یا کانال تلگرام وارد نشده است.',
    };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(8000),
    });
    const json = (await res.json()) as { ok?: boolean; description?: string };
    if (!res.ok || !json.ok) {
      return {
        channel: 'telegram',
        status: 'failed',
        detail: json.description || `HTTP ${res.status}`,
      };
    }
    return {
      channel: 'telegram',
      status: 'sent',
      detail: `ارسال موفق به ${chatId}`,
    };
  } catch (err) {
    return {
      channel: 'telegram',
      status: 'failed',
      detail: err instanceof Error ? err.message : 'خطا در اتصال به تلگرام',
    };
  }
}

async function sendSmtpEmail(recipientEmail: string, subject: string, textBody: string): Promise<AlertDeliveryResult> {
  if (!hasSmtpSecret()) {
    return {
      channel: 'smtp',
      status: 'skipped',
      detail: 'تنظیمات SMTP در بخش Secrets سرور تنظیم نشده است (برای ارسال از مرورگر می‌توانید از Gmail استفاده کنید).',
    };
  }
  if (!recipientEmail) {
    return {
      channel: 'smtp',
      status: 'skipped',
      detail: 'آدرس ایمیل گیرنده وارد نشده است.',
    };
  }

  try {
    const port = Number(process.env.SMTP_PORT || 465);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });

    await transporter.sendMail({
      from: process.env.SMTP_USER!.trim(),
      to: recipientEmail,
      subject: subject.replace(/[\r\n]+/g, ' '),
      text: textBody,
    });

    return {
      channel: 'smtp',
      status: 'sent',
      detail: `ایمیل ۲۴ ساعته به ${recipientEmail} ارسال شد`,
    };
  } catch (err) {
    return {
      channel: 'smtp',
      status: 'failed',
      detail: err instanceof Error ? err.message : 'خطا در ارسال SMTP',
    };
  }
}

async function tryAutoBindTelegramChatId(store: PersistedAlertsStore): Promise<string> {
  if (store.config.telegramChatId) return store.config.telegramChatId;
  if (!hasTelegramSecret()) return '';
  try {
    const detected = await detectTelegramChatId();
    store.config.telegramChatId = detected.chatId;
    saveStore(store);
    return detected.chatId;
  } catch {
    return '';
  }
}

async function dispatchToServerChannels(
  store: PersistedAlertsStore,
  titleFa: string,
  messageFa: string
): Promise<AlertDeliveryResult[]> {
  const results: AlertDeliveryResult[] = [];
  const config = store.config;

  if (config.telegramEnabled) {
    const chatId = config.telegramChatId || (await tryAutoBindTelegramChatId(store));
    results.push(await sendTelegramMessage(chatId, messageFa));
  }
  if (config.emailEnabled) {
    results.push(await sendSmtpEmail(config.recipientEmail, `سیاست‌ترید | ${titleFa}`, messageFa));
  }
  if (results.length === 0) {
    results.push({
      channel: 'telegram',
      status: 'skipped',
      detail: 'هر دو کانال تلگرام و ایمیل سرور غیرفعال هستند.',
    });
  }
  return results;
}

export function getAlertDashboardState(): AlertDashboardState {
  const store = ensureLoaded();
  return {
    config: store.config,
    logs: store.logs,
    lastCheckAt: store.lastCheckAt,
    watcherRunning: Boolean(watcherTimer) && store.config.monitorEnabled,
    serverStartedAt: SERVER_STARTED_AT,
    channelsConfigured: {
      telegramBot: hasTelegramSecret(),
      smtp: hasSmtpSecret(),
    },
  };
}

export async function detectTelegramChatId(): Promise<{
  chatId: string;
  label: string;
}> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    throw new Error('ابتدا TELEGRAM_BOT_TOKEN را در بخش Secrets تنظیمات برنامه ذخیره کنید.');
  }

  const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/getUpdates?limit=10`, {
    signal: AbortSignal.timeout(8000),
  });
  const json = (await res.json()) as {
    ok?: boolean;
    description?: string;
    result?: Array<{
      message?: { chat?: { id?: number; username?: string; first_name?: string; title?: string } };
      channel_post?: { chat?: { id?: number; username?: string; first_name?: string; title?: string } };
    }>;
  };

  if (!res.ok || !json.ok) {
    throw new Error(json.description || 'خطا در ارتباط با API تلگرام');
  }

  const updates = json.result ?? [];
  for (let i = updates.length - 1; i >= 0; i--) {
    const chat = updates[i].message?.chat ?? updates[i].channel_post?.chat;
    if (chat && typeof chat.id === 'number') {
      const label = chat.username ? `@${chat.username}` : chat.title || chat.first_name || String(chat.id);
      return { chatId: String(chat.id), label };
    }
  }

  throw new Error('پیامی یافت نشد. ابتدا در تلگرام ربات خود را باز کنید و دستور /start را ارسال کنید.');
}

export function updateAlertConfig(partial: Partial<AlertConfig>): AlertDashboardState {
  const store = ensureLoaded();
  const nextChatId =
    typeof partial.telegramChatId === 'string'
      ? validateTelegramChatId(partial.telegramChatId)
      : store.config.telegramChatId;
  const nextEmail =
    typeof partial.recipientEmail === 'string'
      ? validateEmailAddress(partial.recipientEmail)
      : store.config.recipientEmail;

  const validProfileIds = new Set(POLITICAL_PROFILES.map((p) => p.id));
  const nextWatched = Array.isArray(partial.watchedProfileIds)
    ? partial.watchedProfileIds.filter((id) => validProfileIds.has(id))
    : store.config.watchedProfileIds;

  const nextPoll =
    typeof partial.pollIntervalSec === 'number'
      ? Math.max(30, Math.min(300, Math.round(partial.pollIntervalSec)))
      : store.config.pollIntervalSec;

  store.config = {
    monitorEnabled:
      typeof partial.monitorEnabled === 'boolean' ? partial.monitorEnabled : store.config.monitorEnabled,
    pollIntervalSec: nextPoll,
    telegramEnabled:
      typeof partial.telegramEnabled === 'boolean' ? partial.telegramEnabled : store.config.telegramEnabled,
    telegramChatId: nextChatId,
    emailEnabled:
      typeof partial.emailEnabled === 'boolean' ? partial.emailEnabled : store.config.emailEnabled,
    recipientEmail: nextEmail,
    notifyOnNewBuy:
      typeof partial.notifyOnNewBuy === 'boolean' ? partial.notifyOnNewBuy : store.config.notifyOnNewBuy,
    notifyOnNewSell:
      typeof partial.notifyOnNewSell === 'boolean' ? partial.notifyOnNewSell : store.config.notifyOnNewSell,
    notifyOnTpSl:
      typeof partial.notifyOnTpSl === 'boolean' ? partial.notifyOnTpSl : store.config.notifyOnTpSl,
    watchedProfileIds: nextWatched,
  };

  saveStore(store);
  restartWatcherSchedule();
  return getAlertDashboardState();
}

export async function runWatcherScan(forceMarketRefresh = false): Promise<{
  state: AlertDashboardState;
  newAlertsCount: number;
}> {
  if (checkInFlight) {
    return { state: getAlertDashboardState(), newAlertsCount: 0 };
  }
  checkInFlight = true;
  try {
    const store = ensureLoaded();
    const market = await getLiveMarketPrices(forceMarketRefresh);
    const signals = buildLiveSignals(market.prices);
    const isInitialBootstrap = store.seenSignalIds.length === 0;
    const seenSet = new Set(store.seenSignalIds);
    let newAlertsCount = 0;

    for (const sig of signals) {
      const watched = store.config.watchedProfileIds.includes(sig.profileId);
      const isBuySignal = sig.direction === 'LONG';
      const directionAllowed = isBuySignal ? store.config.notifyOnNewBuy : store.config.notifyOnNewSell;

      if (!seenSet.has(sig.id)) {
        seenSet.add(sig.id);
        store.lastStatusBySignal[sig.id] = sig.status;

        if (!isInitialBootstrap && watched && directionAllowed) {
          const reason = isBuySignal ? 'اعلام خرید جدید سیاستمدار' : 'اعلام فروش جدید سیاستمدار';
          const { titleFa, messageFa } = formatSignalAlertBody(sig, reason);
          const deliveries = await dispatchToServerChannels(store, titleFa, messageFa);
          store.logs.unshift({
            id: `alrt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            createdAt: new Date().toISOString(),
            eventType: 'NEW_SIGNAL',
            signalId: sig.id,
            profileNameFa: sig.profileNameFa,
            symbol: sig.symbol,
            direction: sig.direction,
            priceAtEvent: sig.livePrice,
            decimals: sig.decimals,
            returnPct: sig.currentProfitPct,
            titleFa,
            messageFa,
            deliveries,
          });
          newAlertsCount++;
        }
        continue;
      }

      const prevStatus = store.lastStatusBySignal[sig.id];
      if (prevStatus !== sig.status) {
        store.lastStatusBySignal[sig.id] = sig.status;
        if (watched && store.config.notifyOnTpSl && (sig.status === 'CLOSED_TP' || sig.status === 'CLOSED_SL')) {
          const eventType = sig.status === 'CLOSED_TP' ? 'TP_HIT' : 'SL_HIT';
          const reason =
            sig.status === 'CLOSED_TP'
              ? 'رسیدن معامله سیاستمدار به حد سود (TP1)'
              : 'برخورد معامله به حد ضرر (SL)';
          const { titleFa, messageFa } = formatSignalAlertBody(sig, reason);
          const deliveries = await dispatchToServerChannels(store, titleFa, messageFa);
          store.logs.unshift({
            id: `alrt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            createdAt: new Date().toISOString(),
            eventType,
            signalId: sig.id,
            profileNameFa: sig.profileNameFa,
            symbol: sig.symbol,
            direction: sig.direction,
            priceAtEvent: sig.livePrice,
            decimals: sig.decimals,
            returnPct: sig.currentProfitPct,
            titleFa,
            messageFa,
            deliveries,
          });
          newAlertsCount++;
        }
      }
    }

    store.seenSignalIds = Array.from(seenSet);
    store.lastCheckAt = new Date().toISOString();
    saveStore(store);
    return { state: getAlertDashboardState(), newAlertsCount };
  } finally {
    checkInFlight = false;
  }
}

export async function dispatchManualSignalAlert(signalId?: string): Promise<{
  state: AlertDashboardState;
  logItem: AlertLogItem;
}> {
  const store = ensureLoaded();
  const market = await getLiveMarketPrices(false);
  const signals = buildLiveSignals(market.prices);

  let logItem: AlertLogItem;
  if (signalId) {
    const sig = signals.find((s) => s.id === signalId);
    if (!sig) {
      throw new Error('سیگنال مورد نظر یافت نشد.');
    }
    const reason = sig.direction === 'LONG' ? 'هشدار فوری خرید سیاستمدار' : 'هشدار فوری فروش سیاستمدار';
    const { titleFa, messageFa } = formatSignalAlertBody(sig, reason);
    const deliveries = await dispatchToServerChannels(store, titleFa, messageFa);
    logItem = {
      id: `alrt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      eventType: 'NEW_SIGNAL',
      signalId: sig.id,
      profileNameFa: sig.profileNameFa,
      symbol: sig.symbol,
      direction: sig.direction,
      priceAtEvent: sig.livePrice,
      decimals: sig.decimals,
      returnPct: sig.currentProfitPct,
      titleFa,
      messageFa,
      deliveries,
    };
  } else {
    const topSignal = signals[0];
    const nowIso = new Date().toISOString();
    const titleFa = 'پیام تست سیستم هشدار ۲۴ ساعته سیاست‌ترید';
    const messageFa = [
      '✅ اتصال سیستم پایش ۲۴ ساعته سیاست‌ترید برقرار است.',
      `زمان بررسی: ${formatTehranTimeFa(nowIso)}`,
      topSignal
        ? `نمونه سیگنال فعال: ${topSignal.profileNameFa} — ${topSignal.symbol} (${topSignal.direction === 'LONG' ? 'خرید' : 'فروش'}) | سود فعلی: ${topSignal.currentProfitPct >= 0 ? '+' : ''}${topSignal.currentProfitPct.toFixed(2)}%`
        : 'موتور پایش قیمت‌ها و افشاگری‌ها فعال است.',
    ].join('\n');
    const deliveries = await dispatchToServerChannels(store, titleFa, messageFa);
    logItem = {
      id: `alrt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: nowIso,
      eventType: 'TEST',
      profileNameFa: 'سیستم پایش ۲۴ ساعته',
      symbol: topSignal?.symbol ?? 'MARKET',
      titleFa,
      messageFa,
      deliveries,
    };
  }

  store.logs.unshift(logItem);
  store.lastCheckAt = new Date().toISOString();
  saveStore(store);
  return { state: getAlertDashboardState(), logItem };
}

export function recordGmailClientDispatch(payload: {
  signalId?: string;
  recipientEmail: string;
  titleFa: string;
  messageFa: string;
  symbol?: string;
  profileNameFa?: string;
  direction?: 'LONG' | 'SHORT';
  priceAtEvent?: number;
  decimals?: number;
  returnPct?: number;
}): AlertDashboardState {
  const store = ensureLoaded();
  const safeEmail = validateEmailAddress(payload.recipientEmail);
  store.logs.unshift({
    id: `alrt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
    eventType: payload.signalId ? 'NEW_SIGNAL' : 'TEST',
    signalId: payload.signalId,
    profileNameFa: payload.profileNameFa || 'ارسال با Gmail',
    symbol: payload.symbol || 'MARKET',
    direction: payload.direction,
    priceAtEvent: payload.priceAtEvent,
    decimals: payload.decimals,
    returnPct: payload.returnPct,
    titleFa: payload.titleFa,
    messageFa: payload.messageFa,
    deliveries: [
      {
        channel: 'gmail',
        status: 'sent',
        detail: `ارسال مستقیم با حساب Gmail به ${safeEmail}`,
      },
    ],
  });
  saveStore(store);
  return getAlertDashboardState();
}

export function restartWatcherSchedule(): void {
  if (watcherTimer) {
    clearInterval(watcherTimer);
    watcherTimer = null;
  }
  const store = ensureLoaded();
  if (!store.config.monitorEnabled) return;

  const intervalMs = Math.max(30, Math.min(300, store.config.pollIntervalSec)) * 1000;
  watcherTimer = setInterval(() => {
    runWatcherScan(false).catch(() => {
      // Non-fatal background check
    });
  }, intervalMs);
}

export function startAlwaysOnWatcher(): void {
  restartWatcherSchedule();
  runWatcherScan(false).catch(() => {
    // Non-fatal initial scan
  });
}
