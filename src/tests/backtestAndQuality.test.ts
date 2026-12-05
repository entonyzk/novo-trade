import { describe, expect, it } from 'vitest';
import type { Candle } from '../shared/types.js';
import { evaluateCandleQuality } from '../server/marketData/binanceAdapter.js';
import { runChronologicalBacktest } from '../server/strategy/backtester.js';

function buildSeries(count: number): Candle[] {
  const candles: Candle[] = [];
  let price = 100;
  const baseTime = 1_700_000_000;
  for (let i = 0; i < count; i++) {
    const delta = Math.sin(i * 0.25) * 2.2 + 0.12;
    const open = price;
    const close = Math.max(10, open + delta);
    candles.push({
      time: baseTime + i * 3600,
      open,
      high: Math.max(open, close) + 1.1,
      low: Math.max(5, Math.min(open, close) - 1.1),
      close,
      volume: 500 + (i % 10) * 50,
      isClosed: true,
    });
    price = close;
  }
  return candles;
}

describe('ZK Market Data Quality & Backtesting', () => {
  it('detects duplicates, gaps, and forming candles without inventing data', () => {
    const nowSec = 1_700_000_000;
    const sample: Candle[] = [
      { time: nowSec - 1800, open: 100, high: 102, low: 99, close: 101, volume: 10, isClosed: true },
      { time: nowSec - 1800, open: 100, high: 102, low: 99, close: 101, volume: 10, isClosed: true }, // duplicate
      // missing nowSec - 900 (gap)
      { time: nowSec, open: 101, high: 103, low: 100, close: 102, volume: 8, isClosed: false }, // forming
    ];

    const { cleaned, quality } = evaluateCandleQuality(sample, '15m', nowSec * 1000 + 5_000);
    expect(cleaned.length).toBe(2); // did NOT fabricate missing candle
    expect(quality.duplicateCount).toBe(1);
    expect(quality.gapCount).toBe(1);
    expect(quality.hasFormingCandle).toBe(true);
    expect(quality.isFresh).toBe(true);
  });

  it('executes chronological backtest with IS/OOS split, costs, and walk-forward windows', () => {
    const candles = buildSeries(240);
    const result = runChronologicalBacktest({
      candles,
      dataSource: 'Synthetic Unit Series',
      dataStatus: 'REAL_HISTORICAL',
      config: {
        symbol: 'BTCUSDT',
        timeframe: '1h',
        strategyType: 'EMA_CROSS',
        initialCapital: 10_000,
        commissionBps: 10,
        slippageBps: 5,
        spreadBps: 4,
        stopLossPct: 2,
        takeProfitPct: 4,
      },
    });

    expect(result.totalCandles).toBe(240);
    expect(result.equityCurve.some((p) => p.segment === 'IS')).toBe(true);
    expect(result.equityCurve.some((p) => p.segment === 'OOS')).toBe(true);
    expect(result.walkForwardWindows.length).toBeGreaterThan(0);
    for (const trade of result.trades) {
      expect(trade.exitTime).toBeGreaterThanOrEqual(trade.entryTime);
      expect(trade.costs).toBeGreaterThan(0);
    }
  });
});
