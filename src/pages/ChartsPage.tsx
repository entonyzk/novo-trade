import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { CandlestickChart, type ChartOverlays } from '../components/CandlestickChart';
import { EnvironmentIndicator } from '../components/EnvironmentBadge';
import { useTerminal } from '../contexts/TerminalContext';
import { apiFetch } from '../lib/firebase';
import type {
  Candle,
  DataQualityReport,
  DataStatus,
  PublicTrade,
  QuantAnalysisResult,
  Timeframe,
} from '../shared/types';

const TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w'];

export function ChartsPage() {
  const {
    catalog,
    selectedSymbol,
    setSelectedSymbol,
    selectedTimeframe,
    setSelectedTimeframe,
  } = useTerminal();

  const [candles, setCandles] = useState<Candle[]>([]);
  const [quant, setQuant] = useState<QuantAnalysisResult | null>(null);
  const [quality, setQuality] = useState<DataQualityReport | null>(null);
  const [dataStatus, setDataStatus] = useState<DataStatus>('UNAVAILABLE');
  const [trades, setTrades] = useState<PublicTrade[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [overlays, setOverlays] = useState<ChartOverlays>({
    ema9: true,
    ema21: true,
    sma20: false,
    bollinger: false,
    vwap: true,
    volume: true,
  });

  const loadChartData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{
        analysis: QuantAnalysisResult;
        quality: DataQualityReport;
        candles: Candle[];
      }>(
        `/api/quant/analyze?symbol=${encodeURIComponent(selectedSymbol)}&timeframe=${encodeURIComponent(selectedTimeframe)}`,
      );
      setCandles(res.candles);
      setQuant(res.analysis);
      setQuality(res.quality);
      setDataStatus(res.analysis.dataStatus);

      const tradesRes = await fetch(
        `/api/market/trades?symbol=${encodeURIComponent(selectedSymbol)}`,
      ).then((r) => r.json());
      if (Array.isArray(tradesRes.trades)) setTrades(tradesRes.trades);
      else setTrades([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar candles e indicadores.');
      setDataStatus('UNAVAILABLE');
    } finally {
      setLoading(false);
    }
  }, [selectedSymbol, selectedTimeframe]);

  useEffect(() => {
    loadChartData();
  }, [loadChartData]);

  const supportedAssets = catalog.filter((a) => a.supported);

  const toggleOverlay = (key: keyof ChartOverlays) => {
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const ind = quant?.indicators;

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedSymbol}
            onChange={(e) => setSelectedSymbol(e.target.value)}
            className="px-3 py-2 bg-[#0B0D11] border border-white/[0.12] rounded-md text-xs font-semibold text-[#F5F7FA] focus:outline-none focus:border-[#C8A24A]"
          >
            {supportedAssets.map((a) => (
              <option key={a.symbol} value={a.symbol}>
                {a.symbol} · {a.name}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1 p-1 bg-[#0B0D11] border border-white/[0.08] rounded-md">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setSelectedTimeframe(tf)}
                className={`px-2.5 py-1 text-xs font-mono-tabular rounded transition-colors ${
                  selectedTimeframe === tf
                    ? 'bg-[#C8A24A] text-[#07080A] font-semibold'
                    : 'text-[#9CA3AF] hover:text-[#F5F7FA]'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <EnvironmentIndicator status={dataStatus} />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['ema9', 'EMA 9'],
              ['ema21', 'EMA 21'],
              ['sma20', 'SMA 20'],
              ['vwap', 'VWAP'],
              ['bollinger', 'Bollinger'],
              ['volume', 'Volume'],
            ] as [keyof ChartOverlays, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => toggleOverlay(key)}
              className={`px-2.5 py-1.5 text-xs rounded-md border transition-colors ${
                overlays[key]
                  ? 'bg-[#C8A24A]/15 border-[#C8A24A]/40 text-[#DFBE68]'
                  : 'bg-[#0B0D11] border-white/[0.08] text-[#9CA3AF] hover:text-[#F5F7FA]'
              }`}
            >
              {label}
            </button>
          ))}

          <button
            type="button"
            onClick={loadChartData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1D222C] text-xs font-medium text-[#F5F7FA] rounded-md hover:bg-[#272E3B] disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Atualizar</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-md bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {/* Quality Warnings */}
      {quality && quality.warnings.length > 0 && (
        <div className="p-3 rounded-md bg-[#11141A] border border-[#D97706]/30 text-xs text-[#FCD34D] flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#D97706]" />
          <div className="space-y-0.5">
            {quality.warnings.map((w, idx) => (
              <p key={idx}>{w}</p>
            ))}
          </div>
        </div>
      )}

      {/* Chart + Indicators + Public Trades */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-9 space-y-4">
          <CandlestickChart candles={candles} quant={quant} overlays={overlays} height={470} />

          {/* Oscillators & Volatility Readout */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {[
              { label: 'RSI (14)', val: ind?.rsi14?.toFixed(2) ?? '--' },
              { label: 'MACD Hist.', val: ind?.macdHistogram?.toFixed(4) ?? '--' },
              { label: 'ATR (14)', val: ind?.atr14?.toFixed(4) ?? '--' },
              { label: 'ADX (14)', val: ind?.adx14?.toFixed(2) ?? '--' },
              { label: 'VWAP (50)', val: ind?.vwap?.toFixed(2) ?? '--' },
              { label: 'RVOL (20)', val: ind?.relativeVolume ? `${ind.relativeVolume.toFixed(2)}x` : '--' },
            ].map((m) => (
              <div
                key={m.label}
                className="bg-[#11141A] border border-white/[0.08] rounded-md p-3"
              >
                <div className="text-[11px] text-[#9CA3AF]">{m.label}</div>
                <div className="text-sm font-semibold font-mono-tabular text-[#F5F7FA] mt-1">
                  {m.val}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Public Trades Tape */}
        <div className="xl:col-span-3 bg-[#11141A] border border-white/[0.08] rounded-lg overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-white/[0.08]">
            <h2 className="text-xs font-semibold text-[#F5F7FA]">Negócios Públicos Recentes</h2>
            <p className="text-[11px] text-[#6B7280]">Feed direto Binance · {selectedSymbol}</p>
          </div>
          <div className="flex-1 overflow-y-auto max-h-[520px] divide-y divide-white/[0.04] text-xs font-mono-tabular">
            {trades.length === 0 ? (
              <div className="p-6 text-center text-[#6B7280]">Sem trades recentes.</div>
            ) : (
              trades.map((tr) => (
                <div key={tr.id} className="px-4 py-2 flex items-center justify-between">
                  <span className={tr.isBuyerMaker ? 'text-[#EF4444]' : 'text-[#22C55E]'}>
                    {tr.price.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                  </span>
                  <span className="text-[#D1D5DB]">{tr.qty.toFixed(4)}</span>
                  <span className="text-[#6B7280]">
                    {new Date(tr.time).toLocaleTimeString('pt-BR')}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
