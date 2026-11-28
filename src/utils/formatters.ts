import type { CopiedTrade, MarketPrice } from '../types/trading';

export function formatPrice(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return '—';
  return value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatUsd(value: number, signed = false): string {
  if (!Number.isFinite(value)) return '$0.00';
  const abs = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (signed) {
    return value >= 0 ? `+$${abs}` : `-$${abs}`;
  }
  return value < 0 ? `-$${abs}` : `$${abs}`;
}

export function formatPct(value: number, signed = true): string {
  if (!Number.isFinite(value)) return '0.00%';
  const abs = Math.abs(value).toFixed(2);
  if (signed) {
    return value >= 0 ? `+${abs}%` : `-${abs}%`;
  }
  return `${abs}%`;
}

export function formatFaTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatFaDate(dateStr: string): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      calendar: 'persian',
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(dateStr));
  } catch {
    return dateStr;
  }
}

export function formatClearDateTimeParts(iso: string): {
  shamsiDate: string;
  shamsiLong: string;
  clock: string;
} {
  try {
    const d = new Date(iso);
    const shamsiDate = new Intl.DateTimeFormat('fa-IR', {
      calendar: 'persian',
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d);
    const shamsiLong = new Intl.DateTimeFormat('fa-IR', {
      calendar: 'persian',
      timeZone: 'Asia/Tehran',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(d);
    const clock = new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(d);
    return { shamsiDate, shamsiLong, clock };
  } catch {
    return { shamsiDate: iso, shamsiLong: iso, clock: '' };
  }
}

export function formatFaDateTime(iso: string): string {
  const { shamsiDate, clock } = formatClearDateTimeParts(iso);
  return `${shamsiDate} · ${clock}`;
}

export function formatElapsedFa(startIso: string, endIso?: string): string {
  const start = new Date(startIso).getTime();
  const end = endIso ? new Date(endIso).getTime() : Date.now();
  if (!Number.isFinite(start) || !Number.isFinite(end)) return '—';
  const totalMinutes = Math.max(1, Math.floor((end - start) / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;

  if (days > 0) {
    return `${days} روز و ${hours} ساعت`;
  }
  if (hours > 0) {
    return `${hours} ساعت و ${mins} دقیقه`;
  }
  return `${mins} دقیقه`;
}

export function computeUnrealizedPnl(
  trade: CopiedTrade,
  prices: Record<string, MarketPrice>
): { currentPrice: number; pnlUsd: number; pnlPctMargin: number } {
  const currentPrice = prices[trade.symbol]?.price ?? trade.entryPrice;
  const priceMovePct =
    trade.direction === 'LONG'
      ? (currentPrice - trade.entryPrice) / trade.entryPrice
      : (trade.entryPrice - currentPrice) / trade.entryPrice;
  const pnlUsd = trade.positionSizeUsd * priceMovePct;
  const pnlPctMargin = trade.marginUsd > 0 ? (pnlUsd / trade.marginUsd) * 100 : 0;
  return {
    currentPrice,
    pnlUsd,
    pnlPctMargin,
  };
}

export function exportTradesCsv(trades: CopiedTrade[]): void {
  const headers = [
    'ID',
    'Symbol',
    'Market',
    'Source Politician',
    'Direction',
    'Entry Price',
    'Close Price',
    'Margin USD',
    'Leverage',
    'Position Size USD',
    'Status',
    'Realized PnL USD',
    'Opened At',
    'Closed At',
  ];

  const rows = trades.map((t) => [
    t.id,
    t.symbol,
    t.category,
    t.profileNameFa,
    t.direction,
    t.entryPrice,
    t.closePrice ?? '',
    t.marginUsd,
    t.leverage,
    t.positionSizeUsd,
    t.status,
    t.realizedPnlUsd ?? '',
    t.openedAt,
    t.closedAt ?? '',
  ]);

  const csvContent = [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `siasattrade-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
