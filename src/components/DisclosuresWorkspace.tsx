import React, { useMemo, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, ExternalLink, FileText, History, Search } from 'lucide-react';
import type {
  AutoCopyRule,
  MarketCategory,
  PoliticalDisclosure,
  PoliticalHistoricalTrade,
  PoliticalProfile,
  TradeSignal,
} from '../types/trading';
import {
  formatClearDateTimeParts,
  formatElapsedFa,
  formatPct,
  formatPrice,
  formatUsd,
} from '../utils/formatters';

interface DisclosuresWorkspaceProps {
  profiles: PoliticalProfile[];
  disclosures: PoliticalDisclosure[];
  historicalTrades: PoliticalHistoricalTrade[];
  signals: TradeSignal[];
  autoCopyRules: AutoCopyRule[];
  onToggleAutoCopy: (rule: AutoCopyRule) => Promise<void>;
  onJumpToSignal: (signal: TradeSignal) => void;
}

export const DisclosuresWorkspace: React.FC<DisclosuresWorkspaceProps> = ({
  profiles,
  disclosures,
  historicalTrades,
  signals,
  autoCopyRules,
  onToggleAutoCopy,
  onJumpToSignal,
}) => {
  const [selectedProfileId, setSelectedProfileId] = useState<string>('all');
  const [marketFilter, setMarketFilter] = useState<'all' | MarketCategory>('all');
  const [ledgerView, setLedgerView] = useState<'disclosures' | 'history'>('disclosures');
  const [query, setQuery] = useState<string>('');

  const filteredDisclosures = useMemo(() => {
    return disclosures.filter((d) => {
      if (selectedProfileId !== 'all' && d.profileId !== selectedProfileId) return false;
      if (marketFilter !== 'all' && d.marketCategory !== marketFilter) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const text = `${d.profileNameFa} ${d.assetReported} ${d.filingCode} ${d.summaryFa}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [disclosures, selectedProfileId, marketFilter, query]);

  const filteredHistory = useMemo(() => {
    return historicalTrades.filter((h) => {
      if (selectedProfileId !== 'all' && h.profileId !== selectedProfileId) return false;
      if (marketFilter !== 'all' && h.marketCategory !== marketFilter) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const text = `${h.profileNameFa} ${h.symbol} ${h.filingCode} ${h.summaryFa}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [historicalTrades, selectedProfileId, marketFilter, query]);

  const historySummary = useMemo(() => {
    const count = filteredHistory.length;
    if (count === 0) return { count: 0, wins: 0, avgReturn: 0 };
    const wins = filteredHistory.filter((h) => h.returnPct > 0).length;
    const avgReturn = filteredHistory.reduce((acc, h) => acc + h.returnPct, 0) / count;
    return { count, wins, avgReturn };
  }, [filteredHistory]);

  const profileHistoryStats = useMemo(() => {
    const map = new Map<string, { count: number; wins: number; avgReturn: number }>();
    for (const p of profiles) {
      const items = historicalTrades.filter((h) => h.profileId === p.id);
      if (items.length === 0) {
        map.set(p.id, { count: 0, wins: 0, avgReturn: 0 });
      } else {
        const wins = items.filter((i) => i.returnPct > 0).length;
        const avgReturn = items.reduce((acc, i) => acc + i.returnPct, 0) / items.length;
        map.set(p.id, { count: items.length, wins, avgReturn });
      }
    }
    return map;
  }, [profiles, historicalTrades]);

  const ruleMap = useMemo(() => {
    const m = new Map<string, AutoCopyRule>();
    for (const r of autoCopyRules) m.set(r.profileId, r);
    return m;
  }, [autoCopyRules]);

  const actionLabelFa = (action: PoliticalDisclosure['actionType']) => {
    if (action === 'BUY') return 'افزایش موقعیت / خرید';
    if (action === 'SELL') return 'کاهش موقعیت / فروش';
    return 'ابلاغ سیاست کلان';
  };

  return (
    <div className="space-y-6">
      {/* Tracked Political Profiles Directory */}
      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            منابع و نهادهای سیاسی تحت پایش
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            تمام داده‌ها مستقیماً به گزارش‌های رسمی قانونی (STOCK Act / OGE 278e) و تراکنش‌های عمومی بلاکچین مستند شده‌اند.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {profiles.map((profile) => {
            const rule = ruleMap.get(profile.id);
            const isFollowing = Boolean(rule?.enabled);
            const isSelected = selectedProfileId === profile.id;
            const histStats = profileHistoryStats.get(profile.id);

            return (
              <div
                key={profile.id}
                className={`bg-[#111827] border rounded-lg p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isSelected ? 'border-emerald-500/60' : 'border-slate-800'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-md bg-slate-800 border border-slate-700 flex items-center justify-center font-mono-num text-xs font-bold text-slate-200 shrink-0">
                        {profile.initials}
                      </div>
                      <div>
                        <h3 className="text-sm font-semibold text-slate-100">{profile.nameFa}</h3>
                        <div className="text-[11px] text-slate-400 mt-0.5">{profile.institutionFa}</div>
                      </div>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-400">
                    منبع رسمی: {profile.disclosureSourceFa} · تأخیر میانگین:{' '}
                    <span className="font-mono-num text-slate-200">{profile.avgFilingLagDays} روز</span> ·{' '}
                    <span className="font-mono-num text-slate-200">{profile.recentFilingsCount}</span> پرونده ثبت‌شده
                  </div>

                  <p className="text-xs text-slate-300 leading-6">{profile.summaryFa}</p>

                  {histStats && histStats.count > 0 && (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
                      <span className="text-slate-400">
                        سابقه تریدهای بسته‌شده:{' '}
                        <span className="font-mono-num text-slate-200 font-medium">
                          {histStats.wins} از {histStats.count} سودآور
                        </span>
                      </span>
                      <span
                        className={`font-mono-num font-bold ${
                          histStats.avgReturn >= 0 ? 'text-emerald-400' : 'text-red-400'
                        }`}
                      >
                        میانگین {formatPct(histStats.avgReturn)}
                      </span>
                    </div>
                  )}

                  <div className="text-[11px] text-slate-400 pt-1">
                    دارایی‌های مرتبط:{' '}
                    <span className="font-mono-num text-slate-200">
                      {profile.primaryAssets.join(' · ')}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedProfileId(isSelected ? 'all' : profile.id)
                      }
                      className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      {isSelected ? 'نمایش همه' : 'فیلتر گزارش‌ها'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProfileId(profile.id);
                        setLedgerView('history');
                      }}
                      className="px-2.5 py-1.5 text-xs text-slate-300 hover:text-white bg-slate-800/50 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0"
                    >
                      تاریخچه تریدها
                    </button>
                    <a
                      href={profile.officialRegistryUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-slate-400 hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
                    >
                      <span>سامانه رسمی</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  {rule && (
                    <button
                      type="button"
                      onClick={() =>
                        onToggleAutoCopy({
                          ...rule,
                          enabled: !rule.enabled,
                        })
                      }
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        isFollowing
                          ? 'bg-emerald-600/20 text-emerald-400 border border-emerald-500/40 hover:bg-emerald-600/30'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                      }`}
                    >
                      {isFollowing ? 'کپی خودکار فعال' : 'فعال‌سازی کپی'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Official Disclosure & Historical Trades Ledger */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                {ledgerView === 'disclosures'
                  ? 'دفتر کل افشاگری‌های ثبت‌شده'
                  : 'تاریخچه تریدهای قبلی سیاستمداران و درصد سود'}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {ledgerView === 'disclosures'
                  ? `${filteredDisclosures.length} پرونده افشاگری مالی و کلان اقتصادی`
                  : `${filteredHistory.length} معامله بسته‌شده با نرخ ورود و خروج مستند`}
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-md">
              <button
                type="button"
                onClick={() => setLedgerView('disclosures')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  ledgerView === 'disclosures'
                    ? 'bg-slate-800 text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                افشاگری‌های فعال ({filteredDisclosures.length})
              </button>
              <button
                type="button"
                onClick={() => setLedgerView('history')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  ledgerView === 'history'
                    ? 'bg-slate-800 text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>تاریخچه تریدهای قبلی و درصد سود ({filteredHistory.length})</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-slate-800 rounded-md">
              {(
                [
                  { id: 'all', label: 'همه' },
                  { id: 'crypto', label: 'کریپتو' },
                  { id: 'forex', label: 'فارکس' },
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

            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جستجو در کد پرونده یا دارایی..."
                className="w-full pr-9 pl-3 py-2 bg-[#0B0F17] border border-slate-800 rounded-md text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>
        </div>

        {ledgerView === 'disclosures' ? (
          <div className="divide-y divide-slate-800">
            {filteredDisclosures.map((item) => {
              const linkedSignal = signals.find((s) => s.disclosureId === item.id);
              return (
                <div key={item.id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2 max-w-3xl">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      <span className="font-semibold text-slate-100">{item.profileNameFa}</span>
                      <span aria-hidden="true">·</span>
                      <span>{item.filingType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num text-slate-300">{item.filingCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        تأخیر افشا: {item.lagDays === 0 ? 'لحظه‌ای' : `${item.lagDays} روز`}
                      </span>
                    </div>

                    <div className="text-sm font-medium text-slate-100">
                      {item.assetReported}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        — {actionLabelFa(item.actionType)} ({item.reportedAmountRange})
                      </span>
                    </div>

                    <p className="text-xs text-slate-300 leading-6">{item.summaryFa}</p>

                    {(() => {
                      const trDt = formatClearDateTimeParts(item.transactionTimeIso);
                      const discDt = formatClearDateTimeParts(item.disclosureTimeIso);
                      return (
                        <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                          <span>
                            تاریخ معامله (تهران):{' '}
                            <span dir="ltr" className="tabular-nums font-semibold text-slate-100">
                              {trDt.shamsiDate} · {trDt.clock}
                            </span>
                          </span>
                          <span className="text-slate-600">|</span>
                          <span>
                            انتشار رسمی (تهران):{' '}
                            <span dir="ltr" className="tabular-nums font-semibold text-slate-100">
                              {discDt.shamsiDate} · {discDt.clock}
                            </span>
                          </span>
                          <span className="text-slate-600">|</span>
                          <span className="text-slate-400">استناد: {item.sourceAttributionFa}</span>
                        </div>
                      );
                    })()}
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-left">
                      <div className="text-[11px] text-slate-400">نمادهای متأثر و سود فعلی</div>
                      <div className="font-mono-num text-xs font-semibold text-slate-200 mt-0.5">
                        {item.linkedSymbols.join(' / ')}
                      </div>
                      {linkedSignal && (
                        <div
                          className={`font-mono-num text-xs font-semibold mt-0.5 ${
                            linkedSignal.currentProfitPct >= 0 ? 'text-emerald-400' : 'text-red-400'
                          }`}
                        >
                          {formatPct(linkedSignal.currentProfitPct)} ({formatUsd(linkedSignal.profitPer1000Usd, true)})
                        </div>
                      )}
                    </div>
                    {linkedSignal && (
                      <button
                        type="button"
                        onClick={() => onJumpToSignal(linkedSignal)}
                        className="px-3.5 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        مشاهده و کپی سیگنال
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div>
            {/* Summary Metrics Bar */}
            <div className="grid grid-cols-3 divide-x divide-x-reverse divide-slate-800 border-b border-slate-800 bg-[#0B0F17]/70 text-xs">
              <div className="p-3.5">
                <div className="text-slate-400">معاملات قبلی فیلترشده</div>
                <div className="font-mono-num text-base font-bold text-slate-100 mt-0.5">
                  {historySummary.count} مورد
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-slate-400">معاملات در سود</div>
                <div className="font-mono-num text-base font-bold text-emerald-400 mt-0.5">
                  {historySummary.wins} از {historySummary.count}
                </div>
              </div>
              <div className="p-3.5">
                <div className="text-slate-400">میانگین درصد سود هر معامله</div>
                <div
                  className={`font-mono-num text-base font-bold mt-0.5 ${
                    historySummary.avgReturn >= 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {formatPct(historySummary.avgReturn)}
                </div>
              </div>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                معامله قبلی با این فیلتر یافت نشد.
              </div>
            ) : (
              <>
                {/* Mobile Historical Trades Cards (< md) */}
                <div className="md:hidden divide-y divide-slate-800">
                  {filteredHistory.map((item) => {
                    const isWin = item.returnPct >= 0;
                    const isLong = item.direction === 'LONG';
                    const entryDt = formatClearDateTimeParts(item.entryTimeIso);
                    const exitDt = formatClearDateTimeParts(item.exitTimeIso);

                    return (
                      <div key={item.id} className="p-4 space-y-2.5 text-xs">
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono-num text-sm font-bold text-slate-100">
                                {item.symbol}
                              </span>
                              <span
                                className={`inline-flex items-center gap-0.5 font-semibold ${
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
                            <div className="text-slate-200 font-medium mt-0.5">{item.profileNameFa}</div>
                          </div>

                          <div
                            className={`font-mono-num text-base font-bold ${
                              isWin ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            {formatPct(item.returnPct)}
                          </div>
                        </div>

                        <div className="text-slate-300">
                          ورود{' '}
                          <span dir="ltr" className="tabular-nums font-medium text-slate-200">
                            {formatPrice(item.entryPrice, item.decimals)}
                          </span>{' '}
                          ← خروج{' '}
                          <span dir="ltr" className="tabular-nums font-semibold text-slate-50">
                            {formatPrice(item.exitPrice, item.decimals)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
                          <div>
                            ورود:{' '}
                            <span dir="ltr" className="tabular-nums text-slate-100">
                              {entryDt.shamsiDate} · {entryDt.clock}
                            </span>
                          </div>
                          <div>
                            خروج:{' '}
                            <span dir="ltr" className="tabular-nums text-slate-100">
                              {exitDt.shamsiDate} · {exitDt.clock}
                            </span>
                          </div>
                        </div>

                        <p className="text-[11px] text-slate-400 leading-5">{item.summaryFa}</p>
                        <div className="text-[11px] text-slate-500 font-mono-num">
                          {item.filingCode} · {item.sourceAttributionFa}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Historical Trades Table (>= md) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-right border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0B0F17]/50">
                        <th className="py-3 px-4">سیاستمدار / مستند افشا</th>
                        <th className="py-3 px-3">نماد / جهت</th>
                        <th className="py-3 px-3">زمان ورود و خروج (تهران)</th>
                        <th className="py-3 px-3">نرخ ورود ← خروج</th>
                        <th className="py-3 px-4 text-left">درصد سود</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {filteredHistory.map((item) => {
                        const isWin = item.returnPct >= 0;
                        const isLong = item.direction === 'LONG';
                        const entryDt = formatClearDateTimeParts(item.entryTimeIso);
                        const exitDt = formatClearDateTimeParts(item.exitTimeIso);

                        return (
                          <tr key={item.id} className="hover:bg-slate-800/20">
                            <td className="py-3.5 px-4 max-w-md">
                              <div className="font-semibold text-slate-100">{item.profileNameFa}</div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                <span className="font-mono-num text-slate-300">{item.filingCode}</span> ·{' '}
                                {item.sourceAttributionFa}
                              </div>
                              <p className="text-[11px] text-slate-300 mt-1 leading-5">{item.summaryFa}</p>
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap">
                              <div className="font-mono-num font-semibold text-slate-100">{item.symbol}</div>
                              <div
                                className={`inline-flex items-center gap-0.5 text-[11px] font-medium mt-0.5 ${
                                  isLong ? 'text-emerald-400' : 'text-red-400'
                                }`}
                              >
                                {isLong ? (
                                  <ArrowUpRight className="w-3 h-3" />
                                ) : (
                                  <ArrowDownRight className="w-3 h-3" />
                                )}
                                <span>{isLong ? 'خرید' : 'فروش'}</span>
                              </div>
                            </td>
                            <td className="py-3.5 px-3 whitespace-nowrap text-slate-300">
                              <div>
                                ورود:{' '}
                                <span dir="ltr" className="tabular-nums text-slate-100 font-medium">
                                  {entryDt.shamsiDate} · {entryDt.clock}
                                </span>
                              </div>
                              <div className="mt-0.5">
                                خروج:{' '}
                                <span dir="ltr" className="tabular-nums text-slate-100 font-medium">
                                  {exitDt.shamsiDate} · {exitDt.clock}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                مدت: {formatElapsedFa(item.entryTimeIso, item.exitTimeIso)}
                              </div>
                            </td>
                            <td className="py-3.5 px-3 font-mono-num whitespace-nowrap">
                              <div className="text-slate-400">
                                {formatPrice(item.entryPrice, item.decimals)}
                              </div>
                              <div className="text-slate-100 font-semibold mt-0.5">
                                {formatPrice(item.exitPrice, item.decimals)}
                              </div>
                            </td>
                            <td className="py-3.5 px-4 font-mono-num text-left whitespace-nowrap">
                              <span
                                className={`text-sm font-bold ${
                                  isWin ? 'text-emerald-400' : 'text-red-400'
                                }`}
                              >
                                {formatPct(item.returnPct)}
                              </span>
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
        )}
      </section>
    </div>
  );
};

