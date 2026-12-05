import React, { useState } from 'react';
import { RotateCcw, ShieldAlert, XCircle } from 'lucide-react';
import { useTerminal } from '../contexts/TerminalContext';
import { EnvironmentIndicator } from '../components/EnvironmentBadge';

export function PaperTradingPage() {
  const {
    catalog,
    tickers,
    paperAccount,
    paperPositions,
    paperTrades,
    executePaperOrder,
    closePaperPosition,
    resetPaperAccount,
  } = useTerminal();

  const supported = catalog.filter((a) => a.supported);
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [side, setSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetCapital, setResetCapital] = useState(10000);
  const [resetCurrency, setResetCurrency] = useState<'USDT' | 'USD' | 'BRL'>('USDT');

  const activeTicker = tickers[symbol];
  const openPositions = paperPositions.filter((p) => p.status === 'OPEN');
  const totalNetPnl = paperTrades.reduce((acc, t) => acc + t.netPnl, 0);
  const wins = paperTrades.filter((t) => t.netPnl > 0).length;
  const winRate = paperTrades.length > 0 ? (wins / paperTrades.length) * 100 : 0;

  // Unrealized PnL using live Binance quotes
  const unrealizedPnl = openPositions.reduce((acc, pos) => {
    const tk = tickers[pos.symbol];
    if (!tk) return acc;
    const mark = tk.lastPrice;
    const pnl =
      pos.side === 'LONG'
        ? (mark - pos.entryPrice) * pos.quantity
        : (pos.entryPrice - mark) * pos.quantity;
    return acc + pnl;
  }, 0);

  const liveEquity = (paperAccount?.balance ?? 10000) + unrealizedPnl;
  const initialCap = paperAccount?.initialCapital ?? 10000;
  const drawdownPct =
    liveEquity < initialCap && initialCap > 0
      ? ((initialCap - liveEquity) / initialCap) * 100
      : 0;

  const autoFillStops = (dir: 'LONG' | 'SHORT') => {
    if (!activeTicker) return;
    const p = activeTicker.lastPrice;
    if (dir === 'LONG') {
      setStopLoss((p * 0.985).toFixed(2));
      setTakeProfit((p * 1.03).toFixed(2));
    } else {
      setStopLoss((p * 1.015).toFixed(2));
      setTakeProfit((p * 0.97).toFixed(2));
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const slNum = Number(stopLoss);
      const tpNum = takeProfit ? Number(takeProfit) : undefined;
      const res = await executePaperOrder({
        symbol,
        side,
        stopLoss: slNum,
        takeProfit: tpNum,
        strategy: 'MANUAL_SIMULATED',
      });
      setFeedback(res.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[#F5F7FA]">ZK Paper Trading</h1>
            <EnvironmentIndicator status="SIMULATED" />
          </div>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Todos os saldos e resultados são simulados com preços reais da Binance, spread, comissão (10 bps) e slippage (5 bps).
          </p>
        </div>

        <button
          type="button"
          onClick={() => setResetOpen(true)}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#11141A] border border-white/[0.1] text-xs font-medium text-[#F5F7FA] rounded-md hover:border-white/25"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#C8A24A]" />
          <span>Reiniciar Simulador</span>
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          { label: 'Saldo Virtual', val: `${(paperAccount?.balance ?? 0).toFixed(2)} ${paperAccount?.currency ?? 'USDT'}` },
          { label: 'Patrimônio Estimado', val: `${liveEquity.toFixed(2)} ${paperAccount?.currency ?? 'USDT'}` },
          { label: 'PnL Aberto / Fechado', val: `${unrealizedPnl >= 0 ? '+' : ''}${unrealizedPnl.toFixed(2)} / ${totalNetPnl >= 0 ? '+' : ''}${totalNetPnl.toFixed(2)}` },
          { label: 'Drawdown Simulado', val: `${drawdownPct.toFixed(2)}%` },
          { label: 'Taxa de Acerto', val: `${winRate.toFixed(1)}% (${paperTrades.length})` },
        ].map((k) => (
          <div key={k.label} className="bg-[#11141A] border border-white/[0.08] rounded-lg p-4">
            <div className="text-[11px] text-[#9CA3AF]">{k.label}</div>
            <div className="text-base font-bold font-mono-tabular text-[#F5F7FA] mt-1">
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {feedback && (
        <div className="p-3.5 rounded-md bg-[#11141A] border border-[#C8A24A]/40 text-xs text-[#F5F7FA]">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Order Ticket */}
        <form
          onSubmit={handleSubmitOrder}
          className="lg:col-span-4 bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F5F7FA]">Boleta Simulada (Risk Shield Ativo)</h2>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-[#D1D5DB]">Ativo</label>
            <select
              value={symbol}
              onChange={(e) => {
                setSymbol(e.target.value);
                setStopLoss('');
                setTakeProfit('');
              }}
              className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs text-[#F5F7FA]"
            >
              {supported.map((a) => (
                <option key={a.symbol} value={a.symbol}>
                  {a.symbol}
                </option>
              ))}
            </select>
            <div className="text-[11px] font-mono-tabular text-[#9CA3AF]">
              Bid/Ask: {activeTicker ? `$${activeTicker.bidPrice} / $${activeTicker.askPrice}` : 'Indisponível'}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {(['LONG', 'SHORT'] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => {
                  setSide(dir);
                  autoFillStops(dir);
                }}
                className={`py-2 text-xs font-semibold rounded-md border transition-colors ${
                  side === dir
                    ? dir === 'LONG'
                      ? 'bg-[#16A34A]/20 border-[#22C55E] text-[#22C55E]'
                      : 'bg-[#DC2626]/20 border-[#EF4444] text-[#EF4444]'
                    : 'bg-[#0B0D11] border-white/[0.08] text-[#9CA3AF]'
                }`}
              >
                {dir}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#D1D5DB] mb-1">Stop Loss (Obrigatório)</label>
              <input
                type="number"
                step="any"
                required
                value={stopLoss}
                onChange={(e) => setStopLoss(e.target.value)}
                placeholder="Ex.: 88500"
                className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#D1D5DB] mb-1">Take Profit</label>
              <input
                type="number"
                step="any"
                value={takeProfit}
                onChange={(e) => setTakeProfit(e.target.value)}
                placeholder="Opcional"
                className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => autoFillStops(side)}
            className="text-[11px] text-[#C8A24A] hover:underline"
          >
            Calcular SL (-1.5%) / TP (+3.0%) com base no preço atual
          </button>

          <p className="text-[11px] text-[#9CA3AF] flex items-start gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#C8A24A]" />
            <span>
              O tamanho da posição será calculado automaticamente pelo Risk Shield conforme seu risco por operação.
            </span>
          </p>

          <button
            type="submit"
            disabled={busy || !activeTicker}
            className="w-full py-2.5 px-4 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68] disabled:opacity-50"
          >
            {busy ? 'Validando & Executando...' : `Enviar Ordem Simulada (${side})`}
          </button>
        </form>

        {/* Open Positions Table */}
        <div className="lg:col-span-8 bg-[#11141A] border border-white/[0.08] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F5F7FA]">
              Posições Abertas (Ambiente Simulado)
            </h2>
            <span className="text-xs font-mono-tabular text-[#9CA3AF]">
              {openPositions.length} abertas
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs font-mono-tabular">
              <thead>
                <tr className="border-b border-white/[0.06] text-[11px] text-[#9CA3AF]">
                  <th className="py-2.5 px-4 font-medium">Ativo</th>
                  <th className="py-2.5 px-4 font-medium">Lado</th>
                  <th className="py-2.5 px-4 font-medium text-right">Qtd</th>
                  <th className="py-2.5 px-4 font-medium text-right">Entrada</th>
                  <th className="py-2.5 px-4 font-medium text-right">Atual</th>
                  <th className="py-2.5 px-4 font-medium text-right">SL / TP</th>
                  <th className="py-2.5 px-4 font-medium text-right">PnL Não Realiz.</th>
                  <th className="py-2.5 px-5 font-medium text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {openPositions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center font-sans text-[#6B7280]">
                      Nenhuma posição aberta no simulador.
                    </td>
                  </tr>
                ) : (
                  openPositions.map((pos) => {
                    const mark = tickers[pos.symbol]?.lastPrice ?? pos.entryPrice;
                    const pnl =
                      pos.side === 'LONG'
                        ? (mark - pos.entryPrice) * pos.quantity
                        : (pos.entryPrice - mark) * pos.quantity;
                    return (
                      <tr key={pos.id}>
                        <td className="py-3 px-4 font-sans font-semibold text-[#F5F7FA]">
                          {pos.symbol}
                        </td>
                        <td
                          className={`py-3 px-4 font-semibold ${
                            pos.side === 'LONG' ? 'text-[#22C55E]' : 'text-[#EF4444]'
                          }`}
                        >
                          {pos.side}
                        </td>
                        <td className="py-3 px-4 text-right">{pos.quantity}</td>
                        <td className="py-3 px-4 text-right">${pos.entryPrice}</td>
                        <td className="py-3 px-4 text-right">${mark}</td>
                        <td className="py-3 px-4 text-right text-[#9CA3AF]">
                          ${pos.stopLoss} / {pos.takeProfit ? `$${pos.takeProfit}` : '--'}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-semibold ${
                            pnl >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                          }`}
                        >
                          {pnl >= 0 ? '+' : ''}
                          {pnl.toFixed(2)}
                        </td>
                        <td className="py-3 px-5 text-right font-sans">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await closePaperPosition(pos);
                              setFeedback(res.message);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#DC2626]/15 border border-[#DC2626]/40 rounded text-[11px] text-[#FCA5A5] hover:bg-[#DC2626]/25"
                          >
                            <XCircle className="w-3 h-3" />
                            <span>Encerrar</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Reset Confirmation Modal */}
      {resetOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-[#11141A] border border-white/10 rounded-lg p-6 space-y-4">
            <h3 className="text-base font-bold text-[#F5F7FA]">Confirmar Reinício do Simulador</h3>
            <p className="text-xs text-[#9CA3AF]">
              Todas as posições abertas serão marcadas como fechadas e o saldo simulado será redefinido.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#D1D5DB] mb-1">Capital Inicial</label>
                <input
                  type="number"
                  min={100}
                  value={resetCapital}
                  onChange={(e) => setResetCapital(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#D1D5DB] mb-1">Moeda Virtual</label>
                <select
                  value={resetCurrency}
                  onChange={(e) => setResetCurrency(e.target.value as 'USDT' | 'USD' | 'BRL')}
                  className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs text-[#F5F7FA]"
                >
                  <option value="USDT">USDT</option>
                  <option value="USD">USD</option>
                  <option value="BRL">BRL</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetOpen(false)}
                className="px-4 py-2 text-xs text-[#9CA3AF] hover:text-[#F5F7FA]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  await resetPaperAccount(resetCapital, resetCurrency);
                  setResetOpen(false);
                  setFeedback(`Simulador reiniciado com ${resetCapital} ${resetCurrency}.`);
                }}
                className="px-4 py-2 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68]"
              >
                Confirmar Reinício
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
