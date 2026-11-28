import React, { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, X } from 'lucide-react';
import type { RiskSettings, TradeSignal } from '../types/trading';
import { formatPrice, formatUsd } from '../utils/formatters';

interface CopyTradeModalProps {
  signal: TradeSignal | null;
  availableBalanceUsd: number;
  riskSettings: RiskSettings;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: (signalId: string, marginUsd: number, leverage: number, noteFa?: string) => Promise<void>;
}

export const CopyTradeModal: React.FC<CopyTradeModalProps> = ({
  signal,
  availableBalanceUsd,
  riskSettings,
  submitting,
  error,
  onClose,
  onConfirm,
}) => {
  const [marginUsd, setMarginUsd] = useState<number>(300);
  const [leverage, setLeverage] = useState<number>(5);
  const [noteFa, setNoteFa] = useState<string>('');

  useEffect(() => {
    if (!signal) return;
    const defaultLev =
      signal.category === 'crypto'
        ? riskSettings.defaultCryptoLeverage
        : riskSettings.defaultForexLeverage;
    const riskDollar = (availableBalanceUsd * riskSettings.riskPerTradePct) / 100;
    const suggestedMargin = Math.min(
      availableBalanceUsd,
      Math.max(50, Math.round((riskDollar / (signal.stopDistancePct / 100)) / defaultLev))
    );
    setMarginUsd(Number.isFinite(suggestedMargin) ? suggestedMargin : 250);
    setLeverage(defaultLev);
    setNoteFa('');
  }, [signal, availableBalanceUsd, riskSettings]);

  if (!signal) return null;

  const maxLev = signal.category === 'forex' ? 50 : 25;
  const safeMargin = Math.max(0, Math.min(marginUsd, availableBalanceUsd));
  const positionSize = safeMargin * leverage;
  const maxLossAtSl = positionSize * (signal.stopDistancePct / 100);
  const expectedProfitTp1 = positionSize * (signal.tp1DistancePct / 100);
  const isLong = signal.direction === 'LONG';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (safeMargin < 25) return;
    await onConfirm(signal.id, safeMargin, leverage, noteFa.trim() || undefined);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="copy-modal-title"
    >
      <div className="w-full max-w-lg border border-slate-800 bg-[#111827] rounded-lg overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-800">
          <div>
            <h2 id="copy-modal-title" className="text-base font-semibold text-slate-100">
              اجرای کپی‌ترید — <span className="font-mono-num">{signal.symbol}</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              منبع: {signal.profileNameFa} · {signal.category === 'crypto' ? 'بازار کریپتو' : 'بازار فارکس'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-100 rounded-md hover:bg-slate-800 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-500"
            aria-label="بستن پنجره"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          <div className="grid grid-cols-3 gap-3 border-b border-slate-800 pb-4 text-xs">
            <div>
              <div className="text-slate-400 mb-1">جهت معامله</div>
              <div
                className={`inline-flex items-center gap-1 font-semibold ${
                  isLong ? 'text-emerald-400' : 'text-red-400'
                }`}
              >
                {isLong ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                <span>{isLong ? 'خرید (LONG)' : 'فروش (SHORT)'}</span>
              </div>
            </div>
            <div>
              <div className="text-slate-400 mb-1">نرخ لحظه‌ای ورود</div>
              <div className="font-mono-num text-slate-100 font-semibold">
                {formatPrice(signal.livePrice, signal.decimals)}
              </div>
            </div>
            <div>
              <div className="text-slate-400 mb-1">موجودی آزاد</div>
              <div className="font-mono-num text-slate-100 font-semibold">
                {formatUsd(availableBalanceUsd)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="copy-margin" className="block text-xs font-medium text-slate-300 mb-1.5">
                مارجین درگیر (دلار)
              </label>
              <input
                id="copy-margin"
                type="number"
                min={25}
                max={Math.max(25, Math.floor(availableBalanceUsd))}
                step={25}
                value={marginUsd}
                onChange={(e) => setMarginUsd(Number(e.target.value))}
                className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-sm text-slate-100 font-mono-num focus:outline-none focus:border-emerald-500"
              />
              <div className="flex items-center gap-2 mt-2">
                {[0.05, 0.1, 0.25].map((pct) => {
                  const preset = Math.max(25, Math.round(availableBalanceUsd * pct));
                  return (
                    <button
                      key={pct}
                      type="button"
                      onClick={() => setMarginUsd(preset)}
                      className="px-2 py-1 text-[11px] font-mono-num bg-slate-800 hover:bg-slate-700 text-slate-300 rounded transition-colors"
                    >
                      {Math.round(pct * 100)}%
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="copy-leverage" className="block text-xs font-medium text-slate-300 mb-1.5">
                اهرم (حداکثر {maxLev}x)
              </label>
              <input
                id="copy-leverage"
                type="number"
                min={1}
                max={maxLev}
                step={1}
                value={leverage}
                onChange={(e) => setLeverage(Math.max(1, Math.min(maxLev, Number(e.target.value) || 1)))}
                className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-sm text-slate-100 font-mono-num focus:outline-none focus:border-emerald-500"
              />
              <div className="flex items-center gap-2 mt-2">
                {(signal.category === 'crypto' ? [1, 3, 5, 10] : [5, 10, 20, 30]).map((lev) => (
                  <button
                    key={lev}
                    type="button"
                    onClick={() => setLeverage(lev)}
                    className={`px-2 py-1 text-[11px] font-mono-num rounded transition-colors ${
                      leverage === lev
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-300'
                    }`}
                  >
                    {lev}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 p-3.5 bg-[#0B0F17] border border-slate-800 rounded-md text-xs">
            <div>
              <div className="text-slate-400 mb-1">حجم کل پوزیشن</div>
              <div className="font-mono-num text-slate-100 font-semibold">{formatUsd(positionSize)}</div>
            </div>
            <div>
              <div className="text-slate-400 mb-1">ریسک تا حد ضرر</div>
              <div className="font-mono-num text-red-400 font-semibold">-{formatUsd(maxLossAtSl)}</div>
            </div>
            <div>
              <div className="text-slate-400 mb-1">سود تخمینی TP1</div>
              <div className="font-mono-num text-emerald-400 font-semibold">+{formatUsd(expectedProfitTp1)}</div>
            </div>
          </div>

          <div>
            <label htmlFor="copy-note" className="block text-xs font-medium text-slate-300 mb-1.5">
              یادداشت معامله (اختیاری)
            </label>
            <input
              id="copy-note"
              type="text"
              value={noteFa}
              onChange={(e) => setNoteFa(e.target.value)}
              placeholder="مثلاً: ورود پله اول بر اساس گزارش سنا"
              className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500"
            />
          </div>

          {error && (
            <div className="p-3 bg-red-950/50 border border-red-900 rounded-md text-xs text-red-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-slate-100 bg-slate-800 hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={submitting || safeMargin < 25 || availableBalanceUsd < 25}
              className="px-5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              {submitting ? 'در حال ثبت...' : 'تأیید و کپی ترید'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
