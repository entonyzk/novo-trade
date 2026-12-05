import type {
  Candle,
  MarketRegime,
  RegimeAssessment,
  TechnicalIndicatorsSnapshot,
} from '../../shared/types.js';

export function detectMarketRegime(
  closedCandles: Candle[],
  indicators: TechnicalIndicatorsSnapshot,
  atrSeries: (number | null)[],
  bbBandwidthSeries: (number | null)[],
): RegimeAssessment {
  const latest = closedCandles[closedCandles.length - 1];
  const prev = closedCandles[closedCandles.length - 2] ?? latest;
  const secondaryFlags: MarketRegime[] = [];

  const adx = indicators.adx14 ?? 0;
  const plusDI = indicators.plusDI ?? 0;
  const minusDI = indicators.minusDI ?? 0;
  const ema21 = indicators.ema21 ?? latest.close;
  const ema50 = indicators.ema50 ?? latest.close;
  const bbUpper = indicators.bbUpper;
  const bbLower = indicators.bbLower;
  const rvol = indicators.relativeVolume ?? 1;

  // Volatility comparison against trailing 40 bars
  const validBandwidth = bbBandwidthSeries.filter((v): v is number => v !== null).slice(-40);
  const currentBw = indicators.bbBandwidth ?? 0;
  const avgBw =
    validBandwidth.length > 0
      ? validBandwidth.reduce((a, b) => a + b, 0) / validBandwidth.length
      : currentBw;

  const validAtr = atrSeries.filter((v): v is number => v !== null).slice(-40);
  const currentAtr = indicators.atr14 ?? 0;
  const avgAtr =
    validAtr.length > 0 ? validAtr.reduce((a, b) => a + b, 0) / validAtr.length : currentAtr;

  let volatilityState: 'ELEVATED' | 'NORMAL' | 'COMPRESSED' = 'NORMAL';
  if (avgAtr > 0 && currentAtr > avgAtr * 1.35) {
    volatilityState = 'ELEVATED';
    secondaryFlags.push('HIGH_VOLATILITY');
  } else if (avgBw > 0 && currentBw < avgBw * 0.72) {
    volatilityState = 'COMPRESSED';
    secondaryFlags.push('LOW_VOLATILITY');
  }

  // Breakout & false breakout detection
  const recentHigh20 = Math.max(...closedCandles.slice(-21, -1).map((c) => c.high));
  const recentLow20 = Math.min(...closedCandles.slice(-21, -1).map((c) => c.low));
  const brokeUp = latest.close > recentHigh20;
  const brokeDown = latest.close < recentLow20;
  const wickedUpOnly = latest.high > recentHigh20 && latest.close <= recentHigh20;
  const wickedDownOnly = latest.low < recentLow20 && latest.close >= recentLow20;

  if ((brokeUp || brokeDown) && rvol >= 1.25) {
    secondaryFlags.push('BREAKOUT');
  } else if (wickedUpOnly || wickedDownOnly || ((brokeUp || brokeDown) && rvol < 0.9)) {
    secondaryFlags.push('FALSE_BREAKOUT_RISK');
  }

  // Regime shift detection (EMA21/50 cross or sudden volatility regime flip)
  const prevDist = prev.close - ema21;
  const currDist = latest.close - ema21;
  const regimeShiftDetected =
    (prevDist < 0 && currDist > 0 && adx > 18) ||
    (prevDist > 0 && currDist < 0 && adx > 18) ||
    (volatilityState === 'ELEVATED' && bbUpper !== null && bbLower !== null && (latest.close > bbUpper || latest.close < bbLower));

  if (regimeShiftDetected) {
    secondaryFlags.push('REGIME_SHIFT');
  }

  let primaryRegime: MarketRegime = 'CONSOLIDATION';
  if (secondaryFlags.includes('BREAKOUT') && adx >= 20) {
    primaryRegime = 'BREAKOUT';
  } else if (adx >= 23 && latest.close > ema21 && ema21 >= ema50 && plusDI > minusDI) {
    primaryRegime = 'UPTREND';
  } else if (adx >= 23 && latest.close < ema21 && ema21 <= ema50 && minusDI > plusDI) {
    primaryRegime = 'DOWNTREND';
  } else if (volatilityState === 'ELEVATED') {
    primaryRegime = 'HIGH_VOLATILITY';
  } else if (volatilityState === 'COMPRESSED') {
    primaryRegime = 'LOW_VOLATILITY';
  }

  const trendStrength = Number(Math.min(100, (adx / 50) * 100).toFixed(1));
  const rationale = `Regime ${primaryRegime} | ADX=${adx.toFixed(1)} (+DI=${plusDI.toFixed(1)}, -DI=${minusDI.toFixed(1)}) | Volatilidade=${volatilityState} | RVOL=${rvol.toFixed(2)}x`;

  return {
    primaryRegime,
    secondaryFlags,
    trendStrength,
    volatilityState,
    regimeShiftDetected,
    rationale,
  };
}
