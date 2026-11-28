import React, { useEffect, useMemo, useState } from 'react';
import type { MarketPrice, TradeSignal } from '../types/trading';
import { formatPrice, formatUsd } from '../utils/formatters';

interface CalculatorWorkspaceProps {
  signals: TradeSignal[];
  prices: Record<string, MarketPrice>;
  initialSignal: TradeSignal | null;
  defaultBalance: number;
}

export const CalculatorWorkspace: React.FC<CalculatorWorkspaceProps> = ({
  signals,
  prices,
  initialSignal,
  defaultBalance,
}) => {
  const [selectedSignalId, setSelectedSignalId] = useState<string>(
    initialSignal?.id ?? signals[0]?.id ?? ''
  );
  const [balanceUsd, setBalanceUsd] = useState<number>(defaultBalance || 10000);
  const [riskPct, setRiskPct] = useState<number>(2);
  const [leverage, setLeverage] = useState<number>(initialSignal?.leverageSuggested ?? 5);
  const [entryPrice, setEntryPrice] = useState<number>(initialSignal?.livePrice ?? 0);
  const [stopLoss, setStopLoss] = useState<number>(initialSignal?.stopLoss ?? 0);
  const [takeProfit, setTakeProfit] = useState<number>(initialSignal?.takeProfit1 ?? 0);

  const selectedSignal = useMemo(
    () => signals.find((s) => s.id === selectedSignalId) ?? signals[0] ?? null,
    [signals, selectedSignalId]
  );

  useEffect(() => {
    if (initialSignal) {
      setSelectedSignalId(initialSignal.id);
    }
  }, [initialSignal]);

  useEffect(() => {
    if (!selectedSignal) return;
    setEntryPrice(selectedSignal.livePrice);
    setStopLoss(selectedSignal.stopLoss);
    setTakeProfit(selectedSignal.takeProfit1);
    setLeverage(selectedSignal.leverageSuggested);
  }, [selectedSignal]);

  const calc = useMemo(() => {
    const decimals = selectedSignal ? selectedSignal.decimals : 2;
    const market = selectedSignal ? prices[selectedSignal.symbol] : undefined;
    const pipSize = market?.pipSize ?? 0.0001;

    const riskUsd = (balanceUsd * riskPct) / 100;
    const slDiff = Math.abs(entryPrice - stopLoss);
    const tpDiff = Math.abs(takeProfit - entryPrice);
    const slPct = entryPrice > 0 ? (slDiff / entryPrice) * 100 : 0;
    const tpPct = entryPrice > 0 ? (tpDiff / entryPrice) * 100 : 0;

    const positionSizeUsd = slPct > 0 ? riskUsd / (slPct / 100) : 0;
    const requiredMarginUsd = leverage > 0 ? positionSizeUsd / leverage : positionSizeUsd;
    const units = entryPrice > 0 ? positionSizeUsd / entryPrice : 0;
    const forexLots = selectedSignal?.category === 'forex' ? units / 100000 : 0;
    const slPips = pipSize > 0 ? slDiff / pipSize : 0;
    const tpPips = pipSize > 0 ? tpDiff / pipSize : 0;
    const rewardUsd = positionSizeUsd * (tpPct / 100);
    const rrRatio = slDiff > 0 ? tpDiff / slDiff : 0;

    return {
      decimals,
      riskUsd,
      slPct,
      tpPct,
      positionSizeUsd,
      requiredMarginUsd,
      units,
      forexLots,
      slPips,
      tpPips,
      rewardUsd,
      rrRatio,
    };
  }, [balanceUsd, riskPct, leverage, entryPrice, stopLoss, takeProfit, selectedSignal, prices]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div className="lg:col-span-6 bg-[#111827] border border-slate-800 rounded-lg p-5 space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            ماشین‌حساب حجم پوزیشن و پیپ (فارکس و کریپتو)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            محاسبه دقیق لات فارکس، حجم دلاری کریپتو و مارجین مورد نیاز بر اساس حد ضرر واقعی
          </p>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-300 font-medium mb-1.5">
              بارگذاری خودکار از سیگنال فعال
            </label>
            <select
              value={selectedSignal?.id ?? ''}
              onChange={(e) => setSelectedSignalId(e.target.value)}
              className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-emerald-500"
            >
              {signals.map((sig) => (
                <option key={sig.id} value={sig.id}>
                  {sig.symbol} ({sig.direction}) — {sig.profileNameFa}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">سرمایه کل (دلار)</label>
              <input
                type="number"
                min={100}
                step={100}
                value={balanceUsd}
                onChange={(e) => setBalanceUsd(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">ریسک مجاز (%)</label>
              <input
                type="number"
                min={0.1}
                max={20}
                step={0.25}
                value={riskPct}
                onChange={(e) => setRiskPct(Math.max(0.1, Number(e.target.value)))}
                className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">اهرم (Leverage)</label>
              <input
                type="number"
                min={1}
                max={100}
                step={1}
                value={leverage}
                onChange={(e) => setLeverage(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100 font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-400 mb-1">نقطه ورود</label>
              <input
                type="number"
                step="any"
                value={entryPrice}
                onChange={(e) => setEntryPrice(Number(e.target.value))}
                className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-slate-100 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">حد ضرر (SL)</label>
              <input
                type="number"
                step="any"
                value={stopLoss}
                onChange={(e) => setStopLoss(Number(e.target.value))}
                className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-red-300 font-mono-num"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">حد سود (TP)</label>
              <input
                type="number"
                step="any"
                value={takeProfit}
                onChange={(e) => setTakeProfit(Number(e.target.value))}
                className="w-full px-3 py-2 bg-[#0B0F17] border border-slate-700 rounded-md text-emerald-300 font-mono-num"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Results Panel */}
      <div className="lg:col-span-6 bg-[#111827] border border-slate-800 rounded-lg p-5 space-y-5">
        <div className="border-b border-slate-800 pb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">خروجی مهندسی پوزیشن</h3>
            <p className="text-xs text-slate-400 mt-0.5">
              {selectedSignal ? `${selectedSignal.symbol} · ${selectedSignal.nameFa}` : 'محاسبه آزاد'}
            </p>
          </div>
          <div className="font-mono-num text-sm font-bold text-slate-100">
            R:R 1:{calc.rrRatio.toFixed(2)}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="bg-[#0B0F17] border border-slate-800 rounded-md p-4">
            <div className="text-xs text-slate-400">حجم پیشنهادی معامله (Notional)</div>
            <div className="font-mono-num text-xl font-bold text-slate-50 mt-1">
              {formatUsd(calc.positionSizeUsd)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 font-mono-num">
              {selectedSignal?.category === 'forex'
                ? `${calc.forexLots.toFixed(2)} Standard Lot`
                : `${formatPrice(calc.units, 4)} واحد`}
            </div>
          </div>

          <div className="bg-[#0B0F17] border border-slate-800 rounded-md p-4">
            <div className="text-xs text-slate-400">مارجین مورد نیاز با اهرم {leverage}x</div>
            <div className="font-mono-num text-xl font-bold text-slate-100 mt-1">
              {formatUsd(calc.requiredMarginUsd)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {calc.requiredMarginUsd > balanceUsd
                ? 'هشدار: مارجین بیشتر از سرمایه کل است (اهرم یا ریسک را تنظیم کنید).'
                : 'مارجین در محدوده ایمن سرمایه است.'}
            </div>
          </div>

          <div className="bg-[#0B0F17] border border-slate-800 rounded-md p-4">
            <div className="text-xs text-slate-400">حداکثر زیان در حد ضرر</div>
            <div className="font-mono-num text-lg font-bold text-red-400 mt-1">
              -{formatUsd(calc.riskUsd)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 font-mono-num">
              فاصله: {calc.slPct.toFixed(2)}% ({calc.slPips.toFixed(1)} پیپ/واحد)
            </div>
          </div>

          <div className="bg-[#0B0F17] border border-slate-800 rounded-md p-4">
            <div className="text-xs text-slate-400">سود تخمینی در حد سود</div>
            <div className="font-mono-num text-lg font-bold text-emerald-400 mt-1">
              +{formatUsd(calc.rewardUsd)}
            </div>
            <div className="text-[11px] text-slate-400 mt-1 font-mono-num">
              فاصله: +{calc.tpPct.toFixed(2)}% ({calc.tpPips.toFixed(1)} پیپ/واحد)
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
