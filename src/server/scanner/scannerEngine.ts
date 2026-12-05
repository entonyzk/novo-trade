import crypto from 'node:crypto';
import type {
  MarketCategory,
  ScannerOpportunity,
  SignalDirection,
  StrategyType,
  Timeframe,
} from '../../shared/types.js';
import { CRYPTO_ASSETS } from '../marketData/binanceAdapter.js';
import { getMarketCandles, MULTI_MARKET_CATALOG } from '../marketData/adapters.js';
import { runQuantAnalysis } from '../quant/engine.js';
import { evaluateStrategySeries } from '../strategy/strategies.js';

export interface ScannerFilterOptions {
  market?: MarketCategory;
  timeframe: Timeframe;
  strategyType?: StrategyType;
  minVolume24h?: number;
}

export async function runMultiMarketScanner(
  filters: ScannerFilterOptions,
): Promise<{
  opportunities: ScannerOpportunity[];
  scannedCount: number;
  unavailableCount: number;
  scannedAt: number;
}> {
  const candidates = MULTI_MARKET_CATALOG.filter((asset) => {
    if (filters.market && asset.market !== filters.market) return false;
    return true;
  });

  const liveAssets = candidates.filter((a) => a.provider === 'BINANCE').slice(0, 8);
  const unavailableAssets = candidates.filter((a) => a.provider !== 'BINANCE');
  const strategy: StrategyType = filters.strategyType ?? 'EMA_CROSS';

  const opportunities: ScannerOpportunity[] = [];

  // Fetch BTCUSDT as benchmark once if needed
  const btcRes = await getMarketCandles('BTCUSDT', filters.timeframe, 150);

  await Promise.all(
    liveAssets.map(async (asset) => {
      const candleRes = await getMarketCandles(asset.symbol, filters.timeframe, 150);
      if (candleRes.dataStatus === 'UNAVAILABLE' || candleRes.candles.length < 65) {
        return;
      }

      const closedCandles = candleRes.candles.filter((c) => c.isClosed);
      const quant = runQuantAnalysis({
        symbol: asset.symbol,
        timeframe: filters.timeframe,
        candles: candleRes.candles,
        dataSource: `${candleRes.provider} Public API`,
        dataStatus: candleRes.dataStatus,
        benchmarkCandles: asset.symbol === 'BTCUSDT' ? undefined : btcRes.candles,
      });

      if (quant.insufficientData) return;

      const stratEval = evaluateStrategySeries(closedCandles, strategy);
      const stratSignal = stratEval.signals[stratEval.signals.length - 1] ?? 'WAIT';

      // Quantitative consensus check across trend, momentum, and regime
      const emaBull = (quant.indicators.ema9 ?? 0) > (quant.indicators.ema21 ?? 0);
      const emaBear = (quant.indicators.ema9 ?? 0) < (quant.indicators.ema21 ?? 0);
      const rsi = quant.indicators.rsi14 ?? 50;
      const macdHist = quant.indicators.macdHistogram ?? 0;
      const atr = quant.indicators.atr14 ?? quant.referencePrice * 0.01;
      const rvol = quant.indicators.relativeVolume ?? 1;

      let bullVotes = 0;
      let bearVotes = 0;
      if (emaBull) bullVotes++;
      if (emaBear) bearVotes++;
      if (macdHist > 0) bullVotes++;
      if (macdHist < 0) bearVotes++;
      if (rsi > 52 && rsi < 74) bullVotes++;
      if (rsi < 48 && rsi > 26) bearVotes++;
      if (stratSignal === 'LONG') bullVotes += 2;
      if (stratSignal === 'SHORT') bearVotes += 2;

      let direction: SignalDirection = 'WAIT';
      const dataHealthy = candleRes.quality.isFresh && candleRes.quality.connectionOk;
      const regimeAdverse = quant.regime.primaryRegime === 'CONSOLIDATION' && rvol < 0.85;

      if (dataHealthy && !regimeAdverse) {
        if (bullVotes >= 3 && bearVotes === 0) direction = 'LONG';
        else if (bearVotes >= 3 && bullVotes === 0) direction = 'SHORT';
        else if (bullVotes >= 4 && bullVotes - bearVotes >= 2) direction = 'LONG';
        else if (bearVotes >= 4 && bearVotes - bullVotes >= 2) direction = 'SHORT';
      }

      const refPrice = quant.referencePrice;
      const slDist = Math.max(atr * 1.5, refPrice * 0.005);
      const tpDist = slDist * 2.1;

      const stopLoss =
        direction === 'SHORT' ? refPrice + slDist : refPrice - slDist;
      const takeProfit =
        direction === 'SHORT' ? refPrice - tpDist : refPrice + tpDist;
      const riskRewardRatio = slDist > 0 ? Number((tpDist / slDist).toFixed(2)) : 0;

      // Quantitative alignment score (NOT probability of profit)
      let qualityScore = 35;
      if (dataHealthy) qualityScore += 15;
      if (Math.abs(bullVotes - bearVotes) >= 2) qualityScore += 20;
      if ((quant.indicators.adx14 ?? 0) >= 22) qualityScore += 15;
      if (rvol >= 1.1) qualityScore += 10;
      if (quant.expectancy.netExpectancyPct > 0) qualityScore += 5;
      if (direction === 'WAIT') qualityScore = Math.min(qualityScore, 55);

      const rationaleParts: string[] = [];
      if (!dataHealthy) rationaleParts.push('Dados com atraso ou falha de integridade -> recomendado WAIT.');
      if (regimeAdverse) rationaleParts.push('Consolidação com baixo volume relativo -> aguardar confirmação.');
      if (direction === 'LONG') {
        rationaleParts.push(`Convergência quantitativa altista (${bullVotes} fatores) em regime ${quant.regime.primaryRegime}.`);
      } else if (direction === 'SHORT') {
        rationaleParts.push(`Convergência quantitativa baixista (${bearVotes} fatores) em regime ${quant.regime.primaryRegime}.`);
      } else {
        rationaleParts.push('Modelos divergentes ou relação risco/retorno insuficiente -> manter postura WAIT.');
      }

      opportunities.push({
        id: crypto.randomUUID(),
        symbol: asset.symbol,
        market: asset.market,
        provider: asset.provider,
        timestamp: Date.now(),
        timeframe: filters.timeframe,
        direction,
        referencePrice: Number(refPrice.toFixed(4)),
        estimatedEntry: Number(refPrice.toFixed(4)),
        stopLoss: Number(stopLoss.toFixed(4)),
        takeProfit: Number(takeProfit.toFixed(4)),
        riskRewardRatio,
        mathematicalExpectancy: quant.expectancy.netExpectancyPct,
        qualityScore: Math.min(100, Math.max(0, qualityScore)),
        responsibleModel: `ZK Quant ${quant.engineVersion} · ${stratEval.label}`,
        strategyType: strategy,
        regime: quant.regime.primaryRegime,
        rationale: rationaleParts.join(' '),
        dataSource: `${candleRes.provider} (${candleRes.candles.length} candles)`,
        dataStatus: candleRes.dataStatus,
        isClosedCandleBased: true,
      });
    }),
  );

  opportunities.sort((a, b) => b.qualityScore - a.qualityScore);

  return {
    opportunities,
    scannedCount: CRYPTO_ASSETS.filter((a) => !filters.market || a.market === filters.market).length,
    unavailableCount: unavailableAssets.length,
    scannedAt: Date.now(),
  };
}
