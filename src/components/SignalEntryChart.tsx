import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { TradeSignal } from '../types/trading';
import { formatClearDateTimeParts, formatPct, formatPrice } from '../utils/formatters';

interface SignalEntryChartProps {
  signal: TradeSignal;
}

export const SignalEntryChart: React.FC<SignalEntryChartProps> = ({ signal }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number>(360);
  const [showTargets, setShowTargets] = useState<boolean>(false);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 120) setWidth(w);
    };
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(update);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  useEffect(() => {
    setActiveIdx(null);
  }, [signal.id]);

  const height = width < 480 ? 235 : 255;
  const padLeft = 10;
  const padRight = width < 480 ? 64 : 74;
  const padTop = 26;
  const padBottom = 30;
  const plotW = Math.max(120, width - padLeft - padRight);
  const plotH = Math.max(100, height - padTop - padBottom);

  const series = useMemo(() => {
    if (signal.chartSeries && signal.chartSeries.length >= 2) {
      return signal.chartSeries;
    }
    const now = Date.now();
    return signal.sparkline.map((p, i) => ({
      t: now - (signal.sparkline.length - 1 - i) * 3600_000,
      p,
    }));
  }, [signal.chartSeries, signal.sparkline]);

  const entryMs = new Date(signal.disclosureTimeIso).getTime();

  const layout = useMemo(() => {
    const prices = series.map((s) => s.p);
    prices.push(signal.priceAtSignal, signal.livePrice);
    if (showTargets) {
      prices.push(signal.stopLoss, signal.takeProfit1);
    }

    const rawMin = Math.min(...prices);
    const rawMax = Math.max(...prices);
    const span = rawMax - rawMin || rawMin * 0.01 || 1;
    const minP = rawMin - span * 0.14;
    const maxP = rawMax + span * 0.16;
    const fullSpan = maxP - minP || 1;

    const minT = series[0].t;
    const maxT = series[series.length - 1].t;
    const tSpan = maxT - minT || 1;

    const toX = (t: number) => padLeft + ((t - minT) / tSpan) * plotW;
    const toY = (p: number) => padTop + plotH - ((p - minP) / fullSpan) * plotH;

    const coords = series.map((pt) => ({
      x: toX(pt.t),
      y: toY(pt.p),
      t: pt.t,
      p: pt.p,
    }));

    const clampedEntryT = Math.max(minT, Math.min(maxT, entryMs));
    const entryX = toX(clampedEntryT);
    const entryY = toY(signal.priceAtSignal);

    const lastPt = coords[coords.length - 1];
    const linePath = coords
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L ${lastPt.x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`;

    const yTicks = [0, 0.33, 0.66, 1].map((r) => {
      const val = minP + fullSpan * (1 - r);
      return {
        y: padTop + plotH * r,
        label: formatPrice(val, signal.decimals),
      };
    });

    return {
      coords,
      linePath,
      areaPath,
      entryX,
      entryY,
      lastPt,
      slY: toY(signal.stopLoss),
      tp1Y: toY(signal.takeProfit1),
      yTicks,
      minT,
      maxT,
      tSpan,
    };
  }, [series, signal, showTargets, plotW, plotH, padLeft, padTop, entryMs]);

  const handleInteract = (clientX: number) => {
    const el = containerRef.current;
    if (!el || layout.coords.length === 0) return;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < layout.coords.length; i++) {
      const d = Math.abs(layout.coords[i].x - x);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    setActiveIdx(bestIdx);
  };

  const inProfit = signal.currentProfitPct >= 0;
  const strokeColor = inProfit ? '#10B981' : '#EF4444';
  const areaFill = inProfit ? 'rgba(16, 185, 129, 0.14)' : 'rgba(239, 68, 68, 0.14)';

  const hovered = activeIdx !== null ? layout.coords[activeIdx] : null;
  const hoveredDt = hovered ? formatClearDateTimeParts(new Date(hovered.t).toISOString()) : null;
  const entryDt = formatClearDateTimeParts(signal.disclosureTimeIso);

  const entryTagLeft = Math.min(
    Math.max(padLeft + 4, layout.entryX - 48),
    padLeft + plotW - 104
  );

  return (
    <div className="bg-[#0B0F17] border border-slate-800 rounded-md p-3.5 space-y-3">
      {/* Header & Zoom Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-medium text-slate-200">
          نمودار قیمت و نقطه ورود روی چارت
        </div>
        <div className="flex items-center gap-1 p-0.5 bg-[#111827] border border-slate-800 rounded">
          <button
            type="button"
            onClick={() => setShowTargets(false)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
              !showTargets ? 'bg-slate-800 text-slate-50' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            نمای روند و ورود
          </button>
          <button
            type="button"
            onClick={() => setShowTargets(true)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
              showTargets ? 'bg-slate-800 text-slate-50' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            نمایش SL / TP1
          </button>
        </div>
      </div>

      {/* Interactive Readout Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-[#111827] border border-slate-800/80 rounded px-3 py-2">
        {hovered && hoveredDt ? (
          <>
            <div className="text-slate-300">
              نقطه انتخابی:{' '}
              <span dir="ltr" className="tabular-nums font-semibold text-slate-100">
                {hoveredDt.shamsiDate} · {hoveredDt.clock}
              </span>
            </div>
            <div className="font-mono-num font-bold text-slate-50">
              {formatPrice(hovered.p, signal.decimals)}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-slate-200">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-amber-400 shrink-0" />
              <span>ورود:</span>
              <span dir="ltr" className="tabular-nums font-semibold text-amber-300">
                {formatPrice(signal.priceAtSignal, signal.decimals)}
              </span>
              <span dir="ltr" className="tabular-nums text-[11px] text-slate-400">
                ({entryDt.shamsiDate} · {entryDt.clock})
              </span>
            </div>
            <div
              className={`font-mono-num font-semibold ${
                inProfit ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              {formatPct(signal.currentProfitPct)}
            </div>
          </>
        )}
      </div>

      {/* Responsive Pixel-Accurate SVG Canvas */}
      <div
        ref={containerRef}
        className="relative w-full select-none cursor-crosshair"
        onMouseMove={(e) => handleInteract(e.clientX)}
        onMouseLeave={() => setActiveIdx(null)}
        onTouchStart={(e) => {
          if (e.touches[0]) handleInteract(e.touches[0].clientX);
        }}
        onClick={(e) => handleInteract(e.clientX)}
      >
        <svg width={width} height={height} className="block overflow-visible">
          {/* Horizontal grid lines + Y-axis labels */}
          {layout.yTicks.map((tick, idx) => (
            <g key={idx}>
              <line
                x1={padLeft}
                x2={padLeft + plotW}
                y1={tick.y}
                y2={tick.y}
                stroke="#1E293B"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <text
                x={padLeft + plotW + 6}
                y={tick.y + 4}
                fill="#94A3B8"
                fontSize={10}
                fontFamily="JetBrains Mono, monospace"
                textAnchor="start"
              >
                {tick.label}
              </text>
            </g>
          ))}

          {/* Optional SL & TP1 lines when toggled */}
          {showTargets && (
            <>
              <line
                x1={padLeft}
                x2={padLeft + plotW}
                y1={layout.slY}
                y2={layout.slY}
                stroke="#EF4444"
                strokeWidth={1.25}
                strokeDasharray="4 4"
              />
              <text
                x={padLeft + 4}
                y={Math.max(padTop + 10, layout.slY - 4)}
                fill="#F87171"
                fontSize={10}
                fontWeight="600"
              >
                SL: {formatPrice(signal.stopLoss, signal.decimals)}
              </text>

              <line
                x1={padLeft}
                x2={padLeft + plotW}
                y1={layout.tp1Y}
                y2={layout.tp1Y}
                stroke="#10B981"
                strokeWidth={1.25}
                strokeDasharray="4 4"
              />
              <text
                x={padLeft + 4}
                y={Math.max(padTop + 10, layout.tp1Y - 4)}
                fill="#34D399"
                fontSize={10}
                fontWeight="600"
              >
                TP1: {formatPrice(signal.takeProfit1, signal.decimals)}
              </text>
            </>
          )}

          {/* Area fill & Price Line */}
          <path d={layout.areaPath} fill={areaFill} />
          <path
            d={layout.linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Entry Horizontal & Vertical Dashed Lines */}
          <line
            x1={padLeft}
            x2={padLeft + plotW}
            y1={layout.entryY}
            y2={layout.entryY}
            stroke="#F59E0B"
            strokeWidth={1.2}
            strokeDasharray="4 3"
          />
          <line
            x1={layout.entryX}
            x2={layout.entryX}
            y1={padTop}
            y2={padTop + plotH}
            stroke="#F59E0B"
            strokeOpacity={0.55}
            strokeWidth={1.2}
            strokeDasharray="3 3"
          />

          {/* Entry Point Marker Pin */}
          <circle
            cx={layout.entryX}
            cy={layout.entryY}
            r={7}
            fill="rgba(245, 158, 11, 0.25)"
          />
          <circle
            cx={layout.entryX}
            cy={layout.entryY}
            r={4.2}
            fill="#F59E0B"
            stroke="#0B0F17"
            strokeWidth={1.5}
          />

          {/* Entry Tag Pill on Chart */}
          <g transform={`translate(${entryTagLeft}, ${Math.max(4, layout.entryY - 24)})`}>
            <rect
              width={102}
              height={18}
              rx={4}
              fill="#1E293B"
              stroke="#F59E0B"
              strokeWidth={1}
            />
            <text
              x={51}
              y={12.5}
              fill="#FCD34D"
              fontSize={10}
              fontWeight="600"
              textAnchor="middle"
              fontFamily="Vazirmatn, sans-serif"
            >
              ورود: {formatPrice(signal.priceAtSignal, signal.decimals)}
            </text>
          </g>

          {/* Current Live Price Pin */}
          <circle
            cx={layout.lastPt.x}
            cy={layout.lastPt.y}
            r={4}
            fill={strokeColor}
            stroke="#0B0F17"
            strokeWidth={1.5}
          />

          {/* Hovered / Tapped Crosshair */}
          {hovered && (
            <>
              <line
                x1={hovered.x}
                x2={hovered.x}
                y1={padTop}
                y2={padTop + plotH}
                stroke="#94A3B8"
                strokeWidth={1}
                strokeDasharray="2 2"
              />
              <circle
                cx={hovered.x}
                cy={hovered.y}
                r={4.5}
                fill="#F8FAFC"
                stroke="#0B0F17"
                strokeWidth={1.5}
              />
            </>
          )}

          {/* X-axis clean 3-point labels in Shamsi Tehran */}
          <text
            x={padLeft + 2}
            y={height - 6}
            fill="#64748B"
            fontSize={10}
            textAnchor="start"
          >
            {formatClearDateTimeParts(new Date(series[0].t).toISOString()).shamsiDate}
          </text>
          <text
            x={layout.entryX}
            y={height - 6}
            fill="#FBBF24"
            fontSize={10}
            fontWeight="600"
            textAnchor="middle"
          >
            نقطه ورود
          </text>
          <text
            x={padLeft + plotW}
            y={height - 6}
            fill="#CBD5E1"
            fontSize={10}
            textAnchor="end"
          >
            الان
          </text>
        </svg>
      </div>

      {/* Compact Legend & Mobile Hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span>نقطه ورود سیاستمدار</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`w-2 h-2 rounded-full ${inProfit ? 'bg-emerald-400' : 'bg-red-400'}`}
            />
            <span>نرخ لحظه‌ای ({formatPrice(signal.livePrice, signal.decimals)})</span>
          </span>
        </div>
        <span>برای مشاهده قیمت هر ساعت، روی نمودار لمس یا حرکت دهید</span>
      </div>
    </div>
  );
};
