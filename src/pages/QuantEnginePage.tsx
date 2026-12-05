import { useCallback, useEffect, useState } from 'react';
import { Cpu, RefreshCw } from 'lucide-react';
import { useTerminal } from '../contexts/TerminalContext';
import { apiFetch } from '../lib/firebase';
import type { QuantAnalysisResult, Timeframe } from '../shared/types';
import { EnvironmentIndicator } from '../components/EnvironmentBadge';

export function QuantEnginePage() {
  const {
    catalog,
    selectedSymbol,
    setSelectedSymbol,
    selectedTimeframe,
    setSelectedTimeframe,
  } = useTerminal();

  const [analysis, setAnalysis] = useState<QuantAnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runAnalysis = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ analysis: QuantAnalysisResult }>(
        `/api/quant/analyze?symbol=${encodeURIComponent(selectedSymbol)}&timeframe=${encodeURIComponent(selectedTimeframe)}`,
      );
      setAnalysis(res.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro no motor matemático.');
    } finally {
      setLoading(false);
    }
  }, [selectedSymbol, selectedTimeframe]);

  useEffect(() => {
    runAnalysis();
  }, [runAnalysis]);

  const supported = catalog.filter((a) => a.supported);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F7FA]">ZK Quant Engine</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Motor estatístico e matemático causal no backend Node.js · Versão {analysis?.engineVersion || '2.1.0-ts'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSymbol}
            onChange={(e) => setSelectedSymbol(e.target.value)}
            className="px-3 py-2 bg-[#11141A] border border-white/[0.1] rounded-md text-xs text-[#F5F7FA]"
          >
            {supported.map((a) => (
              <option key={a.symbol} value={a.symbol}>
                {a.symbol}
              </option>
            ))}
          </select>

          <select
            value={selectedTimeframe}
            onChange={(e) => setSelectedTimeframe(e.target.value as Timeframe)}
            className="px-3 py-2 bg-[#11141A] border border-white/[0.1] rounded-md text-xs text-[#F5F7FA]"
          >
            {(['1m', '5m', '15m', '30m', '1h', '4h', '1d'] as Timeframe[]).map((tf) => (
              <option key={tf} value={tf}>
                {tf}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={runAnalysis}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68] disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Recalcular</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-md bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {analysis && (
        <div className="space-y-6">
          {/* Status & Regime Strip */}
          <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <Cpu className="w-4 h-4 text-[#C8A24A]" />
                <span className="text-sm font-semibold text-[#F5F7FA]">
                  Regime Primário: {analysis.regime.primaryRegime}
                </span>
                <EnvironmentIndicator status={analysis.dataStatus} />
              </div>
              <p className="text-xs text-[#9CA3AF]">{analysis.regime.rationale}</p>
            </div>
            <div className="text-xs font-mono-tabular text-[#9CA3AF]">
              Candles fechados: <span className="text-[#F5F7FA]">{analysis.closedCandleCount}</span> · Origem: {analysis.dataSource}
            </div>
          </div>

          {analysis.insufficientData ? (
            <div className="p-6 rounded-lg bg-[#11141A] border border-[#D97706]/30 text-sm text-[#FCD34D]">
              {analysis.insufficientReason}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Statistical Moments */}
              <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[#F5F7FA] pb-2 border-b border-white/[0.06]">
                  Estatística & Distribuição
                </h2>
                <dl className="space-y-2 text-xs font-mono-tabular">
                  {[
                    ['Retorno Médio (log)', analysis.statistics.meanReturn.toFixed(6)],
                    ['Mediana dos Retornos', analysis.statistics.medianReturn.toFixed(6)],
                    ['Variância Amostral', analysis.statistics.variance.toFixed(8)],
                    ['Desvio Padrão', analysis.statistics.stdDev.toFixed(6)],
                    ['Volatilidade Anualizada', `${(analysis.statistics.annualizedVolatility * 100).toFixed(2)}%`],
                    ['Volatilidade Parkinson', `${(analysis.statistics.parkinsonVolatility * 100).toFixed(2)}%`],
                    ['Assimetria (Skewness)', analysis.statistics.skewness.toFixed(3)],
                    ['Curtose em Excesso', analysis.statistics.kurtosis.toFixed(3)],
                    ['Regressão Linear (R²)', analysis.statistics.regressionR2.toFixed(4)],
                    ['Z-Score Recente', `${analysis.statistics.latestZScore.toFixed(2)} ${analysis.statistics.anomalyDetected ? '(Anomalia)' : ''}`],
                    ['Correlação c/ BTC', analysis.statistics.correlationWithBenchmark !== null ? analysis.statistics.correlationWithBenchmark.toFixed(3) : 'Benchmark próprio'],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="flex items-center justify-between">
                      <dt className="font-sans text-[#9CA3AF]">{k}</dt>
                      <dd className="text-[#F5F7FA]">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Technical Indicators */}
              <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[#F5F7FA] pb-2 border-b border-white/[0.06]">
                  Indicadores Técnicos (Candle Fechado)
                </h2>
                <dl className="space-y-2 text-xs font-mono-tabular">
                  {[
                    ['Preço de Referência', `$${analysis.referencePrice.toFixed(4)}`],
                    ['EMA 9 / EMA 21', `${analysis.indicators.ema9?.toFixed(2) ?? '--'} / ${analysis.indicators.ema21?.toFixed(2) ?? '--'}`],
                    ['SMA 20 / SMA 50', `${analysis.indicators.sma20?.toFixed(2) ?? '--'} / ${analysis.indicators.sma50?.toFixed(2) ?? '--'}`],
                    ['RSI (14)', analysis.indicators.rsi14?.toFixed(2) ?? '--'],
                    ['MACD / Sinal', `${analysis.indicators.macdLine?.toFixed(4) ?? '--'} / ${analysis.indicators.macdSignal?.toFixed(4) ?? '--'}`],
                    ['ATR (14)', analysis.indicators.atr14?.toFixed(4) ?? '--'],
                    ['ADX (14)', analysis.indicators.adx14?.toFixed(2) ?? '--'],
                    ['+DI / -DI', `${analysis.indicators.plusDI?.toFixed(1) ?? '--'} / ${analysis.indicators.minusDI?.toFixed(1) ?? '--'}`],
                    ['Bollinger Largura', analysis.indicators.bbBandwidth ? `${analysis.indicators.bbBandwidth.toFixed(2)}%` : '--'],
                    ['VWAP (50)', analysis.indicators.vwap?.toFixed(2) ?? '--'],
                    ['Momentum (10)', analysis.indicators.momentum10 ? `${analysis.indicators.momentum10.toFixed(2)}%` : '--'],
                    ['Volume Relativo (20)', analysis.indicators.relativeVolume ? `${analysis.indicators.relativeVolume.toFixed(2)}x` : '--'],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="flex items-center justify-between">
                      <dt className="font-sans text-[#9CA3AF]">{k}</dt>
                      <dd className="text-[#F5F7FA]">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Expectancy & Uncertainty */}
              <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[#F5F7FA] pb-2 border-b border-white/[0.06]">
                  Expectativa Matemática & Incerteza
                </h2>
                <p className="text-[11px] text-[#9CA3AF]">
                  Fórmula: E = (Pganho × Ganho médio) − (Pperda × Perda média) − Custos estimados
                </p>
                <dl className="space-y-2 text-xs font-mono-tabular pt-1">
                  {[
                    ['Amostra Histórica Causal', `${analysis.expectancy.sampleTrades} observações`],
                    ['Frequência Histórica Bruta', `${(analysis.expectancy.historicalWinRate * 100).toFixed(2)}%`],
                    ['Probabilidade Bayesiana Est.', `${(analysis.expectancy.estimatedProbability * 100).toFixed(2)}%`],
                    ['Incerteza Estatística (95%)', `±${(analysis.expectancy.statisticalUncertainty * 100).toFixed(2)}%`],
                    ['Confiança do Modelo (não é lucro)', `${(analysis.expectancy.modelConfidence * 100).toFixed(1)}%`],
                    ['Ganho Médio / Perda Média', `+${analysis.expectancy.avgWinPct.toFixed(3)}% / -${analysis.expectancy.avgLossPct.toFixed(3)}%`],
                    ['Custos (Spread + Taxa + Slip)', `${analysis.expectancy.estimatedCostsPct.toFixed(3)}%`],
                    ['Expectativa Líquida / Barra', `${analysis.expectancy.netExpectancyPct >= 0 ? '+' : ''}${analysis.expectancy.netExpectancyPct.toFixed(4)}%`],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="flex items-center justify-between">
                      <dt className="font-sans text-[#9CA3AF]">{k}</dt>
                      <dd className="text-[#F5F7FA]">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
