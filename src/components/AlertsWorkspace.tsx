import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Activity,
  Bell,
  CheckCircle2,
  Mail,
  RefreshCw,
  Send,
  Server,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  AlertConfig,
  AlertDashboardState,
  PoliticalProfile,
  TradeSignal,
} from '../types/trading';
import { formatClearDateTimeParts, formatPct, formatPrice } from '../utils/formatters';
import {
  getCachedGmailToken,
  initGmailAuth,
  sendEmailViaGmail,
  signInWithGoogleForGmail,
  signOutGmail,
} from '../lib/gmailClient';

interface AlertsWorkspaceProps {
  alerts: AlertDashboardState;
  profiles: PoliticalProfile[];
  signals: TradeSignal[];
  defaultUserEmail: string;
  busyAction: string | null;
  onSaveConfig: (config: Partial<AlertConfig>) => Promise<void>;
  onRunScan: () => Promise<void>;
  onSendServerAlert: (signalId?: string) => Promise<void>;
  onGmailDispatched: (payload: {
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
  }) => Promise<void>;
  onNotify: (type: 'ok' | 'err', text: string) => void;
}

interface PendingGmailDraft {
  signalId?: string;
  to: string;
  subject: string;
  bodyText: string;
  symbol?: string;
  profileNameFa?: string;
  direction?: 'LONG' | 'SHORT';
  priceAtEvent?: number;
  decimals?: number;
  returnPct?: number;
}

export const AlertsWorkspace: React.FC<AlertsWorkspaceProps> = ({
  alerts,
  profiles,
  signals,
  defaultUserEmail,
  busyAction,
  onSaveConfig,
  onRunScan,
  onSendServerAlert,
  onGmailDispatched,
  onNotify,
}) => {
  const [monitorEnabled, setMonitorEnabled] = useState(alerts.config.monitorEnabled);
  const [pollIntervalSec, setPollIntervalSec] = useState(alerts.config.pollIntervalSec);
  const [telegramEnabled, setTelegramEnabled] = useState(alerts.config.telegramEnabled);
  const [telegramChatId, setTelegramChatId] = useState(alerts.config.telegramChatId);
  const [emailEnabled, setEmailEnabled] = useState(alerts.config.emailEnabled);
  const [recipientEmail, setRecipientEmail] = useState(
    alerts.config.recipientEmail || defaultUserEmail
  );
  const [notifyOnNewBuy, setNotifyOnNewBuy] = useState(alerts.config.notifyOnNewBuy);
  const [notifyOnNewSell, setNotifyOnNewSell] = useState(alerts.config.notifyOnNewSell);
  const [notifyOnTpSl, setNotifyOnTpSl] = useState(alerts.config.notifyOnTpSl);
  const [watchedProfileIds, setWatchedProfileIds] = useState<string[]>(
    alerts.config.watchedProfileIds
  );

  // Gmail Client-Side OAuth State (token kept in memory only via gmailClient.ts)
  const [gmailUser, setGmailUser] = useState<User | null>(null);
  const [gmailConnected, setGmailConnected] = useState<boolean>(() => Boolean(getCachedGmailToken()));
  const [gmailLoggingIn, setGmailLoggingIn] = useState<boolean>(false);
  const [gmailSending, setGmailSending] = useState<boolean>(false);
  const [detectingTg, setDetectingTg] = useState<boolean>(false);
  const [pendingGmailDraft, setPendingGmailDraft] = useState<PendingGmailDraft | null>(null);
  const [selectedSignalId, setSelectedSignalId] = useState<string>(signals[0]?.id ?? '');

  useEffect(() => {
    setMonitorEnabled(alerts.config.monitorEnabled);
    setPollIntervalSec(alerts.config.pollIntervalSec);
    setTelegramEnabled(alerts.config.telegramEnabled);
    setTelegramChatId(alerts.config.telegramChatId);
    setEmailEnabled(alerts.config.emailEnabled);
    setRecipientEmail(alerts.config.recipientEmail || defaultUserEmail);
    setNotifyOnNewBuy(alerts.config.notifyOnNewBuy);
    setNotifyOnNewSell(alerts.config.notifyOnNewSell);
    setNotifyOnTpSl(alerts.config.notifyOnTpSl);
    setWatchedProfileIds(alerts.config.watchedProfileIds);
  }, [alerts.config, defaultUserEmail]);

  useEffect(() => {
    if (!selectedSignalId && signals[0]) {
      setSelectedSignalId(signals[0].id);
    }
  }, [signals, selectedSignalId]);

  useEffect(() => {
    const unsub = initGmailAuth(
      (user) => {
        setGmailUser(user);
        setGmailConnected(true);
      },
      () => {
        setGmailConnected(false);
      }
    );
    return () => unsub();
  }, []);

  const selectedSignal = useMemo(
    () => signals.find((s) => s.id === selectedSignalId) ?? signals[0] ?? null,
    [signals, selectedSignalId]
  );

  const buildPayload = (): Partial<AlertConfig> => ({
    monitorEnabled,
    pollIntervalSec,
    telegramEnabled,
    telegramChatId: telegramChatId.trim(),
    emailEnabled,
    recipientEmail: recipientEmail.trim(),
    notifyOnNewBuy,
    notifyOnNewSell,
    notifyOnTpSl,
    watchedProfileIds,
  });

  const handleSave = async () => {
    await onSaveConfig(buildPayload());
  };

  const handleSaveAndSendTest = async () => {
    await onSaveConfig(buildPayload());
    await onSendServerAlert(undefined);
  };

  const handleSaveAndSendSignal = async () => {
    if (!selectedSignal) return;
    await onSaveConfig(buildPayload());
    await onSendServerAlert(selectedSignal.id);
  };

  const handleToggleProfileWatch = (id: string) => {
    setWatchedProfileIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]
    );
  };

  const handleDetectTelegramChatId = async () => {
    setDetectingTg(true);
    try {
      const res = await fetch('/api/alerts/telegram-detect', { method: 'POST' });
      const json = (await res.json()) as { chatId?: string; label?: string; error?: string };
      if (!res.ok || !json.chatId) {
        throw new Error(json.error || 'شناسایی چت تلگرام ناموفق بود.');
      }
      setTelegramChatId(json.chatId);
      onNotify('ok', `شناسه چت تلگرام (${json.label ?? json.chatId}) با موفقیت شناسایی شد.`);
    } catch (err) {
      onNotify('err', err instanceof Error ? err.message : 'خطا در شناسایی چت تلگرام');
    } finally {
      setDetectingTg(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGmailLoggingIn(true);
    try {
      const { user } = await signInWithGoogleForGmail();
      setGmailUser(user);
      setGmailConnected(true);
      if (user.email && !recipientEmail.trim()) {
        setRecipientEmail(user.email);
      }
      onNotify('ok', `حساب Gmail (${user.email ?? 'گوگل'}) با موفقیت متصل شد.`);
    } catch (err) {
      onNotify(
        'err',
        err instanceof Error ? err.message : 'ورود با حساب گوگل ناموفق بود.'
      );
    } finally {
      setGmailLoggingIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await signOutGmail();
    setGmailUser(null);
    setGmailConnected(false);
    onNotify('ok', 'اتصال حساب Gmail قطع شد.');
  };

  const prepareGmailConfirmation = (sig?: TradeSignal | null) => {
    const targetEmail = (recipientEmail || gmailUser?.email || defaultUserEmail).trim();
    if (!targetEmail) {
      onNotify('err', 'لطفاً آدرس ایمیل گیرنده را وارد کنید.');
      return;
    }

    if (sig) {
      const dt = formatClearDateTimeParts(sig.disclosureTimeIso);
      const dirFa = sig.direction === 'LONG' ? 'خرید (LONG)' : 'فروش (SHORT)';
      const subject = `هشدار سیاست‌ترید | ${dirFa} ${sig.symbol} توسط ${sig.profileNameFa}`;
      const bodyText = [
        `گزارش فوری سیگنال سیاست‌ترید`,
        `─────────────────────────`,
        `منبع سیاسی: ${sig.profileNameFa} (${sig.institutionFa})`,
        `نماد و جهت: ${sig.symbol} — ${dirFa}`,
        `نرخ ورود افشا: ${formatPrice(sig.priceAtSignal, sig.decimals)}`,
        `نرخ لحظه‌ای بازار: ${formatPrice(sig.livePrice, sig.decimals)}`,
        `سود/زیان تا این لحظه: ${formatPct(sig.currentProfitPct)}`,
        `حد ضرر (SL): ${formatPrice(sig.stopLoss, sig.decimals)}`,
        `حد سود ۱ (TP1): ${formatPrice(sig.takeProfit1, sig.decimals)}`,
        `تاریخ و ساعت افشا (تهران): ${dt.shamsiDate} · ${dt.clock}`,
        `استناد رسمی: ${sig.sourceAttributionFa}`,
        ``,
        `تحلیل: ${sig.rationaleFa}`,
      ].join('\n');

      setPendingGmailDraft({
        signalId: sig.id,
        to: targetEmail,
        subject,
        bodyText,
        symbol: sig.symbol,
        profileNameFa: sig.profileNameFa,
        direction: sig.direction,
        priceAtEvent: sig.livePrice,
        decimals: sig.decimals,
        returnPct: sig.currentProfitPct,
      });
      return;
    }

    const nowDt = formatClearDateTimeParts(new Date().toISOString());
    setPendingGmailDraft({
      to: targetEmail,
      subject: 'تست اتصال هشدار ایمیل سیاست‌ترید',
      bodyText: [
        'اتصال مستقیم ایمیل Gmail در پایانه کپی‌ترید سیاست‌ترید با موفقیت برقرار است.',
        `زمان تست (تهران): ${nowDt.shamsiDate} · ${nowDt.clock}`,
        'از این پس هنگام ثبت یا ارسال هشدار خرید سیاستمداران، جزئیات کامل نرخ ورود و درصد سود به این ایمیل ارسال می‌شود.',
      ].join('\n'),
    });
  };

  const confirmAndSendGmail = async () => {
    if (!pendingGmailDraft) return;
    setGmailSending(true);
    try {
      await sendEmailViaGmail({
        to: pendingGmailDraft.to,
        subject: pendingGmailDraft.subject,
        bodyText: pendingGmailDraft.bodyText,
      });
      await onGmailDispatched({
        signalId: pendingGmailDraft.signalId,
        recipientEmail: pendingGmailDraft.to,
        titleFa: pendingGmailDraft.subject,
        messageFa: pendingGmailDraft.bodyText,
        symbol: pendingGmailDraft.symbol,
        profileNameFa: pendingGmailDraft.profileNameFa,
        direction: pendingGmailDraft.direction,
        priceAtEvent: pendingGmailDraft.priceAtEvent,
        decimals: pendingGmailDraft.decimals,
        returnPct: pendingGmailDraft.returnPct,
      });
      onNotify('ok', `ایمیل هشدار با موفقیت به ${pendingGmailDraft.to} ارسال شد.`);
      setPendingGmailDraft(null);
    } catch (err) {
      onNotify(
        'err',
        err instanceof Error ? err.message : 'ارسال ایمیل با Gmail ناموفق بود.'
      );
    } finally {
      setGmailSending(false);
    }
  };

  const lastCheckParts = alerts.lastCheckAt
    ? formatClearDateTimeParts(alerts.lastCheckAt)
    : null;
  const startedParts = formatClearDateTimeParts(alerts.serverStartedAt);

  return (
    <div className="space-y-6">
      {/* Always-On 24/7 Server Watcher Status & Controls */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-emerald-400" />
              <h2 className="text-base font-semibold text-slate-100">
                پایش دائمی ۲۴ ساعته سرور و ارسال هشدار خرید
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              سرور برنامه حتی پس از بستن مرورگر به صورت پیوسته نرخ‌های زنده و افشاگری‌های جدید را بررسی می‌کند و در صورت ثبت خرید یا تغییر وضعیت، هشدار ارسال می‌کند.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busyAction === 'alerts-scan'}
              onClick={onRunScan}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md transition-colors whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${busyAction === 'alerts-scan' ? 'animate-spin' : ''}`}
              />
              <span>{busyAction === 'alerts-scan' ? 'در حال بررسی...' : 'بررسی زنده همین الان'}</span>
            </button>
            <button
              type="button"
              disabled={busyAction === 'alerts-config'}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-md transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>{busyAction === 'alerts-config' ? 'در حال ذخیره...' : 'ذخیره تنظیمات پایش'}</span>
            </button>
          </div>
        </div>

        {/* Status Bar */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="bg-[#0B0F17] border border-slate-800 rounded-md p-3.5 flex items-center justify-between">
            <span className="text-slate-400">وضعیت موتور ۲۴ ساعته:</span>
            <span
              className={`font-semibold ${
                alerts.watcherRunning ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {alerts.watcherRunning ? 'فعال و آنلاین روی سرور' : 'متوقف'}
            </span>
          </div>
          <div className="bg-[#0B0F17] border border-slate-800 rounded-md p-3.5 flex items-center justify-between">
            <span className="text-slate-400">آخرین اسکن بازار (تهران):</span>
            <span dir="ltr" className="tabular-nums text-slate-100 font-semibold">
              {lastCheckParts ? `${lastCheckParts.shamsiDate} · ${lastCheckParts.clock}` : 'در انتظار'}
            </span>
          </div>
          <div className="bg-[#0B0F17] border border-slate-800 rounded-md p-3.5 flex items-center justify-between">
            <span className="text-slate-400">شروع سرویس فعلی:</span>
            <span dir="ltr" className="tabular-nums text-slate-200">
              {startedParts.shamsiDate} · {startedParts.clock}
            </span>
          </div>
        </div>

        {/* Watcher Rules & Watched Politicians */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-1 text-xs">
          <div className="space-y-3">
            <div className="font-semibold text-slate-200">قوانین ماشه هشدار</div>
            <label className="flex items-center justify-between p-3 bg-[#0B0F17] border border-slate-800 rounded-md cursor-pointer">
              <span className="text-slate-200">فعال بودن پایش ۲۴ ساعته در پس‌زمینه سرور</span>
              <input
                type="checkbox"
                checked={monitorEnabled}
                onChange={(e) => setMonitorEnabled(e.target.checked)}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>
            <label className="flex items-center justify-between p-3 bg-[#0B0F17] border border-slate-800 rounded-md cursor-pointer">
              <span className="text-slate-200">اعلام فوری هنگام ثبت خرید جدید سیاستمداران (LONG)</span>
              <input
                type="checkbox"
                checked={notifyOnNewBuy}
                onChange={(e) => setNotifyOnNewBuy(e.target.checked)}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>
            <label className="flex items-center justify-between p-3 bg-[#0B0F17] border border-slate-800 rounded-md cursor-pointer">
              <span className="text-slate-200">اعلام هنگام ثبت فروش / پوزیشن نزولی (SHORT)</span>
              <input
                type="checkbox"
                checked={notifyOnNewSell}
                onChange={(e) => setNotifyOnNewSell(e.target.checked)}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>
            <label className="flex items-center justify-between p-3 bg-[#0B0F17] border border-slate-800 rounded-md cursor-pointer">
              <span className="text-slate-200">اعلام رسیدن معامله به حد سود (TP1) یا حد ضرر (SL)</span>
              <input
                type="checkbox"
                checked={notifyOnTpSl}
                onChange={(e) => setNotifyOnTpSl(e.target.checked)}
                className="w-4 h-4 accent-emerald-500"
              />
            </label>

            <div className="flex items-center justify-between p-3 bg-[#0B0F17] border border-slate-800 rounded-md">
              <span className="text-slate-300">بازه بررسی خودکار بازار</span>
              <select
                value={pollIntervalSec}
                onChange={(e) => setPollIntervalSec(Number(e.target.value))}
                className="px-3 py-1.5 bg-[#111827] border border-slate-700 rounded text-slate-100"
              >
                <option value={30}>هر ۳۰ ثانیه</option>
                <option value={60}>هر ۶۰ ثانیه</option>
                <option value={180}>هر ۳ دقیقه</option>
              </select>
            </div>
          </div>

          <div className="space-y-3">
            <div className="font-semibold text-slate-200">سیاستمداران و نهادهای تحت پایش</div>
            <div className="space-y-2">
              {profiles.map((p) => {
                const checked = watchedProfileIds.includes(p.id);
                return (
                  <label
                    key={p.id}
                    className="flex items-center justify-between gap-3 p-3 bg-[#0B0F17] border border-slate-800 rounded-md cursor-pointer hover:border-slate-700"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-slate-100 truncate">{p.nameFa}</div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {p.institutionFa} · {p.primaryAssets.slice(0, 3).join('، ')}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleProfileWatch(p.id)}
                      className="w-4 h-4 accent-emerald-500 shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Channel Connections: Telegram & Email/Gmail */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Telegram Channel Card */}
        <section className="bg-[#111827] border border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm font-semibold text-slate-100">اتصال ربات تلگرام (۲۴ ساعته)</h3>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={telegramEnabled}
                  onChange={(e) => setTelegramEnabled(e.target.checked)}
                  className="w-4 h-4 accent-sky-500"
                />
                <span>{telegramEnabled ? 'فعال' : 'غیرفعال'}</span>
              </label>
            </div>

            <div className="space-y-2 text-xs">
              <label className="block text-slate-300 font-medium" htmlFor="tg-chat-id">
                شناسه چت یا نام کاربری کانال تلگرام (Chat ID / @Channel)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="tg-chat-id"
                  type="text"
                  dir="ltr"
                  value={telegramChatId}
                  onChange={(e) => setTelegramChatId(e.target.value)}
                  placeholder="مثال: 123456789 یا @siasattrade_alerts"
                  className="flex-1 px-3 py-2.5 bg-[#0B0F17] border border-slate-800 rounded-md text-xs text-slate-100 font-mono-num placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                />
                <button
                  type="button"
                  disabled={detectingTg || !alerts.channelsConfigured.telegramBot}
                  onClick={handleDetectTelegramChatId}
                  className="px-3 py-2.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  {detectingTg ? 'در حال بررسی...' : 'تشخیص خودکار پس از /start'}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 leading-5">
                ابتدا در تلگرام به ربات خود پیام <span dir="ltr" className="text-slate-200">/start</span> بدهید و سپس روی «تشخیص خودکار» بزنید، یا شناسه عددی را از <span dir="ltr" className="text-slate-200">@userinfobot</span> بگیرید.
              </p>
            </div>

            <div
              className={`p-3.5 rounded-md border text-xs leading-6 ${
                alerts.channelsConfigured.telegramBot
                  ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-200'
                  : 'bg-[#0B0F17] border-slate-800 text-slate-300'
              }`}
            >
              {alerts.channelsConfigured.telegramBot ? (
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>توکن ربات تلگرام روی سرور تنظیم شده و ارسال خودکار ۲۴ ساعته آماده است.</span>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="font-semibold text-amber-300">
                    نیاز به تنظیم توکن ربات در Secrets سرور
                  </div>
                  <p className="text-[11px] text-slate-400">
                    برای حفظ امنیت، توکن ربات در مرورگر ذخیره نمی‌شود. در تلگرام به <span dir="ltr" className="text-slate-200">@BotFather</span> پیام دهید، ربات بسازید و مقدار <span dir="ltr" className="font-mono-num text-slate-200">TELEGRAM_BOT_TOKEN</span> را در بخش Secrets تنظیمات برنامه وارد کنید.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              disabled={busyAction === 'alerts-send'}
              onClick={handleSaveAndSendTest}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{busyAction === 'alerts-send' ? 'در حال ارسال...' : 'ذخیره و ارسال تست به تلگرام / سرور'}</span>
            </button>
          </div>
        </section>

        {/* Gmail + 24/7 Email Channel Card */}
        <section className="bg-[#111827] border border-slate-800 rounded-lg p-5 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-slate-100">اتصال ایمیل و Gmail</h3>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={emailEnabled}
                  onChange={(e) => setEmailEnabled(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500"
                />
                <span>{emailEnabled ? 'فعال' : 'غیرفعال'}</span>
              </label>
            </div>

            {/* Google Sign-In for Gmail API */}
            <div className="p-3.5 bg-[#0B0F17] border border-slate-800 rounded-md space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <div className="font-semibold text-slate-100">ارسال مستقیم با حساب Gmail</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {gmailConnected
                      ? `متصل با حساب: ${gmailUser?.email ?? 'Google Account'}`
                      : 'برای ارسال فوری ایمیل‌های هشدار، حساب گوگل خود را متصل کنید.'}
                  </div>
                </div>

                {gmailConnected ? (
                  <button
                    type="button"
                    onClick={handleGoogleLogout}
                    className="px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors whitespace-nowrap"
                  >
                    قطع اتصال Gmail
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={gmailLoggingIn}
                    onClick={handleGoogleLogin}
                    className="inline-flex items-center gap-2.5 px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-900 rounded-md text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
                      <path
                        fill="#EA4335"
                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                      />
                      <path
                        fill="#4285F4"
                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                      />
                      <path
                        fill="#34A853"
                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                      />
                    </svg>
                    <span>{gmailLoggingIn ? 'در حال اتصال...' : 'Sign in with Google'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Recipient Email */}
            <div className="space-y-2 text-xs">
              <label className="block text-slate-300 font-medium" htmlFor="alert-email-to">
                آدرس ایمیل دریافت هشدارها
              </label>
              <input
                id="alert-email-to"
                type="email"
                dir="ltr"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="w-full px-3 py-2.5 bg-[#0B0F17] border border-slate-800 rounded-md text-xs text-slate-100 font-mono-num placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
              <p className="text-[11px] text-slate-400">
                {alerts.channelsConfigured.smtp
                  ? 'ارسال ایمیل خودکار ۲۴ ساعته سرور (SMTP) فعال است.'
                  : 'برای ارسال خودکار ۲۴ ساعته ایمیل حتی هنگام بسته بودن مرورگر، مقادیر SMTP_HOST، SMTP_USER و SMTP_PASS را در Secrets سرور تنظیم کنید.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              disabled={!gmailConnected || gmailSending}
              onClick={() => prepareGmailConfirmation(null)}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-md transition-colors whitespace-nowrap"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>ارسال ایمیل تست با Gmail</span>
            </button>
          </div>
        </section>
      </div>

      {/* Quick Manual Signal Alert Dispatcher */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              ارسال فوری هشدار یک سیگنال به تلگرام یا ایمیل
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              هر کدام از خریدها یا سیگنال‌های فعال را انتخاب کنید تا گزارش کامل آن با نرخ ورود و ساعت تهران فوراً ارسال شود.
            </p>
          </div>
        </div>

        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <select
            value={selectedSignal?.id ?? ''}
            onChange={(e) => setSelectedSignalId(e.target.value)}
            className="flex-1 px-3 py-2.5 bg-[#0B0F17] border border-slate-800 rounded-md text-xs text-slate-100 focus:outline-none focus:border-emerald-500"
          >
            {signals.map((sig) => (
              <option key={sig.id} value={sig.id}>
                {sig.symbol} · {sig.direction === 'LONG' ? 'خرید' : 'فروش'} · {sig.profileNameFa} (
                {formatPct(sig.currentProfitPct)})
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={!selectedSignal || busyAction === 'alerts-send'}
            onClick={handleSaveAndSendSignal}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white rounded-md transition-colors whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>ارسال به تلگرام / سرور</span>
          </button>

          <button
            type="button"
            disabled={!selectedSignal || !gmailConnected}
            onClick={() => prepareGmailConfirmation(selectedSignal)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white rounded-md transition-colors whitespace-nowrap"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>ارسال با Gmail</span>
          </button>
        </div>
      </section>

      {/* Alert Delivery History Log */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-slate-400" />
            <h3 className="text-sm font-semibold text-slate-100">تاریخچه هشدارهای ثبت‌شده و ارسال‌شده</h3>
          </div>
          <span className="text-xs text-slate-400">{alerts.logs.length} رویداد</span>
        </div>

        {alerts.logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400 space-y-1">
            <div>هنوز هشداری ارسال نشده است.</div>
            <div>
              موتور پایش ۲۴ ساعته به‌صورت خودکار خریدهای جدید سیاستمداران را رصد می‌کند؛ همچنین می‌توانید از دکمه‌های بالا یک هشدار تست ارسال کنید.
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-800">
            {alerts.logs.map((item) => {
              const dt = formatClearDateTimeParts(item.createdAt);
              return (
                <div key={item.id} className="p-4 space-y-2 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-slate-100">
                      <Activity className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      <span>{item.titleFa}</span>
                    </div>
                    <div dir="ltr" className="tabular-nums text-[11px] text-slate-400">
                      {dt.shamsiDate} · {dt.clock} (تهران)
                    </div>
                  </div>

                  <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-300 bg-[#0B0F17] border border-slate-800 rounded p-3 leading-6">
                    {item.messageFa}
                  </pre>

                  <div className="flex flex-wrap items-center gap-3 text-[11px]">
                    {item.deliveries.map((del, idx) => (
                      <span
                        key={idx}
                        className={
                          del.status === 'sent'
                            ? 'text-emerald-400'
                            : del.status === 'failed'
                              ? 'text-red-400'
                              : 'text-amber-300'
                        }
                      >
                        [{del.channel === 'telegram' ? 'تلگرام' : del.channel === 'gmail' ? 'Gmail' : 'SMTP'}]:{' '}
                        {del.detail}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Mandatory User Confirmation Dialog Before Sending Gmail */}
      {pendingGmailDraft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg bg-[#111827] border border-slate-700 rounded-lg overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">
                تأیید ارسال ایمیل از طریق Gmail
              </h3>
              <button
                type="button"
                onClick={() => setPendingGmailDraft(null)}
                className="text-slate-400 hover:text-white"
                aria-label="بستن"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="text-slate-300">
                آیا تأیید می‌کنید که این ایمیل از حساب گوگل شما ارسال شود؟
              </div>
              <div className="bg-[#0B0F17] border border-slate-800 rounded p-3 space-y-2">
                <div>
                  <span className="text-slate-400">گیرنده: </span>
                  <span dir="ltr" className="text-slate-100 font-mono-num">
                    {pendingGmailDraft.to}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400">موضوع: </span>
                  <span className="text-slate-100 font-medium">{pendingGmailDraft.subject}</span>
                </div>
                <pre className="whitespace-pre-wrap font-sans text-[11px] text-slate-300 border-t border-slate-800 pt-2 leading-6">
                  {pendingGmailDraft.bodyText}
                </pre>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-800 flex items-center justify-end gap-3 bg-[#0E1420]">
              <button
                type="button"
                onClick={() => setPendingGmailDraft(null)}
                className="px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors"
              >
                انصراف
              </button>
              <button
                type="button"
                disabled={gmailSending}
                onClick={confirmAndSendGmail}
                className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors"
              >
                {gmailSending ? 'در حال ارسال...' : 'تأیید و ارسال ایمیل'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
