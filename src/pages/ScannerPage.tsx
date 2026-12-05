import { useCallback, useEffect, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Bot, BookmarkPlus, Play, Radar } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTerminal } from '../contexts/TerminalContext';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  MarketCategory,
  ScannerOpportunity,
  StrategyType,
  Timeframe,
} from '../shared/types';
import { EnvironmentIndicator } from '../components/EnvironmentBadge';

const STRATEGIES: { id: StrategyType; label: string }[] = [
  { id: 'EMA_CROSS', label: 'Cruzamento de Médias' },
  { id: 'RSI_TREND', label: 'RSI + Tendência' },
  { id: 'MACD_VOL', label: 'MACD + Volatilidade' },
  { id: 'BREAKOUT', label: 'Rompimento' },
  { id: 'VWAP_VOLUME', label: 'VWAP + Volume' },
  { id: 'MOMENTUM', label: 'Momentum' },
  { id: 'MEAN_REVERSION', label: 'Reversão à Média' },
  { id: 'TREND_FOLLOWING', label: 'Trend Following' },
];

export function ScannerPage() {
  const { user } = useAuth();
  const {
    setSelectedSymbol,
    setSelectedTimeframe,
    setActivePage,
    executePaperOrder,
    recordAuditLog,
  } = useTerminal();

  const [market, setMarket] = useState<'ALL' | MarketCategory>('CRYPTO');
  const [timeframe, setTimeframe] = useState<Timeframe>('15m');
  const [strategy, setStrategy] = useState<StrategyType>('EMA_CROSS');
  const [directionFilter, setDirectionFilter] = useState<'ALL' | 'LONG' | 'SHORT' | 'WAIT'>('ALL');
  const [opportunities, setOpportunities] = useState<ScannerOpportunity[]>([]);
  const [meta, setMeta] = useState<{ scannedCount: number; unavailableCount: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const runScan = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await apiFetch<{
        opportunities: ScannerOpportunity[];
        scannedCount: number;
        unavailableCount: number;
      }>(
        `/api/scanner/run?market=${encodeURIComponent(market)}&timeframe=${encodeURIComponent(timeframe)}&strategy=${encodeURIComponent(strategy)}`,
      );
      setOpportunities(res.opportunities);
      setMeta({ scannedCount: res.scannedCount, unavailableCount: res.unavailableCount });
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao executar scanner.');
    } finally {
      setLoading(false);
    }
  }, [market, timeframe, strategy]);

  useEffect(() => {
    runScan();
  }, [runScan]);

  const handleSaveSignal = async (opp: ScannerOpportunity) => {
    if (!user || !user.emailVerified) return;
    try {
      await addDoc(collection(db, 'trading_signals'), {
        userId: user.uid,
        symbol: opp.symbol,
        market: opp.market,
        timeframe: opp.timeframe,
        direction: opp.direction,
        referencePrice: opp.referencePrice,
        estimatedEntry: opp.estimatedEntry,
        stopLoss: opp.stopLoss,
        takeProfit: opp.takeProfit,
        riskReward: opp.riskRewardRatio,
        expectancy: opp.mathematicalExpectancy,
        qualityScore: opp.qualityScore,
        modelName: opp.responsibleModel.slice(0, 80),
        rationale: opp.rationale.slice(0, 1000),
        status: 'ACTIVE',
        dataSource: opp.dataSource.slice(0, 64),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog('SAVE_SIGNAL', 'Scanner', `${opp.symbol} ${opp.direction} (${opp.timeframe})`);
      setFeedback(`Sinal ${opp.symbol} (${opp.direction}) salvo no histórico de sinais.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'trading_signals');
    }
  };

  const handleSimulate = async (opp: ScannerOpportunity) => {
    if (opp.direction === 'WAIT') {
      setFeedback(`Ativo ${opp.symbol} classificado como WAIT. Aguarde confirmação antes de simular.`);
      return;
    }
    const res = await executePaperOrder({
      symbol: opp.symbol,
      side: opp.direction,
      stopLoss: opp.stopLoss,
      takeProfit: opp.takeProfit,
      strategy: opp.strategyType,
    });
    setFeedback(res.message);
  };

  const visible = opportunities.filter(
    (o) => directionFilter === 'ALL' || o.direction === directionFilter,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F7FA]">ZK Market Scanner</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Pontuação quantitativa mede aderência técnica do setup (0–100) — nunca deve ser interpretada como probabilidade de lucro.
          </p>
        </div>
        <button
          type="button"
          onClick={runScan}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68] transition-colors disabled:opacity-50"
        >
          <Radar className="w-3.5 h-3.5" />
          <span>{loading ? 'Escaneando...' : 'Atualizar Scanner'}</span>
        </button>
      </div>

      {/* Controls */}
      <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-4 flex flex-wrap items-center gap-3">
        <select
          value={market}
          onChange={(e) => setMarket(e.target.value as 'ALL' | MarketCategory)}
          className="px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded-md text-xs text-[#F5F7FA]"
        >
          <option value="ALL">Todos os Mercados</option>
          <option value="CRYPTO">Criptomoedas (Binance Live)</option>
          <option value="FOREX">Forex (MT5)</option>
          <option value="STOCKS">Ações (IBKR)</option>
        </select>

        <select
          value={timeframe}
          onChange={(e) => setTimeframe(e.target.value as Timeframe)}
          className="px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded-md text-xs text-[#F5F7FA]"
        >
          {(['1m', '5m', '15m', '30m', '1h', '4h', '1d'] as Timeframe[]).map((tf) => (
            <option key={tf} value={tf}>
              Temporalidade: {tf}
            </option>
          ))}
        </select>

        <select
          value={strategy}
          onChange={(e) => setStrategy(e.target.value as StrategyType)}
          className="px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded-md text-xs text-[#F5F7FA]"
        >
          {STRATEGIES.map((st) => (
            <option key={st.id} value={st.id}>
              {st.label}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1 p-1 bg-[#0B0D11] border border-white/[0.08] rounded-md ml-auto">
          {(['ALL', 'LONG', 'SHORT', 'WAIT'] as const).map((dir) => (
            <button
              key={dir}
              type="button"
              onClick={() => setDirectionFilter(dir)}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                directionFilter === dir
                  ? 'bg-[#1D222C] text-[#F5F7FA]'
                  : 'text-[#9CA3AF] hover:text-[#F5F7FA]'
              }`}
            >
              {dir === 'ALL' ? 'Todas' : dir}
            </button>
          ))}
        </div>
      </div>

      {meta && meta.unavailableCount > 0 && (
        <p className="text-xs text-[#9CA3AF]">
          Ativos Binance analisados: {meta.scannedCount} · Mercados sem conector ativo (MT5/IBKR): {meta.unavailableCount}
        </p>
      )}

      {feedback && (
        <div className="p-3.5 rounded-md bg-[#11141A] border border-[#C8A24A]/40 text-xs text-[#F5F7FA]">
          {feedback}
        </div>
      )}

      {/* Results Table */}
      <div className="bg-[#11141A] border border-white/[0.08] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-[11px] text-[#9CA3AF]">
                <th className="py-3 px-4 font-medium">Ativo · Regime</th>
                <th className="py-3 px-4 font-medium">Direção</th>
                <th className="py-3 px-4 font-medium text-right">Ref. / Entrada</th>
                <th className="py-3 px-4 font-medium text-right">Stop Loss</th>
                <th className="py-3 px-4 font-medium text-right">Take Profit</th>
                <th className="py-3 px-4 font-medium text-right">R:R</th>
                <th className="py-3 px-4 font-medium text-right">Score Setup</th>
                <th className="py-3 px-4 font-medium">Justificativa</th>
                <th className="py-3 px-5 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04] text-xs font-mono-tabular">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center font-sans text-[#6B7280]">
                    {loading
                      ? 'Calculando sinais quantitativos...'
                      : 'Nenhuma oportunidade para os filtros selecionados.'}
                  </td>
                </tr>
              ) : (
                visible.map((opp) => (
                  <tr key={opp.id} className="hover:bg-white/[0.02] transition-colors align-top">
                    <td className="py-3.5 px-4 font-sans">
                      <div className="font-semibold text-[#F5F7FA]">{opp.symbol}</div>
                      <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                        {opp.timeframe} · {opp.regime}
                      </div>
                      <div className="mt-1">
                        <EnvironmentIndicator status={opp.dataStatus} />
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold">
                      <span
                        className={
                          opp.direction === 'LONG'
                            ? 'text-[#22C55E]'
                            : opp.direction === 'SHORT'
                              ? 'text-[#EF4444]'
                              : 'text-[#D97706]'
                        }
                      >
                        {opp.direction}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right text-[#F5F7FA]">
                      ${opp.estimatedEntry}
                    </td>
                    <td className="py-3.5 px-4 text-right text-[#EF4444]">${opp.stopLoss}</td>
                    <td className="py-3.5 px-4 text-right text-[#22C55E]">${opp.takeProfit}</td>
                    <td className="py-3.5 px-4 text-right text-[#F5F7FA]">
                      {opp.riskRewardRatio.toFixed(2)}x
                    </td>
                    <td className="py-3.5 px-4 text-right text-[#C8A24A] font-semibold">
                      {opp.qualityScore}/100
                    </td>
                    <td className="py-3.5 px-4 font-sans text-[#9CA3AF] max-w-xs leading-relaxed">
                      {opp.rationale}
                    </td>
                    <td className="py-3.5 px-5 text-right font-sans whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => handleSaveSignal(opp)}
                        className="inline-flex items-center gap-1 px-2 py-1 bg-white/[0.05] border border-white/[0.08] rounded text-[11px] text-[#F5F7FA] hover:bg-white/[0.1]"
                        title="Salvar no Histórico de Sinais"
                      >
                        <BookmarkPlus className="w-3 h-3" />
                        <span>Salvar</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSimulate(opp)}
                        disabled={opp.direction === 'WAIT'}
                        className="inline-flex items-center gap-1 px-2 py-1 bg-[#C8A24A]/15 border border-[#C8A24A]/30 rounded text-[11px] text-[#DFBE68] hover:bg-[#C8A24A]/25 disabled:opacity-40"
                      >
                        <Play className="w-3 h-3" />
                        <span>Simular</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSymbol(opp.symbol);
                          setSelectedTimeframe(opp.timeframe);
                          setActivePage('ai-intelligence');
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 bg-white/[0.05] border border-white/[0.08] rounded text-[11px] text-[#D1D5DB] hover:text-[#F5F7FA]"
                      >
                        <Bot className="w-3 h-3" />
                        <span>IA</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
