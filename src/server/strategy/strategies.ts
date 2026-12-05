import type { Candle, SignalDirection, StrategyType } from '../../shared/types.js';
import {
  calculateADX,
  calculateATR,
  calculateBollingerBands,
  calculateEMA,
  calculateMACD,
  calculateMomentum,
  calculateRelativeVolume,
  calculateRSI,
  calculateVWAP,
} from '../quant/indicators.js';

export interface StrategyParameters {
  fastPeriod?: number;
  slowPeriod?: number;
  rsiPeriod?: number;
}

export interface StrategySeriesResult {
  signals: SignalDirection[];
  atr: (number | null)[];
  label: string;
}

export const STRATEGY_CATALOG: {
  id: StrategyType;
  namePt: string;
  nameEn: string;
  descriptionPt: string;
  defaultFast: number;
  defaultSlow: number;
}[] = [
  { id: 'EMA_CROSS', namePt: 'Cruzamento de Médias (EMA)', nameEn: 'EMA Crossover', descriptionPt: 'Captura mudanças direcionais por cruzamento causal de EMA rápida e EMA lenta.', defaultFast: 9, defaultSlow: 21 },
  { id: 'RSI_TREND', namePt: 'RSI com Confirmação de Tendência', nameEn: 'RSI Trend Confirmation', descriptionPt: 'Busca pullbacks no RSI alinhados à tendência macro da EMA50.', defaultFast: 14, defaultSlow: 50 },
  { id: 'MACD_VOL', namePt: 'MACD com Filtro de Volatilidade', nameEn: 'MACD Volatility Filtered', descriptionPt: 'Opera expansão de histograma MACD somente com ATR acima da mediana.', defaultFast: 12, defaultSlow: 26 },
  { id: 'BREAKOUT', namePt: 'Rompimento de Canal (Donchian + Volume)', nameEn: 'Channel Breakout', descriptionPt: 'Detecta rompimento de máxima/mínima de N períodos com volume relativo elevado.', defaultFast: 20, defaultSlow: 20 },
  { id: 'VWAP_VOLUME', namePt: 'VWAP Institucional com Volume', nameEn: 'VWAP + Relative Volume', descriptionPt: 'Alinhamento de fechamento acima/abaixo do VWAP com confirmação de RVOL.', defaultFast: 20, defaultSlow: 50 },
  { id: 'MOMENTUM', namePt: 'Momentum Quantitativo', nameEn: 'Quantitative Momentum', descriptionPt: 'Taxa de variação direcional combinada com filtro de força ADX >= 20.', defaultFast: 10, defaultSlow: 20 },
  { id: 'MEAN_REVERSION', namePt: 'Reversão à Média (Bollinger + RSI)', nameEn: 'Mean Reversion', descriptionPt: 'Entradas contra extremos das Bandas de Bollinger em regimes sem tendência forte.', defaultFast: 20, defaultSlow: 14 },
  { id: 'TREND_FOLLOWING', namePt: 'Acompanhamento de Tendência (ADX + EMA)', nameEn: 'Trend Following', descriptionPt: 'Segue tendências estruturadas com ADX >= 25 e alinhamento DI+/DI-.', defaultFast: 21, defaultSlow: 50 },
];

export function evaluateStrategySeries(
  candles: Candle[],
  strategyType: StrategyType,
  params: StrategyParameters = {},
): StrategySeriesResult {
  const closes = candles.map((c) => c.close);
  const signals: SignalDirection[] = new Array(candles.length).fill('WAIT');
  const atr = calculateATR(candles, 14);

  const fast = Math.max(2, Math.min(100, params.fastPeriod ?? 9));
  const slow = Math.max(fast + 2, Math.min(200, params.slowPeriod ?? 21));
  const rsiPeriod = Math.max(5, Math.min(50, params.rsiPeriod ?? 14));

  switch (strategyType) {
    case 'EMA_CROSS': {
      const emaF = calculateEMA(closes, fast);
      const emaS = calculateEMA(closes, slow);
      for (let i = 1; i < candles.length; i++) {
        if (emaF[i] === null || emaS[i] === null || emaF[i - 1] === null || emaS[i - 1] === null) continue;
        if (emaF[i]! > emaS[i]! && emaF[i - 1]! <= emaS[i - 1]!) signals[i] = 'LONG';
        else if (emaF[i]! < emaS[i]! && emaF[i - 1]! >= emaS[i - 1]!) signals[i] = 'SHORT';
      }
      return { signals, atr, label: `EMA(${fast}/${slow})` };
    }

    case 'RSI_TREND': {
      const rsi = calculateRSI(closes, rsiPeriod);
      const ema50 = calculateEMA(closes, 50);
      for (let i = 1; i < candles.length; i++) {
        if (rsi[i] === null || rsi[i - 1] === null || ema50[i] === null) continue;
        if (closes[i] > ema50[i]! && rsi[i - 1]! < 42 && rsi[i]! >= 42) signals[i] = 'LONG';
        else if (closes[i] < ema50[i]! && rsi[i - 1]! > 58 && rsi[i]! <= 58) signals[i] = 'SHORT';
      }
      return { signals, atr, label: `RSI(${rsiPeriod}) + EMA50` };
    }

    case 'MACD_VOL': {
      const macd = calculateMACD(closes, 12, 26, 9);
      for (let i = 30; i < candles.length; i++) {
        const hist = macd.histogram[i];
        const prevHist = macd.histogram[i - 1];
        const curAtr = atr[i];
        if (hist === null || prevHist === null || curAtr === null) continue;
        const atrPct = (curAtr / closes[i]) * 100;
        if (atrPct < 0.15) continue; // Volatility filter
        if (prevHist <= 0 && hist > 0) signals[i] = 'LONG';
        else if (prevHist >= 0 && hist < 0) signals[i] = 'SHORT';
      }
      return { signals, atr, label: 'MACD(12,26,9) + ATR Filter' };
    }

    case 'BREAKOUT': {
      const lookback = Math.max(10, fast);
      const rvol = calculateRelativeVolume(candles, 20);
      for (let i = lookback; i < candles.length; i++) {
        const window = candles.slice(i - lookback, i);
        const hi = Math.max(...window.map((c) => c.high));
        const lo = Math.min(...window.map((c) => c.low));
        const rv = rvol[i] ?? 1;
        if (rv < 1.15) continue;
        if (closes[i] > hi) signals[i] = 'LONG';
        else if (closes[i] < lo) signals[i] = 'SHORT';
      }
      return { signals, atr, label: `Breakout(${lookback}) + RVOL` };
    }

    case 'VWAP_VOLUME': {
      const vwap = calculateVWAP(candles, 50);
      const rvol = calculateRelativeVolume(candles, 20);
      for (let i = 21; i < candles.length; i++) {
        const vw = vwap[i];
        const prevVw = vwap[i - 1];
        const rv = rvol[i] ?? 1;
        if (vw === null || prevVw === null || rv < 1.1) continue;
        if (closes[i - 1] <= prevVw && closes[i] > vw) signals[i] = 'LONG';
        else if (closes[i - 1] >= prevVw && closes[i] < vw) signals[i] = 'SHORT';
      }
      return { signals, atr, label: 'VWAP(50) + RVOL' };
    }

    case 'MOMENTUM': {
      const mom = calculateMomentum(closes, fast);
      const adx = calculateADX(candles, 14);
      for (let i = 30; i < candles.length; i++) {
        const m = mom[i];
        const prevM = mom[i - 1];
        const a = adx.adx[i];
        if (m === null || prevM === null || a === null || a < 20) continue;
        if (prevM <= 0.25 && m > 0.25) signals[i] = 'LONG';
        else if (prevM >= -0.25 && m < -0.25) signals[i] = 'SHORT';
      }
      return { signals, atr, label: `Momentum(${fast}) + ADX` };
    }

    case 'MEAN_REVERSION': {
      const bb = calculateBollingerBands(closes, 20, 2);
      const rsi = calculateRSI(closes, rsiPeriod);
      const adx = calculateADX(candles, 14);
      for (let i = 30; i < candles.length; i++) {
        const up = bb.upper[i];
        const lo = bb.lower[i];
        const r = rsi[i];
        const a = adx.adx[i];
        if (up === null || lo === null || r === null) continue;
        if (a !== null && a > 32) continue; // Avoid fighting extreme trends
        if (closes[i] < lo && r < 33) signals[i] = 'LONG';
        else if (closes[i] > up && r > 67) signals[i] = 'SHORT';
      }
      return { signals, atr, label: `MeanReversion(BB20, RSI${rsiPeriod})` };
    }

    case 'TREND_FOLLOWING': {
      const ema21 = calculateEMA(closes, 21);
      const ema50 = calculateEMA(closes, 50);
      const adx = calculateADX(candles, 14);
      for (let i = 50; i < candles.length; i++) {
        const e21 = ema21[i];
        const e50 = ema50[i];
        const a = adx.adx[i];
        const pdi = adx.plusDI[i];
        const mdi = adx.minusDI[i];
        if (e21 === null || e50 === null || a === null || pdi === null || mdi === null) continue;
        if (a < 23) continue;
        if (closes[i] > e21 && e21 > e50 && pdi > mdi) signals[i] = 'LONG';
        else if (closes[i] < e21 && e21 < e50 && mdi > pdi) signals[i] = 'SHORT';
      }
      return { signals, atr, label: 'TrendFollowing(EMA21/50 + ADX)' };
    }
  }
}
