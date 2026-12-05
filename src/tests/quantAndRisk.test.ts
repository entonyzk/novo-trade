import { describe, expect, it } from 'vitest';
import type { Candle, RiskConfig } from '../shared/types.js';
import {
  covariance,
  linearRegression,
  mean,
  median,
  pearsonCorrelation,
  standardDeviation,
  variance,
} from '../server/quant/statistics.js';
import {
  calculateADX,
  calculateATR,
  calculateBollingerBands,
  calculateEMA,
  calculateMACD,
  calculateRSI,
  calculateSMA,
  calculateVWAP,
} from '../server/quant/indicators.js';
import { MIN_CLOSED_CANDLES, runQuantAnalysis } from '../server/quant/engine.js';
import { evaluateRiskShield } from '../server/risk/riskShield.js';

function makeCandles(count: number, startPrice = 100, trendStep = 0.5): Candle[] {
  const out: Candle[] = [];
  let price = startPrice;
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i * 0.4) * 1.2;
    const open = price;
    const close = Math.max(1, open + trendStep + wave);
    const high = Math.max(open, close) + 0.8;
    const low = Math.max(0.5, Math.min(open, close) - 0.8);
    out.push({
      time: 1_700_000_000 + i * 900,
      open,
      high,
      low,
      close,
      volume: 100 + (i % 7) * 15,
      isClosed: true,
    });
    price = close;
  }
  return out;
}

describe('ZK Quant Engine — Statistics & Indicators', () => {
  it('computes descriptive statistics accurately', () => {
    const nums = [2, 4, 4, 4, 5, 5, 7, 9];
    expect(mean(nums)).toBe(5);
    expect(median(nums)).toBe(4.5);
    expect(variance(nums, false)).toBe(4);
    expect(standardDeviation(nums, false)).toBe(2);
    expect(pearsonCorrelation([1, 2, 3, 4], [2, 4, 6, 8])).toBeCloseTo(1, 6);
    expect(pearsonCorrelation([1, 2, 3, 4], [8, 6, 4, 2])).toBeCloseTo(-1, 6);
    expect(covariance([1, 2, 3], [2, 4, 6], true)).toBe(2);

    const reg = linearRegression([10, 12, 14, 16, 18]);
    expect(reg.slope).toBeCloseTo(2, 6);
    expect(reg.intercept).toBeCloseTo(10, 6);
    expect(reg.r2).toBeCloseTo(1, 6);
  });

  it('computes SMA, EMA, RSI, MACD, ATR, ADX, Bollinger Bands, and VWAP without future leakage', () => {
    const candles = makeCandles(140, 100, 0.35);
    const closes = candles.map((c) => c.close);

    const sma20 = calculateSMA(closes, 20);
    const ema21 = calculateEMA(closes, 21);
    const rsi14 = calculateRSI(closes, 14);
    const macd = calculateMACD(closes, 12, 26, 9);
    const atr = calculateATR(candles, 14);
    const adx = calculateADX(candles, 14);
    const bb = calculateBollingerBands(closes, 20, 2);
    const vwap = calculateVWAP(candles, 50);

    expect(sma20[18]).toBeNull();
    expect(sma20[19]).not.toBeNull();
    expect(ema21[20]).not.toBeNull();
    expect(rsi14[140 - 1]).toBeGreaterThan(0);
    expect(rsi14[140 - 1]).toBeLessThanOrEqual(100);
    expect(macd.histogram[139]).not.toBeNull();
    expect(atr[139]).toBeGreaterThan(0);
    expect(adx.adx[139]).not.toBeNull();
    expect(bb.upper[139]!).toBeGreaterThan(bb.middle[139]!);
    expect(bb.lower[139]!).toBeLessThan(bb.middle[139]!);
    expect(vwap[139]).toBeGreaterThan(0);

    // Causal check: changing last bar must NOT alter earlier indicators
    const mutated = candles.map((c, idx) => (idx === 139 ? { ...c, close: c.close * 2 } : c));
    const rsiMutated = calculateRSI(mutated.map((c) => c.close), 14);
    expect(rsiMutated[120]).toBe(rsi14[120]);
  });

  it('refuses analysis when closed candles are below minimum threshold', () => {
    const tooFew = makeCandles(MIN_CLOSED_CANDLES - 5);
    const result = runQuantAnalysis({
      symbol: 'BTCUSDT',
      timeframe: '15m',
      candles: tooFew,
      dataSource: 'Test',
      dataStatus: 'REAL_HISTORICAL',
    });
    expect(result.insufficientData).toBe(true);
    expect(result.indicators.rsi14).toBeNull();
  });
});

describe('ZK Risk Shield — Sizing & Hard Blocks', () => {
  const baseConfig: RiskConfig = {
    riskPerTradePct: 1,
    maxDailyLossPct: 3,
    maxWeeklyLossPct: 7,
    maxDrawdownPct: 12,
    maxDailyTrades: 10,
    maxConsecutiveLosses: 3,
    maxMarketExposurePct: 40,
    maxOpenPositions: 4,
    maxLeverage: 2,
    killSwitchActive: false,
  };

  it('approves valid trade and sizes position respecting risk budget and leverage cap', () => {
    const res = evaluateRiskShield({
      capital: 10_000,
      symbol: 'BTCUSDT',
      side: 'LONG',
      entryPrice: 50_000,
      stopLoss: 49_000,
      takeProfit: 52_500,
      currentDailyLossPct: 0,
      currentWeeklyLossPct: 0,
      currentDrawdownPct: 0,
      dailyTradesCount: 1,
      consecutiveLosses: 0,
      openPositionsCount: 0,
      currentExposurePct: 0,
      spreadBps: 2,
      dataIsFresh: true,
      connectionHealthy: true,
      riskConfig: baseConfig,
    });

    expect(res.approved).toBe(true);
    expect(res.recommendedQty).toBeGreaterThan(0);
    expect(res.maxLossAmount).toBeLessThanOrEqual(100.05);
    expect(res.effectiveLeverage).toBeLessThanOrEqual(baseConfig.maxLeverage);
  });

  it('blocks trades when kill switch is active, stop loss is invalid, or data is stale', () => {
    const killBlocked = evaluateRiskShield({
      capital: 10_000,
      symbol: 'BTCUSDT',
      side: 'LONG',
      entryPrice: 50_000,
      stopLoss: 49_000,
      currentDailyLossPct: 0,
      currentWeeklyLossPct: 0,
      currentDrawdownPct: 0,
      dailyTradesCount: 0,
      consecutiveLosses: 0,
      openPositionsCount: 0,
      currentExposurePct: 0,
      spreadBps: 2,
      dataIsFresh: true,
      connectionHealthy: true,
      riskConfig: { ...baseConfig, killSwitchActive: true },
    });
    expect(killBlocked.approved).toBe(false);
    expect(killBlocked.reasons.some((r) => r.includes('Kill Switch'))).toBe(true);

    const badStop = evaluateRiskShield({
      capital: 10_000,
      symbol: 'BTCUSDT',
      side: 'LONG',
      entryPrice: 50_000,
      stopLoss: 51_000, // wrong side for LONG
      currentDailyLossPct: 0,
      currentWeeklyLossPct: 0,
      currentDrawdownPct: 0,
      dailyTradesCount: 0,
      consecutiveLosses: 0,
      openPositionsCount: 0,
      currentExposurePct: 0,
      spreadBps: 2,
      dataIsFresh: false,
      connectionHealthy: true,
      riskConfig: baseConfig,
    });
    expect(badStop.approved).toBe(false);
    expect(badStop.reasons.length).toBeGreaterThanOrEqual(2);
  });
});
