import React, { useEffect, useRef, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { ColorType, createChart, LineSeries, type Time } from 'lightweight-charts';
import { AlertTriangle, CheckCircle2, Play } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTerminal } from '../contexts/TerminalContext';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { BacktestResult, StrategyType, Timeframe } from '../shared/types';
import { EnvironmentIndicator } from '../components/EnvironmentBadge';

const STRATEGIES: { id: StrategyType; label: string }[] = [
  { id: 'EMA_CROSS', label: 'Cruzamento de Médias' },
  { id: 'RSI_TREND', label: 'RSI + Tendência' },
  { id: 'MACD_VOL', label: 'MACD + Volatilidade' },
  { id: 'BREAKOUT', label: 'Rompimento' },
  { id: 'VWAP_VOLUME', label: 'VWAP + Volume' },
  { id: 'MOMENTUM', label: 'Momentum' },
  { id: 'MEAN_REVERSION', label: 'Reversão à Média' },
  { id: 'TREND_FOLLOWING', label: 'Acompanhamento de Tendência' },
];

export function BacktestingPage() {
  const { user } = useAuth();
  const { catalog, recordAuditLog } = useTerminal();

  const [symbol, setSymbol] = useState('BTCUSDT');
  const [timeframe, setTimeframe] = useState<Timeframe>('1h');
  const [strategyType, setStrategyType] = useState<StrategyType>('EMA_CROSS');
  const [initialCapital, setInitialCapital] = useState(10000);
  const [commissionBps, setCommissionBps] = useState(10);
  const [slippageBps, setSlippageBps] = useState(5);
  const [spreadBps, setSpreadBps] = useState(4);
  const [stopLossPct, setStopLossPct] = useState(2);
  const [takeProfitPct, setTakeProfitPct] = useState(4);
  const [fastPeriod, setFastPeriod] = useState(9);
  const [slowPeriod, setSlowPeriod] = useState(21);
  const [latencyBars, setLatencyBars] = useState(0);

  const [result, setResult] = useState<BacktestResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chartRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = chartRef.current;
    if (!el || !result || result.equityCurve.length === 0) return;

    const chart = createChart(el, {
      width: el.clientWidth,
      height: 260,
      layout: {
        background: { type: ColorType.Solid, color: '#0B0D11' },
        textColor: '#9CA3AF',
        fontFamily: 'JetBrains Mono, monospace',
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.04)' },
        horzLines: { color: 'rgba(255,255,255,0.04)' },
      },
      rightPriceScale: { borderColor: 'rgba(255,255,255,0.08)' },
      timeScale: { borderColor: 'rgba(255,255,255,0.08)', timeVisible: true },
    });

    const isData = result.equityCurve
      .filter((p) => p.segment === 'IS')
      .map((p) => ({ time: p.time as Time, value: p.equity }));
    const oosData = result.equityCurve
      .filter((p) => p.segment === 'OOS')
      .map((p) => ({ time: p.time as Time, value: p.equity }));

    if (isData.length > 0) {
      const sIs = chart.addSeries(LineSeries, { color: '#9CA3AF', lineWidth: 2 });
      sIs.setData(isData);
    }
    if (oosData.length > 0) {
      const sOos = chart.addSeries(LineSeries, { color: '#C8A24A', lineWidth: 2 });
      sOos.setData(oosData);
    }
    chart.timeScale().fitContent();

    const onResize = () => {
      if (el) chart.applyOptions({ width: el.clientWidth });
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      chart.remove();
    };
  }, [result]);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<BacktestResult>('/api/backtest/run', {
        method: 'POST',
        body: JSON.stringify({
          symbol,
          timeframe,
          strategyType,
          initialCapital,
          commissionBps,
          slippageBps,
          spreadBps,
          stopLossPct,
          takeProfitPct,
          fastPeriod,
          slowPeriod,
          latencyBars,
        }),
      });
      setResult(data);

      if (user && user.emailVerified) {
        try {
          await addDoc(collection(db, 'backtest_runs'), {
            userId: user.uid,
            symbol: data.config.symbol,
            timeframe: data.config.timeframe,
            strategyType: data.config.strategyType,
            netProfit: data.outOfSampleMetrics.netProfit,
            winRate: data.outOfSampleMetrics.winRate,
            profitFactor: data.outOfSampleMetrics.profitFactor,
            sharpeRatio: data.outOfSampleMetrics.sharpeRatio,
            maxDrawdownPct: data.outOfSampleMetrics.maxDrawdownPct,
            totalTrades: data.outOfSampleMetrics.totalTrades,
            isValidated: data.isValidated,
            dataSource: data.dataSource.slice(0, 64),
            createdAt: serverTimestamp(),
          });
          await recordAuditLog(
            'BACKTEST_EXECUTED',
            'Backtesting',
            `${symbol} ${timeframe} ${strategyType} | OOS PnL=${data.outOfSampleMetrics.netProfit} | Validado=${data.isValidated}`,
          );
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.CREATE, 'backtest_runs');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao executar backtest.');
    } finally {
      setLoading(false);
    }
  };

  const supported = catalog.filter((a) => a.supported);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F7FA]">Backtesting Cronológico & Validação OOS</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Divisão 70% In-Sample / 30% Out-of-Sample + Walk-Forward de 3 janelas, com custos e prevenção contra viés futuro.
          </p>
        </div>
        <EnvironmentIndicator status="REAL_HISTORICAL" />
      </div>

      {/* Config Form */}
      <form
        onSubmit={handleRun}
        className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 items-end"
      >
        <div>
          <label className="block text-[11px] text-[#9CA3AF] mb-1">Ativo</label>
          <select
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs text-[#F5F7FA]"
          >
            {supported.map((a) => (
              <option key={a.symbol} value={a.symbol}>
                {a.symbol}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-[#9CA3AF] mb-1">Temporalidade</label>
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value as Timeframe)}
            className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs text-[#F5F7FA]"
          >
            {(['5m', '15m', '30m', '1h', '4h', '1d'] as Timeframe[]).map((tf) => (
              <option key={tf} value={tf}>
                {tf}
              </option>
            ))}
          </select>
        </div>

        <div className="col-span-2 sm:col-span-1 lg:col-span-2">
          <label className="block text-[11px] text-[#9CA3AF] mb-1">Estratégia</label>
          <select
            value={strategyType}
            onChange={(e) => setStrategyType(e.target.value as StrategyType)}
            className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs text-[#F5F7FA]"
          >
            {STRATEGIES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] text-[#9CA3AF] mb-1">Capital Virtual</label>
          <input
            type="number"
            min={100}
            value={initialCapital}
            onChange={(e) => setInitialCapital(Number(e.target.value))}
            className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
          />
        </div>

        <div>
          <label className="block text-[11px] text-[#9CA3AF] mb-1">Comissão (bps)</label>
          <input
            type="number"
            min={0}
            max={100}
            value={commissionBps}
            onChange={(e) => setCommissionBps(Number(e.target.value))}
            className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
          />
        </div>

        <div>
          <label className="block text-[11px] text-[#9CA3AF] mb-1">Slippage (bps)</label>
          <input
            type="number"
            min={0}
            max={100}
            value={slippageBps}
            onChange={(e) => setSlippageBps(Number(e.target.value))}
            className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
          />
        </div>

        <div>
          <label className="block text-[11px] text-[#9CA3AF] mb-1">Spread (bps)</label>
          <input
            type="number"
            min={0}
            max={100}
            value={spreadBps}
            onChange={(e) => setSpreadBps(Number(e.target.value))}
            className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
          />
        </div>

        <div>
          <label className="block text-[11px] text-[#9CA3AF] mb-1">Stop Loss (%)</label>
          <input
            type="number"
            step="0.2"
            min={0.2}
            value={stopLossPct}
            onChange={(e) => setStopLossPct(Number(e.target.value))}
            className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
          />
        </div>

        <div>
          <label className="block text-[11px] text-[#9CA3AF] mb-1">Take Profit (%)</label>
          <input
            type="number"
            step="0.2"
            min={0.4}
            value={takeProfitPct}
            onChange={(e) => setTakeProfitPct(Number(e.target.value))}
            className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
          />
        </div>

        <div>
          <label className="block text-[11px] text-[#9CA3AF] mb-1">Período Rápido / Lento</label>
          <div className="flex gap-1.5">
            <input
              type="number"
              min={2}
              value={fastPeriod}
              onChange={(e) => setFastPeriod(Number(e.target.value))}
              className="w-1/2 px-2 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
            />
            <input
              type="number"
              min={4}
              value={slowPeriod}
              onChange={(e) => setSlowPeriod(Number(e.target.value))}
              className="w-1/2 px-2 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="py-2 px-4 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68] inline-flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{loading ? 'Simulando...' : 'Executar Backtest'}</span>
        </button>
      </form>

      {error && (
        <div className="p-3.5 rounded-md bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {result && (
        <div className="space-y-6">
          {/* Validation Gate Banner */}
          <div
            className={`p-4 rounded-lg border flex items-start gap-3 text-xs ${
              result.isValidated
                ? 'bg-[#16A34A]/10 border-[#16A34A]/30 text-[#86EFAC]'
                : 'bg-[#D97706]/10 border-[#D97706]/30 text-[#FCD34D]'
            }`}
          >
            {result.isValidated ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <div className="font-semibold">
                {result.isValidated
                  ? 'Validação OOS Aprovada (Critério Quantitativo)'
                  : 'Validação OOS Reprovada — Não Declarar Estratégia Lucrativa'}
              </div>
              {result.validationNotes.map((n, idx) => (
                <p key={idx}>{n}</p>
              ))}
            </div>
          </div>

          {/* Equity Curve */}
          <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#F5F7FA]">
                Curva de Patrimônio ({result.totalCandles} candles · {result.dataSource})
              </span>
              <span className="text-[#9CA3AF]">
                Cinza: In-Sample (70%) · Dourado: Out-of-Sample (30%)
              </span>
            </div>
            <div ref={chartRef} className="w-full" />
          </div>

          {/* IS vs OOS Comparison */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {[
              { title: 'Métricas In-Sample (70%)', m: result.inSampleMetrics },
              { title: 'Métricas Out-of-Sample (30%)', m: result.outOfSampleMetrics },
            ].map((block) => (
              <div
                key={block.title}
                className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-3"
              >
                <h2 className="text-sm font-semibold text-[#F5F7FA] pb-2 border-b border-white/[0.06]">
                  {block.title}
                </h2>
                <dl className="grid grid-cols-2 gap-y-2 gap-x-6 text-xs font-mono-tabular">
                  {[
                    ['Lucro Líquido', `$${block.m.netProfit.toFixed(2)} (${block.m.netProfitPct}%)`],
                    ['Total de Operações', `${block.m.totalTrades}`],
                    ['Taxa de Acerto', `${block.m.winRate}%`],
                    ['Profit Factor', `${block.m.profitFactor}`],
                    ['Sharpe Ratio', `${block.m.sharpeRatio}`],
                    ['Sortino Ratio', `${block.m.sortinoRatio}`],
                    ['Drawdown Máximo', `${block.m.maxDrawdownPct}% ($${block.m.maxDrawdown})`],
                    ['Expectativa / Trade', `$${block.m.expectancy.toFixed(2)}`],
                    ['Ganho Médio / Perda Média', `$${block.m.avgWin} / -$${block.m.avgLoss}`],
                    ['Lucro / Perda Bruta', `$${block.m.grossProfit} / -$${block.m.grossLoss}`],
                  ].map(([label, val]) => (
                    <div key={String(label)} className="flex items-center justify-between">
                      <dt className="font-sans text-[#9CA3AF]">{label}</dt>
                      <dd className="text-[#F5F7FA]">{val}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>

          {/* Walk-Forward Table */}
          <div className="bg-[#11141A] border border-white/[0.08] rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/[0.08] text-sm font-semibold text-[#F5F7FA]">
              Validação Walk-Forward (Janelas Rolantes)
            </div>
            <table className="w-full text-left border-collapse text-xs font-mono-tabular">
              <thead>
                <tr className="border-b border-white/[0.06] text-[11px] text-[#9CA3AF]">
                  <th className="py-2.5 px-5 font-medium">Janela</th>
                  <th className="py-2.5 px-4 font-medium text-right">Retorno Treino (%)</th>
                  <th className="py-2.5 px-4 font-medium text-right">Retorno Teste OOS (%)</th>
                  <th className="py-2.5 px-4 font-medium text-right">Trades OOS</th>
                  <th className="py-2.5 px-5 font-medium text-right">Acerto OOS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {result.walkForwardWindows.map((w) => (
                  <tr key={w.windowIndex}>
                    <td className="py-2.5 px-5 font-sans">Janela #{w.windowIndex}</td>
                    <td className="py-2.5 px-4 text-right">{w.trainNetProfitPct.toFixed(2)}%</td>
                    <td
                      className={`py-2.5 px-4 text-right ${
                        w.testNetProfitPct >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                      }`}
                    >
                      {w.testNetProfitPct.toFixed(2)}%
                    </td>
                    <td className="py-2.5 px-4 text-right">{w.testTrades}</td>
                    <td className="py-2.5 px-5 text-right">{w.testWinRate.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
