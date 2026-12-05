import type {
  Candle,
  DataStatus,
  ExpectancyBreakdown,
  QuantAnalysisResult,
  Timeframe,
} from '../../shared/types.js';
import {
  calculateADX,
  calculateATR,
  calculateBollingerBands,
  calculateEMA,
  calculateMACD,
  calculateMomentum,
  calculateRelativeVolume,
  calculateRSI,
  calculateSMA,
  calculateVWAP,
} from './indicators.js';
import { detectMarketRegime } from './regimes.js';
import { analyzeStatistics } from './statistics.js';

export const QUANT_ENGINE_VERSION = '2.1.0-ts';
export const MIN_CLOSED_CANDLES = 60;

const PERIODS_PER_YEAR: Record<Timeframe, number> = {
  '1m': 365 * 24 * 60,
  '5m': 365 * 24 * 12,
  '15m': 365 * 24 * 4,
  '30m': 365 * 24 * 2,
  '1h': 365 * 24,
  '4h': 365 * 6,
  '1d': 365,
  '1w': 52,
};

export function computeHistoricalExpectancy(
  closedCandles: Candle[],
  ema9: (number | null)[],
  ema21: (number | null)[],
  costBpsRoundTrip = 22, // spread + fee + slippage
): ExpectancyBreakdown {
  // Strictly causal forward-1-bar evaluation on historical EMA9>EMA21 states
  let wins = 0;
  let losses = 0;
  let winSum = 0;
  let lossSum = 0;

  for (let i = 22; i < closedCandles.length - 1; i++) {
    const f = ema9[i];
    const s = ema21[i];
    if (f === null || s === null) continue;
    const entry = closedCandles[i].close;
    const nextClose = closedCandles[i + 1].close;
    if (entry <= 0) continue;

    const dir = f > s ? 1 : f < s ? -1 : 0;
    if (dir === 0) continue;

    const rawReturnPct = dir * ((nextClose - entry) / entry) * 100;
    if (rawReturnPct > 0) {
      wins++;
      winSum += rawReturnPct;
    } else if (rawReturnPct < 0) {
      losses++;
      lossSum += Math.abs(rawReturnPct);
    }
  }

  const total = wins + losses;
  if (total === 0) {
    return {
      historicalWinRate: 0,
      estimatedProbability: 0,
      modelConfidence: 0,
      statisticalUncertainty: 1,
      avgWinPct: 0,
      avgLossPct: 0,
      estimatedCostsPct: costBpsRoundTrip / 100,
      netExpectancyPct: 0,
      sampleTrades: 0,
    };
  }

  const historicalWinRate = wins / total;
  // Bayesian shrinkage towards 0.50 prior to avoid small-sample overconfidence
  const priorWeight = 12;
  const estimatedProbability = (wins + priorWeight * 0.5) / (total + priorWeight);
  const stdError = Math.sqrt((estimatedProbability * (1 - estimatedProbability)) / total);
  const statisticalUncertainty = Math.min(1, 1.96 * stdError);
  const modelConfidence = Math.max(0, Math.min(1, 1 - statisticalUncertainty * 2));

  const avgWinPct = wins > 0 ? winSum / wins : 0;
  const avgLossPct = losses > 0 ? lossSum / losses : 0;
  const estimatedCostsPct = costBpsRoundTrip / 100;

  // E = (Pwin * AvgWin) - (Ploss * AvgLoss) - Costs
  const netExpectancyPct =
    estimatedProbability * avgWinPct -
    (1 - estimatedProbability) * avgLossPct -
    estimatedCostsPct;

  return {
    historicalWinRate: Number(historicalWinRate.toFixed(4)),
    estimatedProbability: Number(estimatedProbability.toFixed(4)),
    modelConfidence: Number(modelConfidence.toFixed(4)),
    statisticalUncertainty: Number(statisticalUncertainty.toFixed(4)),
    avgWinPct: Number(avgWinPct.toFixed(4)),
    avgLossPct: Number(avgLossPct.toFixed(4)),
    estimatedCostsPct: Number(estimatedCostsPct.toFixed(4)),
    netExpectancyPct: Number(netExpectancyPct.toFixed(4)),
    sampleTrades: total,
  };
}

export function runQuantAnalysis(params: {
  symbol: string;
  timeframe: Timeframe;
  candles: Candle[];
  dataSource: string;
  dataStatus: DataStatus;
  benchmarkCandles?: Candle[];
}): QuantAnalysisResult {
  const { symbol, timeframe, candles, dataSource, dataStatus, benchmarkCandles } = params;
  // Use strictly closed candles for causal quantitative calculations
  const closedCandles = candles.filter((c) => c.isClosed);

  if (closedCandles.length < MIN_CLOSED_CANDLES) {
    return {
      engineVersion: QUANT_ENGINE_VERSION,
      symbol,
      timeframe,
      analyzedAt: Date.now(),
      dataSource,
      dataStatus,
      insufficientData: true,
      insufficientReason: `Dados insuficientes: ${closedCandles.length} candles fechados (mínimo exigido: ${MIN_CLOSED_CANDLES}).`,
      closedCandleCount: closedCandles.length,
      referencePrice: candles[candles.length - 1]?.close ?? 0,
      indicators: {
        sma20: null,
        sma50: null,
        ema9: null,
        ema21: null,
        ema50: null,
        ema200: null,
        rsi14: null,
        macdLine: null,
        macdSignal: null,
        macdHistogram: null,
        atr14: null,
        adx14: null,
        plusDI: null,
        minusDI: null,
        bbUpper: null,
        bbMiddle: null,
        bbLower: null,
        bbBandwidth: null,
        vwap: null,
        momentum10: null,
        relativeVolume: null,
      },
      indicatorSeries: {
        time: [],
        ema9: [],
        ema21: [],
        sma20: [],
        bbUpper: [],
        bbMiddle: [],
        bbLower: [],
        vwap: [],
        rsi14: [],
        macdLine: [],
        macdSignal: [],
        macdHistogram: [],
        atr14: [],
        adx14: [],
      },
      statistics: analyzeStatistics(closedCandles),
      regime: {
        primaryRegime: 'CONSOLIDATION',
        secondaryFlags: [],
        trendStrength: 0,
        volatilityState: 'NORMAL',
        regimeShiftDetected: false,
        rationale: 'Amostra insuficiente para classificar regime.',
      },
      expectancy: {
        historicalWinRate: 0,
        estimatedProbability: 0,
        modelConfidence: 0,
        statisticalUncertainty: 1,
        avgWinPct: 0,
        avgLossPct: 0,
        estimatedCostsPct: 0.22,
        netExpectancyPct: 0,
        sampleTrades: 0,
      },
      parameters: { minClosedCandles: MIN_CLOSED_CANDLES },
    };
  }

  const closes = closedCandles.map((c) => c.close);
  const sma20 = calculateSMA(closes, 20);
  const sma50 = calculateSMA(closes, 50);
  const ema9 = calculateEMA(closes, 9);
  const ema21 = calculateEMA(closes, 21);
  const ema50 = calculateEMA(closes, 50);
  const ema200 = calculateEMA(closes, 200);
  const rsi14 = calculateRSI(closes, 14);
  const macd = calculateMACD(closes, 12, 26, 9);
  const atr14 = calculateATR(closedCandles, 14);
  const adxData = calculateADX(closedCandles, 14);
  const bb = calculateBollingerBands(closes, 20, 2);
  const vwap = calculateVWAP(closedCandles, 50);
  const momentum10 = calculateMomentum(closes, 10);
  const rvol = calculateRelativeVolume(closedCandles, 20);

  const lastIdx = closedCandles.length - 1;
  const indicators = {
    sma20: sma20[lastIdx],
    sma50: sma50[lastIdx],
    ema9: ema9[lastIdx],
    ema21: ema21[lastIdx],
    ema50: ema50[lastIdx],
    ema200: ema200[lastIdx],
    rsi14: rsi14[lastIdx],
    macdLine: macd.macdLine[lastIdx],
    macdSignal: macd.signalLine[lastIdx],
    macdHistogram: macd.histogram[lastIdx],
    atr14: atr14[lastIdx],
    adx14: adxData.adx[lastIdx],
    plusDI: adxData.plusDI[lastIdx],
    minusDI: adxData.minusDI[lastIdx],
    bbUpper: bb.upper[lastIdx],
    bbMiddle: bb.middle[lastIdx],
    bbLower: bb.lower[lastIdx],
    bbBandwidth: bb.bandwidth[lastIdx],
    vwap: vwap[lastIdx],
    momentum10: momentum10[lastIdx],
    relativeVolume: rvol[lastIdx],
  };

  const statistics = analyzeStatistics(
    closedCandles,
    benchmarkCandles?.filter((c) => c.isClosed),
    PERIODS_PER_YEAR[timeframe],
  );
  const regime = detectMarketRegime(closedCandles, indicators, atr14, bb.bandwidth);
  const expectancy = computeHistoricalExpectancy(closedCandles, ema9, ema21);

  return {
    engineVersion: QUANT_ENGINE_VERSION,
    symbol,
    timeframe,
    analyzedAt: Date.now(),
    dataSource,
    dataStatus,
    insufficientData: false,
    closedCandleCount: closedCandles.length,
    referencePrice: closedCandles[lastIdx].close,
    indicators,
    indicatorSeries: {
      time: closedCandles.map((c) => c.time),
      ema9,
      ema21,
      sma20,
      bbUpper: bb.upper,
      bbMiddle: bb.middle,
      bbLower: bb.lower,
      vwap,
      rsi14,
      macdLine: macd.macdLine,
      macdSignal: macd.signalLine,
      macdHistogram: macd.histogram,
      atr14,
      adx14: adxData.adx,
    },
    statistics,
    regime,
    expectancy,
    parameters: {
      smaFast: 20,
      smaSlow: 50,
      emaFast: 9,
      emaMid: 21,
      emaSlow: 50,
      rsiPeriod: 14,
      atrPeriod: 14,
      adxPeriod: 14,
      bbPeriod: 20,
      bbStdDev: 2,
      vwapWindow: 50,
    },
  };
}
