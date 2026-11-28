import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bell,
  Briefcase,
  Calculator,
  FileSearch,
  Menu,
  Play,
  RefreshCw,
  X,
} from 'lucide-react';
import { AlertsWorkspace } from './components/AlertsWorkspace';
import { CalculatorWorkspace } from './components/CalculatorWorkspace';
import { CopyTradeModal } from './components/CopyTradeModal';
import { DisclosuresWorkspace } from './components/DisclosuresWorkspace';
import { PortfolioWorkspace } from './components/PortfolioWorkspace';
import { SignalsWorkspace } from './components/SignalsWorkspace';
import type {
  AlertConfig,
  AlertDashboardState,
  AutoCopyRule,
  MarketPrice,
  PoliticalDisclosure,
  PoliticalHistoricalTrade,
  PoliticalProfile,
  PortfolioState,
  RiskSettings,
  TradeSignal,
} from './types/trading';
import {
  computeUnrealizedPnl,
  formatClearDateTimeParts,
  formatFaTime,
  formatUsd,
} from './utils/formatters';

type ActiveTab = 'signals' | 'disclosures' | 'portfolio' | 'alerts' | 'calculator';

interface DashboardPayload {
  prices: Record<string, MarketPrice>;
  updatedAt: string;
  liveSourcesOk: {
    crypto: boolean;
    forex: boolean;
  };
  profiles: PoliticalProfile[];
  disclosures: PoliticalDisclosure[];
  historicalTrades: PoliticalHistoricalTrade[];
  signals: TradeSignal[];
  portfolio: PortfolioState;
  alerts: AlertDashboardState;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('signals');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [copyModalSignal, setCopyModalSignal] = useState<TradeSignal | null>(null);
  const [copySubmitting, setCopySubmitting] = useState<boolean>(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  const [calcSignal, setCalcSignal] = useState<TradeSignal | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [nowIso, setNowIso] = useState<string>(() => new Date().toISOString());

  useEffect(() => {
    const t = window.setInterval(() => {
      setNowIso(new Date().toISOString());
    }, 1000);
    return () => window.clearInterval(t);
  }, []);

  const showNotice = useCallback((type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const loadDashboard = useCallback(async (forceRefresh = false) => {
    try {
      if (forceRefresh) setRefreshing(true);
      const res = await fetch(`/api/dashboard${forceRefresh ? '?refresh=1' : ''}`);
      const json = (await res.json()) as DashboardPayload & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'خطا در دریافت اطلاعات');
      }
      setData(json);
      setFetchError(null);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : 'خطای ارتباط با سرور');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(false);
    const id = window.setInterval(() => {
      loadDashboard(false);
    }, 30000);
    return () => window.clearInterval(id);
  }, [loadDashboard]);

  const handleConfirmCopy = async (
    signalId: string,
    marginUsd: number,
    leverage: number,
    noteFa?: string
  ) => {
    setCopySubmitting(true);
    setCopyError(null);
    try {
      const res = await fetch('/api/portfolio/copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signalId, marginUsd, leverage, noteFa }),
      });
      const json = (await res.json()) as { portfolio?: PortfolioState; error?: string };
      if (!res.ok || !json.portfolio) {
        throw new Error(json.error || 'ثبت معامله ناموفق بود');
      }
      setData((prev) => (prev ? { ...prev, portfolio: json.portfolio! } : prev));
      setCopyModalSignal(null);
      showNotice('ok', 'پوزیشن کپی‌ترید با موفقیت در پورتفوی ثبت شد.');
    } catch (err) {
      setCopyError(err instanceof Error ? err.message : 'خطا در ثبت معامله');
    } finally {
      setCopySubmitting(false);
    }
  };

  const handleCloseTrade = async (tradeId: string) => {
    setBusyAction(tradeId);
    try {
      const res = await fetch('/api/portfolio/close', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tradeId }),
      });
      const json = (await res.json()) as { portfolio?: PortfolioState; error?: string };
      if (!res.ok || !json.portfolio) {
        throw new Error(json.error || 'بستن معامله ناموفق بود');
      }
      setData((prev) => (prev ? { ...prev, portfolio: json.portfolio! } : prev));
      showNotice('ok', 'معامله در نرخ لحظه‌ای بازار بسته شد.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'خطا در بستن معامله');
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateAutoCopyRule = async (rule: AutoCopyRule) => {
    try {
      const res = await fetch('/api/portfolio/auto-copy-rule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rule),
      });
      const json = (await res.json()) as { portfolio?: PortfolioState; error?: string };
      if (!res.ok || !json.portfolio) {
        throw new Error(json.error || 'خطا در ذخیره قانون');
      }
      setData((prev) => (prev ? { ...prev, portfolio: json.portfolio! } : prev));
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'خطا در بروزرسانی قانون');
    }
  };

  const handleRunAutoCopy = async () => {
    setBusyAction('auto-copy');
    try {
      const res = await fetch('/api/portfolio/run-auto-copy', { method: 'POST' });
      const json = (await res.json()) as {
        state?: PortfolioState;
        openedCount?: number;
        error?: string;
      };
      if (!res.ok || !json.state) {
        throw new Error(json.error || 'اجرای کپی خودکار ناموفق بود');
      }
      setData((prev) => (prev ? { ...prev, portfolio: json.state! } : prev));
      if ((json.openedCount ?? 0) > 0) {
        showNotice('ok', `${json.openedCount} پوزیشن جدید بر اساس قوانین کپی خودکار باز شد.`);
      } else {
        showNotice('ok', 'تمام سیگنال‌های منطبق با قوانین فعال، هم‌اکنون در پورتفوی باز هستند.');
      }
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'خطا در کپی خودکار');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveRiskSettings = async (settings: RiskSettings) => {
    setBusyAction('risk');
    try {
      const res = await fetch('/api/portfolio/risk-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const json = (await res.json()) as { portfolio?: PortfolioState; error?: string };
      if (!res.ok || !json.portfolio) {
        throw new Error(json.error || 'خطا در ذخیره تنظیمات');
      }
      setData((prev) => (prev ? { ...prev, portfolio: json.portfolio! } : prev));
      showNotice('ok', 'تنظیمات مدیریت ریسک ذخیره شد.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات ریسک');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetPortfolio = async (initialBalance: number) => {
    setBusyAction('reset');
    try {
      const res = await fetch('/api/portfolio/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ initialBalance }),
      });
      const json = (await res.json()) as { portfolio?: PortfolioState; error?: string };
      if (!res.ok || !json.portfolio) {
        throw new Error(json.error || 'بازنشانی حساب ناموفق بود');
      }
      setData((prev) => (prev ? { ...prev, portfolio: json.portfolio! } : prev));
      showNotice('ok', 'حساب آزمایشی کپی‌ترید با موفقیت بازنشانی شد.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'خطا در بازنشانی حساب');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveAlertConfig = async (config: Partial<AlertConfig>) => {
    setBusyAction('alerts-config');
    try {
      const res = await fetch('/api/alerts/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      const json = (await res.json()) as { alerts?: AlertDashboardState; error?: string };
      if (!res.ok || !json.alerts) {
        throw new Error(json.error || 'خطا در ذخیره تنظیمات هشدار');
      }
      setData((prev) => (prev ? { ...prev, alerts: json.alerts! } : prev));
      showNotice('ok', 'تنظیمات پایش ۲۴ ساعته و کانال‌های هشدار ذخیره شد.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات هشدار');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRunAlertScan = async () => {
    setBusyAction('alerts-scan');
    try {
      const res = await fetch('/api/alerts/scan', { method: 'POST' });
      const json = (await res.json()) as {
        alerts?: AlertDashboardState;
        newAlertsCount?: number;
        error?: string;
      };
      if (!res.ok || !json.alerts) {
        throw new Error(json.error || 'خطا در بررسی زنده بازار');
      }
      setData((prev) => (prev ? { ...prev, alerts: json.alerts! } : prev));
      if ((json.newAlertsCount ?? 0) > 0) {
        showNotice('ok', `${json.newAlertsCount} هشدار جدید ثبت و ارسال شد.`);
      } else {
        showNotice('ok', 'بررسی زنده انجام شد؛ تمام سیگنال‌ها تحت پایش ۲۴ ساعته هستند.');
      }
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'خطا در اسکن لحظه‌ای');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendServerAlert = async (signalId?: string) => {
    setBusyAction('alerts-send');
    try {
      const res = await fetch('/api/alerts/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ signalId }),
      });
      const json = (await res.json()) as { alerts?: AlertDashboardState; error?: string };
      if (!res.ok || !json.alerts) {
        throw new Error(json.error || 'خطا در ارسال هشدار');
      }
      setData((prev) => (prev ? { ...prev, alerts: json.alerts! } : prev));
      showNotice('ok', 'درخواست ارسال هشدار ثبت و وضعیت تحویل در تاریخچه درج شد.');
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'خطا در ارسال هشدار');
    } finally {
      setBusyAction(null);
    }
  };

  const handleGmailDispatched = async (payload: {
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
  }) => {
    try {
      const res = await fetch('/api/alerts/gmail-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { alerts?: AlertDashboardState };
      if (res.ok && json.alerts) {
        setData((prev) => (prev ? { ...prev, alerts: json.alerts! } : prev));
      }
    } catch {
      // Non-fatal log sync
    }
  };

  const openTrades = useMemo(
    () => (data?.portfolio.trades ?? []).filter((t) => t.status === 'OPEN'),
    [data]
  );

  const liveEquity = useMemo(() => {
    if (!data) return 10000;
    let locked = 0;
    let unrealized = 0;
    for (const tr of openTrades) {
      locked += tr.marginUsd;
      unrealized += computeUnrealizedPnl(tr, data.prices).pnlUsd;
    }
    return data.portfolio.balanceUsd + locked + unrealized;
  }, [data, openTrades]);

  const navItems: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
    { id: 'signals', label: 'سیگنال‌های کپی‌ترید', icon: <Activity className="w-4 h-4" /> },
    { id: 'disclosures', label: 'افشاگری سیاستمداران', icon: <FileSearch className="w-4 h-4" /> },
    { id: 'portfolio', label: 'پورتفوی و کپی خودکار', icon: <Briefcase className="w-4 h-4" /> },
    { id: 'alerts', label: 'هشدار تلگرام و ایمیل', icon: <Bell className="w-4 h-4" /> },
    { id: 'calculator', label: 'ماشین‌حساب پوزیشن', icon: <Calculator className="w-4 h-4" /> },
  ];

  const activeSectionTitle = navItems.find((n) => n.id === activeTab)?.label ?? '';

  return (
    <div className="min-h-screen bg-[#0B0F17] text-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:shrink-0 border-l border-slate-800 bg-[#0E1420] p-5 justify-between">
        <div className="space-y-8">
          <div className="px-2">
            <div className="text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap">
              سیاست‌ترید
            </div>
            <div className="text-xs text-slate-400 mt-1">
              کپی‌ترید افشاگری‌های سیاسی · فارکس و کریپتو
            </div>
          </div>

          <nav className="space-y-1.5" aria-label="منوی اصلی">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-slate-800 text-slate-50'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-4 border-t border-slate-800 pt-4 text-xs">
          <div className="bg-[#111827] border border-slate-800 rounded-md p-3.5 space-y-2">
            <div className="text-slate-400">ارزش پورتفوی کپی‌ترید</div>
            <div className="font-mono-num text-base font-bold text-slate-50">
              {formatUsd(liveEquity)}
            </div>
            <div className="text-xs text-slate-300">
              {openTrades.length} پوزیشن باز · بروزرسانی:{' '}
              <span dir="ltr" className="tabular-nums text-slate-100">
                {data ? formatFaTime(data.updatedAt) : '—'}
              </span>
            </div>
            {(() => {
              const tehran = formatClearDateTimeParts(nowIso);
              return (
                <div className="pt-2 border-t border-slate-800 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">ساعت تهران:</span>
                    <span dir="ltr" className="tabular-nums font-semibold text-slate-100">
                      {tehran.shamsiDate} · {tehran.clock}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">پایش ۲۴ ساعته سرور:</span>
                    <span
                      className={`font-medium ${
                        data?.alerts?.watcherRunning ? 'text-emerald-400' : 'text-slate-400'
                      }`}
                    >
                      {data?.alerts?.watcherRunning ? 'فعال' : 'متوقف'}
                    </span>
                  </div>
                </div>
              );
            })()}
          </div>

          <p className="text-[11px] text-slate-500 leading-5">
            تمامی سیگنال‌ها بر پایه گزارش‌های عمومی STOCK Act، فرم‌های OGE و داده‌های آن‌چین تولید می‌شوند و اجرای سفارش‌ها در محیط شبیه‌ساز انجام می‌شود.
          </p>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-[#0E1420] border-l border-slate-800 p-5 flex flex-col justify-between z-10">
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <span className="text-base font-bold text-slate-50">سیاست‌ترید</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-2 text-slate-400 hover:text-slate-100"
                  aria-label="بستن منو"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="space-y-1.5">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      activeTab === item.id
                        ? 'bg-slate-800 text-slate-50'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </nav>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Top Bar */}
        <header className="h-16 border-b border-slate-800 bg-[#0E1420]/90 px-4 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-slate-300 hover:text-white rounded-md hover:bg-slate-800"
              aria-label="باز کردن منو"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-semibold text-slate-100 truncate">
              پایانه کپی‌ترید / {activeSectionTitle}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => loadDashboard(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-300 hover:text-slate-100 bg-slate-800/80 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">بروزرسانی نرخ‌ها</span>
            </button>

            <button
              type="button"
              disabled={busyAction === 'auto-copy' || !data}
              onClick={handleRunAutoCopy}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{busyAction === 'auto-copy' ? 'در حال اجرا...' : 'کپی خودکار'}</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto space-y-6">
          {notice && (
            <div
              role="status"
              className={`px-4 py-3 rounded-md border text-xs flex items-center justify-between gap-4 ${
                notice.type === 'ok'
                  ? 'bg-emerald-950/60 border-emerald-800 text-emerald-200'
                  : 'bg-red-950/60 border-red-800 text-red-200'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-slate-300 hover:text-white"
                aria-label="بستن پیام"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {fetchError && (
            <div className="p-4 bg-red-950/50 border border-red-900 rounded-md flex items-center justify-between gap-4 text-xs text-red-200">
              <span>{fetchError}</span>
              <button
                type="button"
                onClick={() => loadDashboard(true)}
                className="px-3 py-1.5 bg-red-900/70 hover:bg-red-900 rounded text-white whitespace-nowrap shrink-0"
              >
                تلاش مجدد
              </button>
            </div>
          )}

          {activeTab === 'signals' && (
            <SignalsWorkspace
              prices={data?.prices ?? {}}
              signals={data?.signals ?? []}
              profiles={data?.profiles ?? []}
              historicalTrades={data?.historicalTrades ?? []}
              openTrades={openTrades}
              loading={loading}
              onSelectCopy={(sig) => {
                setCopyError(null);
                setCopyModalSignal(sig);
              }}
              onOpenCalculator={(sig) => {
                setCalcSignal(sig);
                setActiveTab('calculator');
              }}
            />
          )}

          {activeTab === 'disclosures' && data && (
            <DisclosuresWorkspace
              profiles={data.profiles}
              disclosures={data.disclosures}
              historicalTrades={data.historicalTrades ?? []}
              signals={data.signals}
              autoCopyRules={data.portfolio.autoCopyRules}
              onToggleAutoCopy={handleUpdateAutoCopyRule}
              onJumpToSignal={(sig) => {
                setCopyError(null);
                setCopyModalSignal(sig);
              }}
            />
          )}

          {activeTab === 'portfolio' && data && (
            <PortfolioWorkspace
              portfolio={data.portfolio}
              prices={data.prices}
              profiles={data.profiles}
              busyAction={busyAction}
              onCloseTrade={handleCloseTrade}
              onUpdateRule={handleUpdateAutoCopyRule}
              onRunAutoCopy={handleRunAutoCopy}
              onSaveRiskSettings={handleSaveRiskSettings}
              onResetPortfolio={handleResetPortfolio}
            />
          )}

          {activeTab === 'alerts' && data && (
            <AlertsWorkspace
              alerts={data.alerts}
              profiles={data.profiles}
              signals={data.signals}
              defaultUserEmail="ej.1234567890m@gmail.com"
              busyAction={busyAction}
              onSaveConfig={handleSaveAlertConfig}
              onRunScan={handleRunAlertScan}
              onSendServerAlert={handleSendServerAlert}
              onGmailDispatched={handleGmailDispatched}
              onNotify={showNotice}
            />
          )}

          {activeTab === 'calculator' && data && (
            <CalculatorWorkspace
              signals={data.signals}
              prices={data.prices}
              initialSignal={calcSignal}
              defaultBalance={data.portfolio.balanceUsd}
            />
          )}
        </main>
      </div>

      {/* Copy Trade Modal */}
      {data && (
        <CopyTradeModal
          signal={copyModalSignal}
          availableBalanceUsd={data.portfolio.balanceUsd}
          riskSettings={data.portfolio.riskSettings}
          submitting={copySubmitting}
          error={copyError}
          onClose={() => setCopyModalSignal(null)}
          onConfirm={handleConfirmCopy}
        />
      )}
    </div>
  );
}
