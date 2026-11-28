import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUp,
  ArrowUpRight,
  Calculator,
  Copy,
  History,
  LineChart,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type {
  CopiedTrade,
  MarketCategory,
  MarketPrice,
  PoliticalHistoricalTrade,
  PoliticalProfile,
  SignalDirection,
  TradeSignal,
} from '../types/trading';
import {
  formatClearDateTimeParts,
  formatElapsedFa,
  formatPct,
  formatPrice,
  formatUsd,
} from '../utils/formatters';
import { SignalEntryChart } from './SignalEntryChart';
import { SparklineSvg } from './SparklineSvg';

interface SignalsWorkspaceProps {
  prices: Record<string, MarketPrice>;
  signals: TradeSignal[];
  profiles: PoliticalProfile[];
  historicalTrades: PoliticalHistoricalTrade[];
  openTrades: CopiedTrade[];
  loading: boolean;
  onSelectCopy: (signal: TradeSignal) => void;
  onOpenCalculator: (signal: TradeSignal) => void;
}

export const SignalsWorkspace: React.FC<SignalsWorkspaceProps> = ({
  prices,
  signals,
  profiles,
  historicalTrades,
  openTrades,
  loading,
  onSelectCopy,
  onOpenCalculator,
}) => {
  const [marketFilter, setMarketFilter] = useState<'all' | MarketCategory>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | SignalDirection>('all');
  const [profileFilter, setProfileFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedSignalId, setSelectedSignalId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const inspectorRef = useRef<HTMLDivElement | null>(null);

  const handleSelectSignal = (id: string) => {
    setSelectedSignalId(id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.setTimeout(() => {
        inspectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  };

  const featuredTickers = useMemo(() => {
    const keys = ['BTC/USDT', 'ETH/USDT', 'EUR/USD', 'XAU/USD', 'USD/JPY', 'LINK/USDT'];
    return keys.map((k) => prices[k]).filter((p): p is MarketPrice => Boolean(p));
  }, [prices]);

  const filteredSignals = useMemo(() => {
    return signals.filter((sig) => {
      if (marketFilter !== 'all' && sig.category !== marketFilter) return false;
      if (directionFilter !== 'all' && sig.direction !== directionFilter) return false;
      if (profileFilter !== 'all' && sig.profileId !== profileFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${sig.symbol} ${sig.nameFa} ${sig.profileNameFa} ${sig.rationaleFa}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [signals, marketFilter, directionFilter, profileFilter, searchQuery]);

  const activeSignal = useMemo(() => {
    if (selectedSignalId) {
      const found = filteredSignals.find((s) => s.id === selectedSignalId);
      if (found) return found;
    }
    return filteredSignals[0] ?? null;
  }, [filteredSignals, selectedSignalId]);

  const openSignalIds = useMemo(() => new Set(openTrades.map((t) => t.signalId)), [openTrades]);

  const activeProfileHistory = useMemo(() => {
    if (!activeSignal) return [];
    return historicalTrades.filter((h) => h.profileId === activeSignal.profileId);
  }, [historicalTrades, activeSignal]);

  const computeLevelBar = (sig: TradeSignal) => {
    const levels = [sig.stopLoss, sig.livePrice, sig.takeProfit1, sig.takeProfit2];
    const min = Math.min(...levels);
    const max = Math.max(...levels);
    const span = max - min || 1;
    const pct = (v: number) => Math.max(0, Math.min(100, ((v - min) / span) * 100));
    return {
      slPct: pct(sig.stopLoss),
      livePct: pct(sig.livePrice),
      tp1Pct: pct(sig.takeProfit1),
      tp2Pct: pct(sig.takeProfit2),
    };
  };

  return (
    <div className="space-y-6">
      {/* Live Market Strip */}
      <section aria-label="نرخ‌های لحظه‌ای فارکس و کریپتو" className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {featuredTickers.map((item) => {
          const isUp = item.change24h >= 0;
          return (
            <div
              key={item.symbol}
              className="bg-[#111827] border border-slate-800 rounded-lg px-4 py-3 flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-num text-xs font-semibold text-slate-200">{item.symbol}</span>
                <span
                  className={`font-mono-num text-xs font-medium ${
                    isUp ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {formatPct(item.change24h)}
                </span>
              </div>
              <div className="flex items-end justify-between gap-2">
                <span className="font-mono-num text-base font-bold text-slate-50">
                  {formatPrice(item.price, item.decimals)}
                </span>
                <SparklineSvg data={item.sparkline} positive={isUp} width={56} height={22} />
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {item.nameFa} · {item.source}
              </div>
            </div>
          );
        })}
      </section>

      {/* Filter Toolbar */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-md">
            {(
              [
                { id: 'all', label: 'همه بازارها' },
                { id: 'crypto', label: 'کریپتو' },
                { id: 'forex', label: 'فارکس و طلا' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMarketFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  marketFilter === tab.id
                    ? 'bg-slate-800 text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-md">
            {(
              [
                { id: 'all', label: 'همه جهات' },
                { id: 'LONG', label: 'خرید LONG' },
                { id: 'SHORT', label: 'فروش SHORT' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDirectionFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  directionFilter === tab.id
                    ? 'bg-slate-800 text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="فیلتر بر اساس سیاستمدار یا نهاد"
            value={profileFilter}
            onChange={(e) => setProfileFilter(e.target.value)}
            className="px-3 py-2 bg-[#0B0F17] border border-slate-800 rounded-md text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            <option value="all">همه افشاگری‌های سیاسی ({profiles.length})</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nameFa}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی نماد، سیاستمدار..."
            className="w-full pr-9 pl-3 py-2 bg-[#0B0F17] border border-slate-800 rounded-md text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
      </section>

      {/* Main Split: Signals Table + Signal Deep Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Signals Table / Mobile Cards */}
        <div ref={listRef} className="lg:col-span-7 bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">سیگنال‌های فعال کپی‌ترید</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {filteredSignals.length} سیگنال · برای مشاهده نقطه ورود روی نمودار، روی هر ردیف کلیک کنید
              </p>
            </div>
          </div>

          {loading ? (
            <div className="divide-y divide-slate-800/80">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="px-5 py-4 flex items-center justify-between gap-4">
                  <div className="h-4 w-28 bg-slate-800 rounded" />
                  <div className="h-4 w-20 bg-slate-800 rounded" />
                  <div className="h-4 w-24 bg-slate-800 rounded" />
                </div>
              ))}
            </div>
          ) : filteredSignals.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-slate-300">سیگنالی با فیلترهای انتخابی یافت نشد.</p>
              <button
                type="button"
                onClick={() => {
                  setMarketFilter('all');
                  setDirectionFilter('all');
                  setProfileFilter('all');
                  setSearchQuery('');
                }}
                className="px-4 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-md transition-colors"
              >
                بازنشانی فیلترها
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Card List (< md) */}
              <div className="md:hidden divide-y divide-slate-800">
                {filteredSignals.map((sig) => {
                  const isSelected = activeSignal?.id === sig.id;
                  const isLong = sig.direction === 'LONG';
                  const isCopied = openSignalIds.has(sig.id);
                  const inProfit = sig.currentProfitPct >= 0;
                  const dt = formatClearDateTimeParts(sig.disclosureTimeIso);

                  return (
                    <div
                      key={sig.id}
                      onClick={() => handleSelectSignal(sig.id)}
                      className={`p-4 space-y-3 cursor-pointer transition-colors ${
                        isSelected ? 'bg-slate-800/50' : 'hover:bg-slate-800/20'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num text-base font-bold text-slate-50">
                              {sig.symbol}
                            </span>
                            <span
                              className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
                                isLong ? 'text-emerald-400' : 'text-red-400'
                              }`}
                            >
                              {isLong ? (
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              ) : (
                                <ArrowDownRight className="w-3.5 h-3.5" />
                              )}
                              <span>{isLong ? 'خرید' : 'فروش'}</span>
                            </span>
                          </div>
                          <div className="text-xs text-slate-300 mt-0.5">{sig.profileNameFa}</div>
                        </div>

                        <div className="text-left font-mono-num">
                          <div
                            className={`text-sm font-bold ${
                              inProfit ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {formatPct(sig.currentProfitPct)}
                          </div>
                          <div
                            className={`text-xs ${
                              inProfit ? 'text-emerald-400/80' : 'text-red-400/80'
                            }`}
                          >
                            {formatUsd(sig.profitPer1000Usd, true)}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                        <div>
                          ورود:{' '}
                          <span dir="ltr" className="tabular-nums font-semibold text-amber-300">
                            {formatPrice(sig.priceAtSignal, sig.decimals)}
                          </span>{' '}
                          ← فعلی:{' '}
                          <span dir="ltr" className="tabular-nums font-semibold text-slate-100">
                            {formatPrice(sig.livePrice, sig.decimals)}
                          </span>
                        </div>
                        <div className="text-slate-200">
                          <span dir="ltr" className="tabular-nums">
                            {dt.shamsiDate} · {dt.clock}
                          </span>{' '}
                          <span className="text-slate-400">(تهران)</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSelectSignal(sig.id);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors whitespace-nowrap"
                        >
                          <LineChart className="w-3.5 h-3.5" />
                          <span>نقطه ورود روی نمودار</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectCopy(sig);
                          }}
                          className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            isCopied
                              ? 'bg-slate-800 text-emerald-400 border border-emerald-500/40'
                              : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          }`}
                        >
                          {isCopied ? 'کپی مجدد' : 'کپی ترید'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-right border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0B0F17]/50">
                      <th className="py-3 px-4">نماد / زمان دقیق معامله</th>
                      <th className="py-3 px-3">جهت</th>
                      <th className="py-3 px-3">نرخ ورود ← فعلی</th>
                      <th className="py-3 px-3">سود فعلی</th>
                      <th className="py-3 px-3">حد ضرر / تارگت ۱</th>
                      <th className="py-3 px-4 text-left">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80 text-xs">
                    {filteredSignals.map((sig) => {
                      const isSelected = activeSignal?.id === sig.id;
                      const isLong = sig.direction === 'LONG';
                      const isCopied = openSignalIds.has(sig.id);
                      const inProfit = sig.currentProfitPct >= 0;

                      return (
                        <tr
                          key={sig.id}
                          onClick={() => handleSelectSignal(sig.id)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-slate-800/60' : 'hover:bg-slate-800/30'
                          }`}
                        >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-num font-semibold text-slate-100 text-sm">
                              {sig.symbol}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {sig.category === 'crypto' ? 'کریپتو' : 'فارکس'} · {sig.timeframe}
                            </span>
                          </div>
                          <div className="text-xs text-slate-300 mt-0.5 truncate max-w-[230px]">
                            {sig.profileNameFa}
                          </div>
                          {(() => {
                            const dt = formatClearDateTimeParts(sig.disclosureTimeIso);
                            return (
                              <div className="text-xs text-slate-200 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span dir="ltr" className="tabular-nums font-semibold text-slate-100">
                                  {dt.shamsiDate}
                                </span>
                                <span className="text-slate-500">·</span>
                                <span dir="ltr" className="tabular-nums text-slate-200">
                                  {dt.clock}
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  تهران ({formatElapsedFa(sig.disclosureTimeIso)} پیش)
                                </span>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 font-medium ${
                              isLong ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {isLong ? (
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            ) : (
                              <ArrowDownRight className="w-3.5 h-3.5" />
                            )}
                            <span>{isLong ? 'خرید' : 'فروش'}</span>
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                          <div className="text-slate-400 text-[11px]">
                            {formatPrice(sig.priceAtSignal, sig.decimals)}
                          </div>
                          <div className="text-slate-100 font-medium">
                            {formatPrice(sig.livePrice, sig.decimals)}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                          <div className={`font-semibold ${inProfit ? 'text-emerald-400' : 'text-red-400'}`}>
                            {formatPct(sig.currentProfitPct)}
                          </div>
                          <div className={`text-[11px] ${inProfit ? 'text-emerald-400/80' : 'text-red-400/80'}`}>
                            {formatUsd(sig.profitPer1000Usd, true)} ({sig.leverageSuggested}x)
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                          <div className="text-red-400">{formatPrice(sig.stopLoss, sig.decimals)}</div>
                          <div className="text-emerald-400">{formatPrice(sig.takeProfit1, sig.decimals)}</div>
                        </td>
                        <td className="py-3 px-4 text-left whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectCopy(sig);
                            }}
                            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                              isCopied
                                ? 'bg-slate-800 text-emerald-400 border border-emerald-500/40 hover:bg-slate-700'
                                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                            }`}
                          >
                            {isCopied ? 'کپی مجدد' : 'کپی ترید'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>

        {/* Signal Deep Inspector & Interactive Entry Chart */}
        <div
          ref={inspectorRef}
          className="lg:col-span-5 bg-[#111827] border border-slate-800 rounded-lg p-4 sm:p-5 lg:sticky lg:top-6 scroll-mt-4"
        >
          {activeSignal ? (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400">
                      {activeSignal.category === 'crypto' ? 'سیگنال رمزارز' : 'سیگنال فارکس و فلزات'} · تایم‌فریم{' '}
                      <span className="font-mono-num">{activeSignal.timeframe}</span>
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-slate-50 mt-1 flex items-center gap-2">
                    <span className="font-mono-num">{activeSignal.symbol}</span>
                    <span
                      className={`text-xs font-semibold ${
                        activeSignal.direction === 'LONG' ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {activeSignal.direction === 'LONG' ? 'خرید (LONG)' : 'فروش (SHORT)'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">{activeSignal.nameFa}</p>
                </div>

                <div className="text-left flex flex-col items-end gap-1.5">
                  <div className="font-mono-num text-lg font-bold text-slate-50">
                    {formatPrice(activeSignal.livePrice, activeSignal.decimals)}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                    }
                    className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-slate-800 text-slate-200 rounded"
                  >
                    <ArrowUp className="w-3 h-3" />
                    <span>لیست سیگنال‌ها</span>
                  </button>
                </div>
              </div>

              {/* Interactive Entry Point Chart */}
              <SignalEntryChart signal={activeSignal} />

              {/* Price Levels Visual Ruler */}
              {(() => {
                const bar = computeLevelBar(activeSignal);
                return (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>نقشه سطوح قیمتی (SL / نرخ فعلی / TP1 / TP2)</span>
                      <span className="font-mono-num text-slate-200">R:R 1:{activeSignal.riskReward}</span>
                    </div>
                    <div className="relative h-2 bg-[#0B0F17] border border-slate-800 rounded-full overflow-hidden">
                      <div
                        className="absolute top-0 bottom-0 w-1 bg-red-500"
                        style={{ left: `${bar.slPct}%` }}
                        title="حد ضرر"
                      />
                      <div
                        className="absolute top-0 bottom-0 w-1.5 bg-slate-100"
                        style={{ left: `${bar.livePct}%` }}
                        title="قیمت لحظه‌ای"
                      />
                      <div
                        className="absolute top-0 bottom-0 w-1 bg-emerald-400"
                        style={{ left: `${bar.tp1Pct}%` }}
                        title="تارگت ۱"
                      />
                      <div
                        className="absolute top-0 bottom-0 w-1 bg-emerald-600"
                        style={{ left: `${bar.tp2Pct}%` }}
                        title="تارگت ۲"
                      />
                    </div>
                  </div>
                );
              })()}

              {/* Live Profit & Exact Timing Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#0B0F17] border border-slate-800 rounded-md p-3.5 text-xs">
                <div>
                  <div className="text-slate-400 mb-1">تاریخ شمسی و ساعت دقیق (به وقت تهران)</div>
                  {(() => {
                    const discDt = formatClearDateTimeParts(activeSignal.disclosureTimeIso);
                    const tradeDt = formatClearDateTimeParts(activeSignal.tradeTimeIso);
                    return (
                      <>
                        <div className="text-sm text-slate-50 font-semibold flex flex-wrap items-center gap-2">
                          <span dir="ltr" className="tabular-nums">{discDt.shamsiDate}</span>
                          <span className="text-slate-500">·</span>
                          <span dir="ltr" className="tabular-nums">{discDt.clock}</span>
                        </div>
                        <div className="text-xs text-slate-300 mt-0.5">
                          {discDt.shamsiLong} (تهران)
                        </div>
                        <div className="text-xs text-slate-400 mt-1">
                          ثبت اولیه معامله:{' '}
                          <span dir="ltr" className="tabular-nums text-slate-200 font-medium">
                            {tradeDt.shamsiDate} · {tradeDt.clock}
                          </span>
                        </div>
                      </>
                    );
                  })()}
                </div>
                <div>
                  <div className="text-slate-400 mb-1">میزان سود/زیان فعلی تا این لحظه</div>
                  <div
                    className={`font-mono-num text-base font-bold ${
                      activeSignal.currentProfitPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {formatPct(activeSignal.currentProfitPct)} ({formatUsd(activeSignal.profitPer1000Usd, true)})
                  </div>
                  <div className="text-xs text-slate-300 mt-1 font-mono-num">
                    با اهرم {activeSignal.leverageSuggested}x: {formatPct(activeSignal.leveragedProfitPct)} ·{' '}
                    {activeSignal.pipGain >= 0 ? `+${activeSignal.pipGain}` : activeSignal.pipGain}{' '}
                    {activeSignal.category === 'forex' ? 'پیپ' : 'واحد'}
                  </div>
                </div>
              </div>

              {/* Trade Numeric Parameters */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-[#0B0F17] border border-slate-800 rounded-md p-3.5 text-xs">
                <div>
                  <div className="text-slate-400 mb-1">قیمت در لحظه افشا</div>
                  <div className="font-mono-num text-slate-100 font-medium">
                    {formatPrice(activeSignal.priceAtSignal, activeSignal.decimals)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 mb-1">محدوده ورود</div>
                  <div className="font-mono-num text-slate-100 font-medium">
                    {formatPrice(activeSignal.entryMin, activeSignal.decimals)} -{' '}
                    {formatPrice(activeSignal.entryMax, activeSignal.decimals)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 mb-1">حد ضرر (SL)</div>
                  <div className="font-mono-num text-red-400 font-semibold">
                    {formatPrice(activeSignal.stopLoss, activeSignal.decimals)} (
                    {activeSignal.stopDistancePct}%)
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 mb-1">حد سود ۱ (TP1)</div>
                  <div className="font-mono-num text-emerald-400 font-semibold">
                    {formatPrice(activeSignal.takeProfit1, activeSignal.decimals)} (+
                    {activeSignal.tp1DistancePct}%)
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 mb-1">حد سود ۲ (TP2)</div>
                  <div className="font-mono-num text-emerald-300 font-semibold">
                    {formatPrice(activeSignal.takeProfit2, activeSignal.decimals)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400 mb-1">مدت در معامله</div>
                  <div className="text-slate-200 font-medium">
                    {formatElapsedFa(activeSignal.disclosureTimeIso)}
                  </div>
                </div>
              </div>

              {/* Political Source & Rationale */}
              <div className="space-y-3 text-xs leading-6">
                <div className="border-t border-slate-800 pt-3">
                  <div className="text-slate-400 font-medium mb-1">منبع و محرک سیاسی افشاگری</div>
                  <div className="text-slate-100 font-medium">{activeSignal.profileNameFa}</div>
                  <div className="text-slate-400 mt-0.5">{activeSignal.sourceAttributionFa}</div>
                  <p className="text-slate-300 mt-2">{activeSignal.rationaleFa}</p>
                </div>

                <div className="border-t border-slate-800 pt-3 flex items-start gap-2 text-amber-300/90">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-1" />
                  <div>
                    <span className="font-medium">شرط ابطال سیگنال: </span>
                    <span className="text-slate-300">{activeSignal.invalidationFa}</span>
                  </div>
                </div>
              </div>

              {/* Previous Closed Trades & Profit % for this Source */}
              {activeProfileHistory.length > 0 && (() => {
                const winCount = activeProfileHistory.filter((h) => h.returnPct > 0).length;
                const avgReturn =
                  activeProfileHistory.reduce((acc, h) => acc + h.returnPct, 0) /
                  activeProfileHistory.length;
                const avgUp = avgReturn >= 0;

                return (
                  <div className="border-t border-slate-800 pt-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                        <History className="w-4 h-4 text-slate-400" />
                        <span>تاریخچه تریدهای قبلی و درصد سود این منبع</span>
                      </div>
                      <div className="text-[11px] text-slate-300 flex items-center gap-2">
                        <span>
                          {winCount} از {activeProfileHistory.length} موفق
                        </span>
                        <span className="text-slate-600">·</span>
                        <span
                          className={`font-mono-num font-bold ${
                            avgUp ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          میانگین: {formatPct(avgReturn)}
                        </span>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-800 border border-slate-800 rounded-md bg-[#0B0F17]">
                      {activeProfileHistory.map((hist) => {
                        const isWin = hist.returnPct >= 0;
                        const isHistLong = hist.direction === 'LONG';
                        const entryDt = formatClearDateTimeParts(hist.entryTimeIso);
                        const exitDt = formatClearDateTimeParts(hist.exitTimeIso);

                        return (
                          <div key={hist.id} className="p-3 space-y-1.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-mono-num font-semibold text-slate-100">
                                  {hist.symbol}
                                </span>
                                <span
                                  className={`font-medium ${
                                    isHistLong ? 'text-emerald-400' : 'text-red-400'
                                  }`}
                                >
                                  {isHistLong ? 'خرید' : 'فروش'}
                                </span>
                                <span className="font-mono-num text-[11px] text-slate-500 truncate">
                                  {hist.filingCode}
                                </span>
                              </div>
                              <span
                                className={`font-mono-num text-sm font-bold shrink-0 ${
                                  isWin ? 'text-emerald-400' : 'text-red-400'
                                }`}
                              >
                                {formatPct(hist.returnPct)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                              <div>
                                ورود{' '}
                                <span dir="ltr" className="tabular-nums text-slate-200 font-medium">
                                  {formatPrice(hist.entryPrice, hist.decimals)}
                                </span>{' '}
                                ← خروج{' '}
                                <span dir="ltr" className="tabular-nums text-slate-100 font-semibold">
                                  {formatPrice(hist.exitPrice, hist.decimals)}
                                </span>
                              </div>
                              <div className="text-slate-300">
                                <span dir="ltr" className="tabular-nums">
                                  {entryDt.shamsiDate}
                                </span>{' '}
                                تا{' '}
                                <span dir="ltr" className="tabular-nums">
                                  {exitDt.shamsiDate}
                                </span>{' '}
                                <span className="text-slate-500">
                                  ({formatElapsedFa(hist.entryTimeIso, hist.exitTimeIso)})
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => onSelectCopy(activeSignal)}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-md transition-colors whitespace-nowrap"
                >
                  <Copy className="w-4 h-4" />
                  <span>کپی ترید همین سیگنال</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCalculator(activeSignal)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Calculator className="w-4 h-4" />
                  <span>محاسبه حجم</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-400">
              یک سیگنال را از جدول انتخاب کنید تا جزئیات کامل نمایش داده شود.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
