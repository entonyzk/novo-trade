import type {
  BacktestConfig,
  BacktestMetrics,
  BacktestResult,
  BacktestTrade,
  Candle,
  DataStatus,
} from '../../shared/types.js';
import { mean, standardDeviation } from '../quant/statistics.js';
import { evaluateStrategySeries } from './strategies.js';

function computeMetricsFromTrades(trades: BacktestTrade[], initialCapital: number): BacktestMetrics {
  if (trades.length === 0) {
    return {
      netProfit: 0,
      netProfitPct: 0,
      grossProfit: 0,
      grossLoss: 0,
      winRate: 0,
      profitFactor: 0,
      expectancy: 0,
      sharpeRatio: 0,
      sortinoRatio: 0,
      maxDrawdown: 0,
      maxDrawdownPct: 0,
      avgWin: 0,
      avgLoss: 0,
      totalTrades: 0,
    };
  }

  let grossProfit = 0;
  let grossLoss = 0;
  let wins = 0;
  let losses = 0;
  let equity = initialCapital;
  let peak = initialCapital;
  let maxDrawdown = 0;
  let maxDrawdownPct = 0;
  const returns: number[] = [];

  for (const t of trades) {
    if (t.netPnl > 0) {
      wins++;
      grossProfit += t.netPnl;
    } else if (t.netPnl < 0) {
      losses++;
      grossLoss += Math.abs(t.netPnl);
    }
    const prevEq = equity;
    equity += t.netPnl;
    returns.push(prevEq > 0 ? t.netPnl / prevEq : 0);
    if (equity > peak) peak = equity;
    const dd = peak - equity;
    const ddPct = peak > 0 ? (dd / peak) * 100 : 0;
    if (dd > maxDrawdown) maxDrawdown = dd;
    if (ddPct > maxDrawdownPct) maxDrawdownPct = ddPct;
  }

  const netProfit = equity - initialCapital;
  const netProfitPct = initialCapital > 0 ? (netProfit / initialCapital) * 100 : 0;
  const winRate = (wins / trades.length) * 100;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 99 : 0;
  const avgWin = wins > 0 ? grossProfit / wins : 0;
  const avgLoss = losses > 0 ? grossLoss / losses : 0;
  const expectancy = (wins / trades.length) * avgWin - (losses / trades.length) * avgLoss;

  const avgRet = mean(returns);
  const sdRet = standardDeviation(returns, true);
  const downsideRets = returns.filter((r) => r < 0);
  const downsideSd = downsideRets.length > 1 ? standardDeviation(downsideRets, true) : sdRet;

  const scale = Math.sqrt(Math.max(1, trades.length));
  const sharpeRatio = sdRet > 0 ? (avgRet / sdRet) * scale : 0;
  const sortinoRatio = downsideSd > 0 ? (avgRet / downsideSd) * scale : 0;

  return {
    netProfit: Number(netProfit.toFixed(2)),
    netProfitPct: Number(netProfitPct.toFixed(2)),
    grossProfit: Number(grossProfit.toFixed(2)),
    grossLoss: Number(grossLoss.toFixed(2)),
    winRate: Number(winRate.toFixed(2)),
    profitFactor: Number(profitFactor.toFixed(2)),
    expectancy: Number(expectancy.toFixed(2)),
    sharpeRatio: Number(sharpeRatio.toFixed(2)),
    sortinoRatio: Number(sortinoRatio.toFixed(2)),
    maxDrawdown: Number(maxDrawdown.toFixed(2)),
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    avgWin: Number(avgWin.toFixed(2)),
    avgLoss: Number(avgLoss.toFixed(2)),
    totalTrades: trades.length,
  };
}

function simulateSegment(
  candles: Candle[],
  config: BacktestConfig,
  segment: 'IS' | 'OOS',
  startingEquity: number,
): {
  trades: BacktestTrade[];
  equityPoints: { time: number; equity: number; drawdownPct: number; segment: 'IS' | 'OOS' }[];
} {
  const { signals } = evaluateStrategySeries(candles, config.strategyType, {
    fastPeriod: config.fastPeriod,
    slowPeriod: config.slowPeriod,
    rsiPeriod: config.rsiPeriod,
  });

  const latency = Math.max(0, Math.min(3, config.latencyBars ?? 0));
  const costRatePerSide = (config.commissionBps + config.slippageBps + config.spreadBps / 2) / 10_000;

  let equity = startingEquity;
  let peak = startingEquity;
  const trades: BacktestTrade[] = [];
  const equityPoints: { time: number; equity: number; drawdownPct: number; segment: 'IS' | 'OOS' }[] = [];

  let openPos: {
    side: 'LONG' | 'SHORT';
    entryPrice: number;
    entryTime: number;
    qty: number;
    stopLoss: number;
    takeProfit: number;
    entryCost: number;
  } | null = null;

  for (let i = 0; i < candles.length; i++) {
    const bar = candles[i];

    // 1. Check stop-loss / take-profit on open position first (worst-case conservative order)
    if (openPos) {
      let exitPrice: number | null = null;
      let exitReason: BacktestTrade['exitReason'] | null = null;

      if (openPos.side === 'LONG') {
        if (bar.low <= openPos.stopLoss) {
          exitPrice = openPos.stopLoss * (1 - config.slippageBps / 10_000);
          exitReason = 'STOP_LOSS';
        } else if (bar.high >= openPos.takeProfit) {
          exitPrice = openPos.takeProfit * (1 - config.slippageBps / 10_000);
          exitReason = 'TAKE_PROFIT';
        }
      } else {
        if (bar.high >= openPos.stopLoss) {
          exitPrice = openPos.stopLoss * (1 + config.slippageBps / 10_000);
          exitReason = 'STOP_LOSS';
        } else if (bar.low <= openPos.takeProfit) {
          exitPrice = openPos.takeProfit * (1 + config.slippageBps / 10_000);
          exitReason = 'TAKE_PROFIT';
        }
      }

      if (exitPrice !== null && exitReason !== null) {
        const exitCost = openPos.qty * exitPrice * costRatePerSide;
        const grossPnl =
          openPos.side === 'LONG'
            ? (exitPrice - openPos.entryPrice) * openPos.qty
            : (openPos.entryPrice - exitPrice) * openPos.qty;
        const totalCosts = openPos.entryCost + exitCost;
        const netPnl = grossPnl - totalCosts;
        equity = Math.max(0, equity + netPnl);

        trades.push({
          entryTime: openPos.entryTime,
          exitTime: bar.time,
          side: openPos.side,
          entryPrice: Number(openPos.entryPrice.toFixed(4)),
          exitPrice: Number(exitPrice.toFixed(4)),
          qty: Number(openPos.qty.toFixed(6)),
          grossPnl: Number(grossPnl.toFixed(2)),
          costs: Number(totalCosts.toFixed(2)),
          netPnl: Number(netPnl.toFixed(2)),
          returnPct: Number(((netPnl / Math.max(1, openPos.qty * openPos.entryPrice)) * 100).toFixed(2)),
          exitReason,
        });
        openPos = null;
      }
    }

    // 2. Signal generated at bar (i - 1 - latency) executes at bar i OPEN (zero look-ahead bias)
    const signalIdx = i - 1 - latency;
    const signal = signalIdx >= 0 ? signals[signalIdx] : 'WAIT';

    if (signal !== 'WAIT') {
      if (openPos && openPos.side !== signal) {
        const exitPrice =
          openPos.side === 'LONG'
            ? bar.open * (1 - costRatePerSide)
            : bar.open * (1 + costRatePerSide);
        const exitCost = openPos.qty * bar.open * costRatePerSide;
        const grossPnl =
          openPos.side === 'LONG'
            ? (exitPrice - openPos.entryPrice) * openPos.qty
            : (openPos.entryPrice - exitPrice) * openPos.qty;
        const totalCosts = openPos.entryCost + exitCost;
        const netPnl = grossPnl - totalCosts;
        equity = Math.max(0, equity + netPnl);

        trades.push({
          entryTime: openPos.entryTime,
          exitTime: bar.time,
          side: openPos.side,
          entryPrice: Number(openPos.entryPrice.toFixed(4)),
          exitPrice: Number(exitPrice.toFixed(4)),
          qty: Number(openPos.qty.toFixed(6)),
          grossPnl: Number(grossPnl.toFixed(2)),
          costs: Number(totalCosts.toFixed(2)),
          netPnl: Number(netPnl.toFixed(2)),
          returnPct: Number(((netPnl / Math.max(1, openPos.qty * openPos.entryPrice)) * 100).toFixed(2)),
          exitReason: 'SIGNAL_REVERSE',
        });
        openPos = null;
      }

      if (!openPos && equity > 50 && bar.open > 0) {
        const notional = equity * 0.25; // Conservative 25% allocation per simulated signal
        const fillPrice: number =
          signal === 'LONG'
            ? bar.open * (1 + costRatePerSide)
            : bar.open * (1 - costRatePerSide);
        const qty = notional / fillPrice;
        const entryCost = notional * costRatePerSide;

        const slDist = config.stopLossPct / 100;
        const tpDist = config.takeProfitPct / 100;

        openPos = {
          side: signal,
          entryPrice: fillPrice,
          entryTime: bar.time,
          qty,
          stopLoss: signal === 'LONG' ? fillPrice * (1 - slDist) : fillPrice * (1 + slDist),
          takeProfit: signal === 'LONG' ? fillPrice * (1 + tpDist) : fillPrice * (1 - tpDist),
          entryCost,
        };
      }
    }

    if (equity > peak) peak = equity;
    const ddPct = peak > 0 ? ((peak - equity) / peak) * 100 : 0;
    equityPoints.push({
      time: bar.time,
      equity: Number(equity.toFixed(2)),
      drawdownPct: Number(ddPct.toFixed(2)),
      segment,
    });
  }

  // Close remaining open position at final close
  if (openPos && candles.length > 0) {
    const lastBar = candles[candles.length - 1];
    const exitPrice = lastBar.close;
    const exitCost = openPos.qty * exitPrice * costRatePerSide;
    const grossPnl =
      openPos.side === 'LONG'
        ? (exitPrice - openPos.entryPrice) * openPos.qty
        : (openPos.entryPrice - exitPrice) * openPos.qty;
    const totalCosts = openPos.entryCost + exitCost;
    const netPnl = grossPnl - totalCosts;
    equity = Math.max(0, equity + netPnl);

    trades.push({
      entryTime: openPos.entryTime,
      exitTime: lastBar.time,
      side: openPos.side,
      entryPrice: Number(openPos.entryPrice.toFixed(4)),
      exitPrice: Number(exitPrice.toFixed(4)),
      qty: Number(openPos.qty.toFixed(6)),
      grossPnl: Number(grossPnl.toFixed(2)),
      costs: Number(totalCosts.toFixed(2)),
      netPnl: Number(netPnl.toFixed(2)),
      returnPct: Number(((netPnl / Math.max(1, openPos.qty * openPos.entryPrice)) * 100).toFixed(2)),
      exitReason: 'END_OF_SERIES',
    });
  }

  return { trades, equityPoints };
}

export function runChronologicalBacktest(params: {
  candles: Candle[];
  config: BacktestConfig;
  dataSource: string;
  dataStatus: DataStatus;
}): BacktestResult {
  const closedCandles = params.candles.filter((c) => c.isClosed);
  if (closedCandles.length < 120) {
    throw new Error(
      `Backtest exige pelo menos 120 candles fechados para divisão In-Sample / Out-of-Sample (recebidos: ${closedCandles.length}).`,
    );
  }

  const splitIdx = Math.floor(closedCandles.length * 0.7);
  const inSampleCandles = closedCandles.slice(0, splitIdx);
  const outSampleCandles = closedCandles.slice(splitIdx);

  const isSim = simulateSegment(inSampleCandles, params.config, 'IS', params.config.initialCapital);
  const isEndEquity = isSim.equityPoints[isSim.equityPoints.length - 1]?.equity ?? params.config.initialCapital;
  const oosSim = simulateSegment(outSampleCandles, params.config, 'OOS', isEndEquity);

  const inSampleMetrics = computeMetricsFromTrades(isSim.trades, params.config.initialCapital);
  const outOfSampleMetrics = computeMetricsFromTrades(oosSim.trades, isEndEquity);

  // Rolling 3-window Walk-Forward Validation
  const walkForwardWindows: BacktestResult['walkForwardWindows'] = [];
  const windowSize = Math.floor(closedCandles.length / 3);
  for (let w = 0; w < 3; w++) {
    const slice = closedCandles.slice(w * windowSize, Math.min(closedCandles.length, (w + 1) * windowSize));
    if (slice.length < 60) continue;
    const mid = Math.floor(slice.length * 0.65);
    const trainRes = simulateSegment(slice.slice(0, mid), params.config, 'IS', params.config.initialCapital);
    const testRes = simulateSegment(slice.slice(mid), params.config, 'OOS', params.config.initialCapital);
    const trainM = computeMetricsFromTrades(trainRes.trades, params.config.initialCapital);
    const testM = computeMetricsFromTrades(testRes.trades, params.config.initialCapital);
    walkForwardWindows.push({
      windowIndex: w + 1,
      trainNetProfitPct: trainM.netProfitPct,
      testNetProfitPct: testM.netProfitPct,
      testTrades: testM.totalTrades,
      testWinRate: testM.winRate,
    });
  }

  const validationNotes: string[] = [];
  const hasEnoughOosTrades = outOfSampleMetrics.totalTrades >= 5;
  const positiveOos = outOfSampleMetrics.netProfit > 0 && outOfSampleMetrics.profitFactor >= 1.05;
  const acceptableDd = outOfSampleMetrics.maxDrawdownPct <= 25;

  if (!hasEnoughOosTrades) {
    validationNotes.push(`Amostra fora da amostra insuficiente (${outOfSampleMetrics.totalTrades} trades; mínimo 5).`);
  }
  if (!positiveOos) {
    validationNotes.push('Desempenho fora da amostra (OOS) não confirmou lucro líquido consistente após custos.');
  }
  if (!acceptableDd) {
    validationNotes.push(`Drawdown máximo OOS (${outOfSampleMetrics.maxDrawdownPct}%) excedeu limite de 25%.`);
  }
  if (hasEnoughOosTrades && positiveOos && acceptableDd) {
    validationNotes.push('Estratégia aprovada na validação fora da amostra (70/30) com custos modelados.');
  }

  return {
    config: params.config,
    dataSource: params.dataSource,
    dataStatus: params.dataStatus,
    totalCandles: closedCandles.length,
    inSampleMetrics,
    outOfSampleMetrics,
    walkForwardWindows,
    equityCurve: [...isSim.equityPoints, ...oosSim.equityPoints],
    trades: [...isSim.trades, ...oosSim.trades],
    isValidated: hasEnoughOosTrades && positiveOos && acceptableDd,
    validationNotes,
  };
}
