import React from 'react';

interface SparklineSvgProps {
  data: number[];
  positive: boolean;
  width?: number;
  height?: number;
  showArea?: boolean;
}

export const SparklineSvg: React.FC<SparklineSvgProps> = ({
  data,
  positive,
  width = 112,
  height = 34,
  showArea = false,
}) => {
  if (!data || data.length < 2) {
    return (
      <div
        style={{ width, height }}
        className="flex items-center justify-center text-xs text-slate-600 font-mono-num"
      >
        —
      </div>
    );
  }

  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const padY = 3;
  const innerH = height - padY * 2;

  const coords = data.map((val, idx) => {
    const x = (idx / (data.length - 1)) * width;
    const y = padY + innerH - ((val - min) / range) * innerH;
    return { x, y };
  });

  const linePath = coords
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
  const strokeColor = positive ? '#10B981' : '#EF4444';
  const fillColor = positive ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)';
  const last = coords[coords.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="overflow-visible shrink-0"
      aria-hidden="true"
    >
      {showArea && <path d={areaPath} fill={fillColor} />}
      <path
        d={linePath}
        fill="none"
        stroke={strokeColor}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={last.x} cy={last.y} r={2.25} fill={strokeColor} />
    </svg>
  );
};
