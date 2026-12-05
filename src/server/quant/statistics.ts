import type { Candle, StatisticalMetrics } from '../../shared/types.js';

export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const v of values) sum += v;
  return sum / values.length;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export function variance(values: number[], sample = true): number {
  if (values.length < (sample ? 2 : 1)) return 0;
  const avg = mean(values);
  let sumSq = 0;
  for (const v of values) {
    const diff = v - avg;
    sumSq += diff * diff;
  }
  return sumSq / (sample ? values.length - 1 : values.length);
}

export function standardDeviation(values: number[], sample = true): number {
  return Math.sqrt(Math.max(0, variance(values, sample)));
}

export function covariance(xs: number[], ys: number[], sample = true): number {
  const n = Math.min(xs.length, ys.length);
  if (n < (sample ? 2 : 1)) return 0;
  const xSlice = xs.slice(xs.length - n);
  const ySlice = ys.slice(ys.length - n);
  const mx = mean(xSlice);
  const my = mean(ySlice);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += (xSlice[i] - mx) * (ySlice[i] - my);
  }
  return sum / (sample ? n - 1 : n);
}

export function pearsonCorrelation(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;
  const xSlice = xs.slice(xs.length - n);
  const ySlice = ys.slice(ys.length - n);
  const sx = standardDeviation(xSlice, true);
  const sy = standardDeviation(ySlice, true);
  if (sx === 0 || sy === 0) return 0;
  const cov = covariance(xSlice, ySlice, true);
  return Math.max(-1, Math.min(1, cov / (sx * sy)));
}

export function linearRegression(values: number[]): {
  slope: number;
  intercept: number;
  r2: number;
} {
  const n = values.length;
  if (n < 2) return { slope: 0, intercept: values[0] ?? 0, r2: 0 };

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return { slope: 0, intercept: sumY / n, r2: 0 };

  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;

  const avgY = sumY / n;
  let ssTot = 0;
  let ssRes = 0;
  for (let i = 0; i < n; i++) {
    const pred = slope * i + intercept;
    ssTot += (values[i] - avgY) ** 2;
    ssRes += (values[i] - pred) ** 2;
  }
  const r2 = ssTot === 0 ? 0 : Math.max(0, 1 - ssRes / ssTot);
  return { slope, intercept, r2 };
}

export function computeLogReturns(candles: Candle[]): number[] {
  const returns: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1].close;
    const curr = candles[i].close;
    if (prev > 0 && curr > 0) {
      returns.push(Math.log(curr / prev));
    }
  }
  return returns;
}

export function computeDistributionMoments(values: number[]): {
  skewness: number;
  kurtosis: number;
} {
  const n = values.length;
  if (n < 4) return { skewness: 0, kurtosis: 0 };
  const avg = mean(values);
  const sd = standardDeviation(values, true);
  if (sd === 0) return { skewness: 0, kurtosis: 0 };

  let m3 = 0;
  let m4 = 0;
  for (const v of values) {
    const z = (v - avg) / sd;
    m3 += z ** 3;
    m4 += z ** 4;
  }
  return {
    skewness: m3 / n,
    kurtosis: m4 / n - 3, // excess kurtosis
  };
}

export function computeParkinsonVolatility(candles: Candle[], periodsPerYear = 365 * 24): number {
  const valid = candles.filter((c) => c.high > 0 && c.low > 0 && c.high >= c.low);
  if (valid.length === 0) return 0;
  const factor = 1 / (4 * Math.LN2);
  let sum = 0;
  for (const c of valid) {
    const hl = Math.log(c.high / c.low);
    sum += hl * hl;
  }
  const dailyVar = (factor * sum) / valid.length;
  return Math.sqrt(Math.max(0, dailyVar * periodsPerYear));
}

export function analyzeStatistics(
  candles: Candle[],
  benchmarkCandles?: Candle[],
  periodsPerYear = 365 * 24,
): StatisticalMetrics {
  const returns = computeLogReturns(candles);
  const avg = mean(returns);
  const med = median(returns);
  const v = variance(returns, true);
  const sd = Math.sqrt(v);
  const annualizedVolatility = sd * Math.sqrt(periodsPerYear);
  const parkinsonVolatility = computeParkinsonVolatility(candles.slice(-50), periodsPerYear);
  const { skewness, kurtosis } = computeDistributionMoments(returns);

  const recentCloses = candles.slice(-50).map((c) => c.close);
  const { slope, r2 } = linearRegression(recentCloses);
  const latestReturn = returns[returns.length - 1] ?? 0;
  const latestZScore = sd > 0 ? (latestReturn - avg) / sd : 0;
  const anomalyDetected = Math.abs(latestZScore) >= 2.8;

  let correlationWithBenchmark: number | null = null;
  let covarianceWithBenchmark: number | null = null;
  if (benchmarkCandles && benchmarkCandles.length > 10) {
    const benchReturns = computeLogReturns(benchmarkCandles);
    if (benchReturns.length >= 10 && returns.length >= 10) {
      correlationWithBenchmark = Number(pearsonCorrelation(returns, benchReturns).toFixed(4));
      covarianceWithBenchmark = Number(covariance(returns, benchReturns).toFixed(8));
    }
  }

  return {
    sampleSize: returns.length,
    meanReturn: Number(avg.toFixed(6)),
    medianReturn: Number(med.toFixed(6)),
    variance: Number(v.toFixed(8)),
    stdDev: Number(sd.toFixed(6)),
    annualizedVolatility: Number(annualizedVolatility.toFixed(4)),
    parkinsonVolatility: Number(parkinsonVolatility.toFixed(4)),
    skewness: Number(skewness.toFixed(4)),
    kurtosis: Number(kurtosis.toFixed(4)),
    regressionSlope: Number(slope.toFixed(6)),
    regressionR2: Number(r2.toFixed(4)),
    latestZScore: Number(latestZScore.toFixed(3)),
    anomalyDetected,
    correlationWithBenchmark,
    covarianceWithBenchmark,
  };
}
