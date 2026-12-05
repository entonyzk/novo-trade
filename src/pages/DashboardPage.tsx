import { ArrowUpRight, Bot, CandlestickChart, Radar, ShieldAlert, TrendingUp } from 'lucide-react';
import { useTerminal } from '../contexts/TerminalContext';
import { EnvironmentIndicator } from '../components/EnvironmentBadge';

export function DashboardPage() {
  const {
    setActivePage,
    setSelectedSymbol,
    tickers,
    watchlistSymbols,
    paperAccount,
    paperPositions,
    paperTrades,
    riskConfig,
    signals,
    streamConnected,
  } = useTerminal();

  const openPositions = paperPositions.filter((p) => p.status === 'OPEN');
  const totalNetPnl = paperTrades.reduce((acc, t) => acc + t.netPnl, 0);
  const wins = paperTrades.filter((t) => t.netPnl > 0).length;
  const winRate = paperTrades.length > 0 ? (wins / paperTrades.length) * 100 : 0;

  const currentEquity = paperAccount?.equity ?? 10000;
  const initialCap = paperAccount?.initialCapital ?? 10000;
  const drawdownPct =
    currentEquity < initialCap && initialCap > 0
      ? ((initialCap - currentEquity) / initialCap) * 100
      : 0;

  const liveTickersList = Object.values(tickers);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F7FA]">Visão Geral do Terminal</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Monitoramento quantitativo em tempo real · Simulação Paper Trading isolada de ordens reais
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActivePage('scanner')}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68] transition-colors"
          >
            <Radar className="w-3.5 h-3.5" />
            <span>Executar Scanner</span>
          </button>
          <button
            type="button"
            onClick={() => setActivePage('charts')}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#11141A] border border-white/[0.1] text-xs font-medium text-[#F5F7FA] rounded-md hover:border-white/20 transition-colors"
          >
            <CandlestickChart className="w-3.5 h-3.5 text-[#C8A24A]" />
            <span>Abrir Gráficos</span>
          </button>
        </div>
      </div>

      {/* 4-Column Institutional KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Patrimônio Virtual</span>
            <EnvironmentIndicator status="SIMULATED" />
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-[#F5F7FA]">
            {currentEquity.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}{' '}
            <span className="text-xs font-normal text-[#9CA3AF]">{paperAccount?.currency ?? 'USDT'}</span>
          </div>
          <p className="text-xs text-[#9CA3AF] font-mono-tabular">
            PnL Acumulado:{' '}
            <span className={totalNetPnl >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}>
              {totalNetPnl >= 0 ? '+' : ''}
              {totalNetPnl.toFixed(2)}
            </span>
          </p>
        </div>

        <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Desempenho Simulado</span>
            <span className="font-mono-tabular">{paperTrades.length} trades</span>
          </div>
          <div className="text-2xl font-bold font-mono-tabular text-[#F5F7FA]">
            {winRate.toFixed(1)}% <span className="text-xs font-normal text-[#9CA3AF]">Acerto</span>
          </div>
          <p className="text-xs text-[#9CA3AF] font-mono-tabular">
            Drawdown atual: <span className="text-[#F5F7FA]">{drawdownPct.toFixed(2)}%</span> · Posições abertas: {openPositions.length}
          </p>
        </div>

        <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Risk Shield</span>
            <ShieldAlert className={`w-4 h-4 ${riskConfig.killSwitchActive ? 'text-[#EF4444]' : 'text-[#22C55E]'}`} />
          </div>
          <div className={`text-xl font-bold ${riskConfig.killSwitchActive ? 'text-[#EF4444]' : 'text-[#22C55E]'}`}>
            {riskConfig.killSwitchActive ? 'BLOQUEADO (KILL SWITCH)' : 'PROTEÇÃO ATIVA'}
          </div>
          <p className="text-xs text-[#9CA3AF] font-mono-tabular">
            Risco/Op: {riskConfig.riskPerTradePct}% · Limite Diário: {riskConfig.maxDailyLossPct}%
          </p>
        </div>

        <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-[#9CA3AF]">
            <span>Feed Binance Público</span>
            <EnvironmentIndicator status={liveTickersList.length > 0 ? 'REAL_LIVE' : 'UNAVAILABLE'} />
          </div>
          <div className="text-xl font-bold font-mono-tabular text-[#F5F7FA]">
            {liveTickersList.length} ativos ativos
          </div>
          <p className="text-xs text-[#9CA3AF]">
            Stream WebSocket: {streamConnected ? 'Tempo real ativo' : 'Polling REST 30s'}
          </p>
        </div>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Watchlist Real-Time Table */}
        <div className="xl:col-span-7 bg-[#11141A] border border-white/[0.08] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-[#F5F7FA]">Ativos Monitorados (Binance Spot)</h2>
              <p className="text-xs text-[#9CA3AF]">Cotações reais atualizadas continuamente</p>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('market-watch')}
              className="text-xs text-[#C8A24A] hover:text-[#DFBE68] inline-flex items-center gap-1"
            >
              <span>Ver todos</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.06] text-[11px] text-[#9CA3AF]">
                  <th className="py-2.5 px-5 font-medium">Ativo</th>
                  <th className="py-2.5 px-4 font-medium text-right">Último Preço</th>
                  <th className="py-2.5 px-4 font-medium text-right">Variação 24h</th>
                  <th className="py-2.5 px-4 font-medium text-right">Spread</th>
                  <th className="py-2.5 px-5 font-medium text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04] text-xs font-mono-tabular">
                {watchlistSymbols.map((sym) => {
                  const tk = tickers[sym];
                  return (
                    <tr key={sym} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-3 px-5 font-sans font-semibold text-[#F5F7FA]">
                        {sym}
                        <span className="ml-2 text-[11px] font-normal text-[#6B7280]">BINANCE</span>
                      </td>
                      <td className="py-3 px-4 text-right text-[#F5F7FA]">
                        {tk ? `$${tk.lastPrice.toLocaleString('en-US', { maximumFractionDigits: 4 })}` : 'Indisponível'}
                      </td>
                      <td
                        className={`py-3 px-4 text-right ${
                          !tk ? 'text-[#6B7280]' : tk.priceChangePct >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                        }`}
                      >
                        {tk ? `${tk.priceChangePct >= 0 ? '+' : ''}${tk.priceChangePct.toFixed(2)}%` : '--'}
                      </td>
                      <td className="py-3 px-4 text-right text-[#9CA3AF]">
                        {tk ? `${tk.spreadBps.toFixed(2)} bps` : '--'}
                      </td>
                      <td className="py-3 px-5 text-right font-sans">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSymbol(sym);
                            setActivePage('charts');
                          }}
                          className="text-xs text-[#C8A24A] hover:underline"
                        >
                          Analisar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Signals & Quick Intelligence */}
        <div className="xl:col-span-5 space-y-6">
          <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#C8A24A]" />
                <h2 className="text-sm font-semibold text-[#F5F7FA]">Sinais Recentes Salvos</h2>
              </div>
              <button
                type="button"
                onClick={() => setActivePage('signals')}
                className="text-xs text-[#C8A24A] hover:underline"
              >
                Histórico
              </button>
            </div>
            {signals.length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-xs text-[#9CA3AF]">
                  Nenhum sinal salvo ainda. Execute o Scanner para identificar setups quantitativos.
                </p>
                <button
                  type="button"
                  onClick={() => setActivePage('scanner')}
                  className="px-3 py-1.5 text-xs font-medium bg-white/[0.05] border border-white/10 rounded-md hover:bg-white/[0.08]"
                >
                  Ir para Scanner
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {signals.slice(0, 4).map((sig) => (
                  <div key={sig.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-semibold text-[#F5F7FA]">{sig.symbol}</span>
                      <span className="mx-1.5 text-[#6B7280]">·</span>
                      <span className="text-[#9CA3AF]">{sig.timeframe || '15m'}</span>
                    </div>
                    <div className="flex items-center gap-3 font-mono-tabular">
                      <span
                        className={
                          sig.direction === 'LONG'
                            ? 'text-[#22C55E] font-semibold'
                            : sig.direction === 'SHORT'
                              ? 'text-[#EF4444] font-semibold'
                              : 'text-[#D97706]'
                        }
                      >
                        {sig.direction}
                      </span>
                      <span className="text-[#9CA3AF]">${sig.referencePrice}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-[#C8A24A]" />
              <h2 className="text-sm font-semibold text-[#F5F7FA]">ZK Gemini AI Intelligence</h2>
            </div>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Interpretação estruturada de indicadores, regimes e inconsistências diretamente do backend seguro, sempre subordinada ao Risk Shield.
            </p>
            <button
              type="button"
              onClick={() => setActivePage('ai-intelligence')}
              className="w-full py-2 px-3 bg-white/[0.05] border border-white/[0.1] rounded-md text-xs font-medium text-[#F5F7FA] hover:bg-white/[0.09] transition-colors"
            >
              Abrir Painel AI Intelligence
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
