import React, { useMemo, useState } from 'react';
import { Download, Play, RotateCcw } from 'lucide-react';
import type {
  AutoCopyRule,
  MarketPrice,
  PoliticalProfile,
  PortfolioState,
  RiskSettings,
} from '../types/trading';
import {
  computeUnrealizedPnl,
  exportTradesCsv,
  formatClearDateTimeParts,
  formatElapsedFa,
  formatPct,
  formatPrice,
  formatUsd,
} from '../utils/formatters';

interface PortfolioWorkspaceProps {
  portfolio: PortfolioState;
  prices: Record<string, MarketPrice>;
  profiles: PoliticalProfile[];
  busyAction: string | null;
  onCloseTrade: (tradeId: string) => Promise<void>;
  onUpdateRule: (rule: AutoCopyRule) => Promise<void>;
  onRunAutoCopy: () => Promise<void>;
  onSaveRiskSettings: (settings: RiskSettings) => Promise<void>;
  onResetPortfolio: (initialBalance: number) => Promise<void>;
}

export const PortfolioWorkspace: React.FC<PortfolioWorkspaceProps> = ({
  portfolio,
  prices,
  profiles,
  busyAction,
  onCloseTrade,
  onUpdateRule,
  onRunAutoCopy,
  onSaveRiskSettings,
  onResetPortfolio,
}) => {
  const [riskDraft, setRiskDraft] = useState<RiskSettings>(portfolio.riskSettings);
  const [resetAmount, setResetAmount] = useState<number>(10000);

  const openTrades = useMemo(
    () => portfolio.trades.filter((t) => t.status === 'OPEN'),
    [portfolio.trades]
  );
  const closedTrades = useMemo(
    () => portfolio.trades.filter((t) => t.status === 'CLOSED'),
    [portfolio.trades]
  );

  const metrics = useMemo(() => {
    let lockedMargin = 0;
    let unrealizedPnl = 0;

    for (const tr of openTrades) {
      lockedMargin += tr.marginUsd;
      unrealizedPnl += computeUnrealizedPnl(tr, prices).pnlUsd;
    }

    let realizedPnl = 0;
    let wins = 0;
    for (const tr of closedTrades) {
      const pnl = tr.realizedPnlUsd ?? 0;
      realizedPnl += pnl;
      if (pnl > 0) wins++;
    }

    const totalEquity = portfolio.balanceUsd + lockedMargin + unrealizedPnl;
    const totalReturnPct =
      portfolio.initialBalanceUsd > 0
        ? ((totalEquity - portfolio.initialBalanceUsd) / portfolio.initialBalanceUsd) * 100
        : 0;
    const winRate = closedTrades.length > 0 ? (wins / closedTrades.length) * 100 : null;

    return {
      totalEquity,
      lockedMargin,
      unrealizedPnl,
      realizedPnl,
      totalReturnPct,
      winRate,
    };
  }, [openTrades, closedTrades, prices, portfolio.balanceUsd, portfolio.initialBalanceUsd]);

  const handleRiskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveRiskSettings(riskDraft);
  };

  return (
    <div className="space-y-6">
      {/* Account Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-[#111827] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">ارزش کل حساب (Equity)</div>
          <div className="font-mono-num text-xl font-bold text-slate-50 mt-1">
            {formatUsd(metrics.totalEquity)}
          </div>
          <div
            className={`font-mono-num text-xs mt-1 ${
              metrics.totalReturnPct >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {formatPct(metrics.totalReturnPct)} نسبت به سرمایه اولیه
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">موجودی آزاد</div>
          <div className="font-mono-num text-xl font-bold text-slate-100 mt-1">
            {formatUsd(portfolio.balanceUsd)}
          </div>
          <div className="text-xs text-slate-500 mt-1 font-mono-num">
            مارجین درگیر: {formatUsd(metrics.lockedMargin)}
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">سود/زیان باز لحظه‌ای</div>
          <div
            className={`font-mono-num text-xl font-bold mt-1 ${
              metrics.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {formatUsd(metrics.unrealizedPnl, true)}
          </div>
          <div className="text-xs text-slate-500 mt-1">{openTrades.length} پوزیشن باز</div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">سود/زیان تحقق‌یافته</div>
          <div
            className={`font-mono-num text-xl font-bold mt-1 ${
              metrics.realizedPnl >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            {formatUsd(metrics.realizedPnl, true)}
          </div>
          <div className="text-xs text-slate-500 mt-1">{closedTrades.length} معامله بسته‌شده</div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-lg p-4">
          <div className="text-xs text-slate-400">نرخ موفقیت (Win Rate)</div>
          <div className="font-mono-num text-xl font-bold text-slate-100 mt-1">
            {metrics.winRate === null ? '—' : `${metrics.winRate.toFixed(1)}%`}
          </div>
          <div className="text-xs text-slate-500 mt-1">بر اساس معاملات بسته‌شده</div>
        </div>
      </section>

      {/* Open Positions */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">پوزیشن‌های کپی‌ترید باز</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              محاسبه سود و زیان به صورت زنده بر اساس نرخ‌های جاری بازار
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busyAction === 'auto-copy'}
              onClick={onRunAutoCopy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{busyAction === 'auto-copy' ? 'در حال اجرا...' : 'اجرای کپی خودکار سیاستمداران'}</span>
            </button>
          </div>
        </div>

        {openTrades.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm text-slate-300">در حال حاضر هیچ پوزیشن کپی‌ترید بازی ندارید.</p>
            <p className="text-xs text-slate-500">
              از بخش «سیگنال‌های کپی‌ترید» یک سیگنال را کپی کنید یا دکمه «اجرای کپی خودکار سیاستمداران» را بزنید.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0B0F17]/50">
                  <th className="py-3 px-4">نماد / زمان دقیق باز شدن</th>
                  <th className="py-3 px-3">جهت و اهرم</th>
                  <th className="py-3 px-3">قیمت ورود ← فعلی</th>
                  <th className="py-3 px-3">SL / TP1</th>
                  <th className="py-3 px-3">مارجین / حجم</th>
                  <th className="py-3 px-3">سود و زیان باز</th>
                  <th className="py-3 px-4 text-left">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-xs">
                {openTrades.map((tr) => {
                  const decimals = prices[tr.symbol]?.decimals ?? 2;
                  const { currentPrice, pnlUsd, pnlPctMargin } = computeUnrealizedPnl(tr, prices);
                  const isProfit = pnlUsd >= 0;

                  return (
                    <tr key={tr.id} className="hover:bg-slate-800/30 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-mono-num font-semibold text-slate-100">{tr.symbol}</div>
                        <div className="text-xs text-slate-300 mt-0.5 truncate max-w-[210px]">
                          {tr.profileNameFa}
                        </div>
                        {(() => {
                          const dt = formatClearDateTimeParts(tr.openedAt);
                          return (
                            <div className="text-xs text-slate-200 mt-1 flex flex-wrap items-center gap-x-1.5">
                              <span dir="ltr" className="tabular-nums font-medium">
                                {dt.shamsiDate} · {dt.clock}
                              </span>
                              <span className="text-slate-400">
                                (تهران · {formatElapsedFa(tr.openedAt)})
                              </span>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            tr.direction === 'LONG' ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {tr.direction === 'LONG' ? 'خرید' : 'فروش'}
                        </span>{' '}
                        <span className="font-mono-num text-slate-400">{tr.leverage}x</span>
                      </td>
                      <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                        <div className="text-slate-400 text-[11px]">{formatPrice(tr.entryPrice, decimals)}</div>
                        <div className="text-slate-100 font-medium">{formatPrice(currentPrice, decimals)}</div>
                      </td>
                      <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                        <div className="text-red-400">{formatPrice(tr.stopLoss, decimals)}</div>
                        <div className="text-emerald-400">{formatPrice(tr.takeProfit1, decimals)}</div>
                      </td>
                      <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                        <div className="text-slate-100">{formatUsd(tr.marginUsd)}</div>
                        <div className="text-[11px] text-slate-400">حجم: {formatUsd(tr.positionSizeUsd)}</div>
                      </td>
                      <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                        <div className={`font-semibold ${isProfit ? 'text-emerald-400' : 'text-red-400'}`}>
                          {formatUsd(pnlUsd, true)}
                        </div>
                        <div className={`text-[11px] ${isProfit ? 'text-emerald-400/80' : 'text-red-400/80'}`}>
                          {formatPct(pnlPctMargin)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-left whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busyAction === tr.id}
                          onClick={() => onCloseTrade(tr.id)}
                          className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-red-900/60 hover:text-red-200 text-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                        >
                          {busyAction === tr.id ? 'در حال بستن...' : 'بستن معامله'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Auto-Copy Rules & Risk Settings Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Per-Politician Auto-Copy Rules */}
        <section className="xl:col-span-7 bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-800">
            <h2 className="text-sm font-semibold text-slate-100">قوانین کپی‌ترید خودکار بر اساس سیاستمدار</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              تعیین سقف مارجین و اهرم برای هر منبع افشاگری جهت اجرای دسته‌ای
            </p>
          </div>
          <div className="divide-y divide-slate-800">
            {profiles.map((profile) => {
              const rule = portfolio.autoCopyRules.find((r) => r.profileId === profile.id) ?? {
                profileId: profile.id,
                enabled: false,
                maxMarginPerTradeUsd: 350,
                leverageCrypto: 5,
                leverageForex: 15,
                markets: profile.focusMarkets,
              };

              return (
                <div key={profile.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-[200px]">
                    <div className="text-xs font-semibold text-slate-100">{profile.nameFa}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {profile.institutionFa} · بازار:{' '}
                      {profile.focusMarkets.map((m) => (m === 'crypto' ? 'کریپتو' : 'فارکس')).join(' و ')}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label className="flex items-center gap-1.5 text-slate-400">
                      <span>سقف مارجین ($):</span>
                      <input
                        type="number"
                        min={50}
                        max={5000}
                        step={50}
                        value={rule.maxMarginPerTradeUsd}
                        onChange={(e) =>
                          onUpdateRule({
                            ...rule,
                            maxMarginPerTradeUsd: Math.max(50, Number(e.target.value) || 50),
                          })
                        }
                        className="w-20 px-2 py-1 bg-[#0B0F17] border border-slate-700 rounded text-slate-100 font-mono-num"
                      />
                    </label>

                    <label className="flex items-center gap-1.5 text-slate-400">
                      <span>اهرم کریپتو:</span>
                      <input
                        type="number"
                        min={1}
                        max={25}
                        value={rule.leverageCrypto}
                        onChange={(e) =>
                          onUpdateRule({
                            ...rule,
                            leverageCrypto: Math.max(1, Math.min(25, Number(e.target.value) || 1)),
                          })
                        }
                        className="w-14 px-2 py-1 bg-[#0B0F17] border border-slate-700 rounded text-slate-100 font-mono-num"
                      />
                    </label>

                    <button
                      type="button"
                      onClick={() => onUpdateRule({ ...rule, enabled: !rule.enabled })}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        rule.enabled
                          ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {rule.enabled ? 'فعال' : 'غیرفعال'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Risk Management & Account Controls */}
        <section className="xl:col-span-5 bg-[#111827] border border-slate-800 rounded-lg p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">تنظیمات مدیریت ریسک</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              پارامترهای پیش‌فرض محاسبه مارجین و کنترل ریسک پورتفوی
            </p>
          </div>

          <form onSubmit={handleRiskSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">درصد ریسک هر معامله (%)</label>
                <input
                  type="number"
                  step={0.25}
                  min={0.25}
                  max={10}
                  value={riskDraft.riskPerTradePct}
                  onChange={(e) =>
                    setRiskDraft({ ...riskDraft, riskPerTradePct: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">حداکثر پوزیشن باز</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={riskDraft.maxOpenPositions}
                  onChange={(e) =>
                    setRiskDraft({ ...riskDraft, maxOpenPositions: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">اهرم پیش‌فرض کریپتو</label>
                <input
                  type="number"
                  min={1}
                  max={25}
                  value={riskDraft.defaultCryptoLeverage}
                  onChange={(e) =>
                    setRiskDraft({ ...riskDraft, defaultCryptoLeverage: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100 font-mono-num"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">اهرم پیش‌فرض فارکس</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={riskDraft.defaultForexLeverage}
                  onChange={(e) =>
                    setRiskDraft({ ...riskDraft, defaultForexLeverage: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100 font-mono-num"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busyAction === 'risk'}
              className="w-full px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md transition-colors"
            >
              {busyAction === 'risk' ? 'در حال ذخیره...' : 'ذخیره تنظیمات ریسک'}
            </button>
          </form>

          <div className="border-t border-slate-800 pt-4 space-y-3 text-xs">
            <div className="text-slate-300 font-medium">بازنشانی سرمایه آزمایشی (Paper Reset)</div>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={500}
                max={1000000}
                step={500}
                value={resetAmount}
                onChange={(e) => setResetAmount(Number(e.target.value))}
                className="flex-1 px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100 font-mono-num"
              />
              <button
                type="button"
                disabled={busyAction === 'reset'}
                onClick={() => onResetPortfolio(resetAmount)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-red-950/60 hover:bg-red-900/70 border border-red-900 text-red-200 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ریست حساب</span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Closed Trades History */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">تاریخچه معاملات بسته‌شده</h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {closedTrades.length} معامله ثبت‌شده در دفتر کل
            </p>
          </div>
          {portfolio.trades.length > 0 && (
            <button
              type="button"
              onClick={() => exportTradesCsv(portfolio.trades)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>خروجی CSV</span>
            </button>
          )}
        </div>

        {closedTrades.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            هنوز معامله‌ای بسته نشده است.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-right border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0B0F17]/50">
                  <th className="py-3 px-4">نماد / منبع</th>
                  <th className="py-3 px-3">جهت</th>
                  <th className="py-3 px-3">ورود / خروج</th>
                  <th className="py-3 px-3">حجم کل</th>
                  <th className="py-3 px-3">سود و زیان خالص</th>
                  <th className="py-3 px-4">زمان باز و بسته شدن</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 text-xs">
                {closedTrades.map((tr) => {
                  const decimals = prices[tr.symbol]?.decimals ?? 2;
                  const pnl = tr.realizedPnlUsd ?? 0;
                  const roePct = tr.marginUsd > 0 ? (pnl / tr.marginUsd) * 100 : 0;
                  return (
                    <tr key={tr.id}>
                      <td className="py-3 px-4">
                        <div className="font-mono-num font-semibold text-slate-100">{tr.symbol}</div>
                        <div className="text-[11px] text-slate-400">{tr.profileNameFa}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={tr.direction === 'LONG' ? 'text-emerald-400' : 'text-red-400'}>
                          {tr.direction === 'LONG' ? 'خرید' : 'فروش'}
                        </span>{' '}
                        <span className="font-mono-num text-slate-400">{tr.leverage}x</span>
                      </td>
                      <td className="py-3 px-3 font-mono-num text-slate-200 whitespace-nowrap">
                        {formatPrice(tr.entryPrice, decimals)} ←{' '}
                        {formatPrice(tr.closePrice ?? tr.entryPrice, decimals)}
                      </td>
                      <td className="py-3 px-3 font-mono-num text-slate-200 whitespace-nowrap">
                        {formatUsd(tr.positionSizeUsd)}
                      </td>
                      <td
                        className={`py-3 px-3 font-mono-num font-semibold whitespace-nowrap ${
                          pnl >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        <div>{formatUsd(pnl, true)}</div>
                        <div className="text-[11px] font-normal">{formatPct(roePct)}</div>
                      </td>
                      <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                        {tr.closedAt ? (
                          (() => {
                            const dt = formatClearDateTimeParts(tr.closedAt);
                            return (
                              <div dir="ltr" className="tabular-nums text-xs text-slate-100 font-medium inline-block">
                                {dt.shamsiDate} · {dt.clock}
                              </div>
                            );
                          })()
                        ) : (
                          '—'
                        )}
                        <div className="text-xs text-slate-400 mt-0.5">
                          به وقت تهران · مدت: {formatElapsedFa(tr.openedAt, tr.closedAt)}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
