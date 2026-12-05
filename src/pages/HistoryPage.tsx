import { Download } from 'lucide-react';
import { useTerminal } from '../contexts/TerminalContext';

export function HistoryPage() {
  const { paperTrades, backtestRuns } = useTerminal();

  const exportCsv = () => {
    const header = 'symbol,side,quantity,entryPrice,exitPrice,costs,netPnl,strategy\n';
    const rows = paperTrades
      .map((t) =>
        [t.symbol, t.side, t.quantity, t.entryPrice, t.exitPrice, t.costs, t.netPnl, t.strategy || ''].join(','),
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `zk_vyron_paper_trades_${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F7FA]">Histórico Operacional</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Registro completo de operações simuladas encerradas e execuções de backtesting
          </p>
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={paperTrades.length === 0}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#11141A] border border-white/[0.1] text-xs font-medium text-[#F5F7FA] rounded-md hover:border-white/25 disabled:opacity-40"
        >
          <Download className="w-3.5 h-3.5 text-[#C8A24A]" />
          <span>Exportar CSV</span>
        </button>
      </div>

      {/* Closed Paper Trades */}
      <div className="bg-[#11141A] border border-white/[0.08] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08] text-sm font-semibold text-[#F5F7FA]">
          Operações Simuladas Encerradas (Paper Trading)
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono-tabular">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] text-[#9CA3AF]">
                <th className="py-2.5 px-4 font-medium">Ativo</th>
                <th className="py-2.5 px-4 font-medium">Lado</th>
                <th className="py-2.5 px-4 font-medium text-right">Qtd</th>
                <th className="py-2.5 px-4 font-medium text-right">Entrada</th>
                <th className="py-2.5 px-4 font-medium text-right">Saída</th>
                <th className="py-2.5 px-4 font-medium text-right">Custos</th>
                <th className="py-2.5 px-4 font-medium text-right">Resultado Líq.</th>
                <th className="py-2.5 px-5 font-medium">Estratégia</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {paperTrades.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center font-sans text-[#6B7280]">
                    Nenhuma operação encerrada no simulador ainda.
                  </td>
                </tr>
              ) : (
                paperTrades.map((tr) => (
                  <tr key={tr.id}>
                    <td className="py-3 px-4 font-sans font-semibold text-[#F5F7FA]">{tr.symbol}</td>
                    <td className={`py-3 px-4 font-semibold ${tr.side === 'LONG' ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                      {tr.side}
                    </td>
                    <td className="py-3 px-4 text-right">{tr.quantity}</td>
                    <td className="py-3 px-4 text-right">${tr.entryPrice}</td>
                    <td className="py-3 px-4 text-right">${tr.exitPrice}</td>
                    <td className="py-3 px-4 text-right text-[#9CA3AF]">${tr.costs}</td>
                    <td className={`py-3 px-4 text-right font-semibold ${tr.netPnl >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                      {tr.netPnl >= 0 ? '+' : ''}
                      {tr.netPnl.toFixed(2)}
                    </td>
                    <td className="py-3 px-5 font-sans text-[#9CA3AF]">{tr.strategy || '--'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Saved Backtest Runs */}
      <div className="bg-[#11141A] border border-white/[0.08] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08] text-sm font-semibold text-[#F5F7FA]">
          Execuções de Backtest Salvas
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono-tabular">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] text-[#9CA3AF]">
                <th className="py-2.5 px-4 font-medium">Ativo · TF</th>
                <th className="py-2.5 px-4 font-medium">Estratégia</th>
                <th className="py-2.5 px-4 font-medium text-right">Lucro OOS</th>
                <th className="py-2.5 px-4 font-medium text-right">Acerto</th>
                <th className="py-2.5 px-4 font-medium text-right">Profit Factor</th>
                <th className="py-2.5 px-4 font-medium text-right">Trades</th>
                <th className="py-2.5 px-5 font-medium text-right">Validação OOS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {backtestRuns.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center font-sans text-[#6B7280]">
                    Nenhum backtest salvo ainda.
                  </td>
                </tr>
              ) : (
                backtestRuns.map((run) => (
                  <tr key={run.id}>
                    <td className="py-3 px-4 font-sans font-semibold text-[#F5F7FA]">
                      {run.symbol} · {run.timeframe}
                    </td>
                    <td className="py-3 px-4 font-sans text-[#D1D5DB]">{run.strategyType}</td>
                    <td className={`py-3 px-4 text-right ${run.netProfit >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                      ${run.netProfit.toFixed(2)}
                    </td>
                    <td className="py-3 px-4 text-right">{run.winRate ?? 0}%</td>
                    <td className="py-3 px-4 text-right">{run.profitFactor ?? 0}</td>
                    <td className="py-3 px-4 text-right">{run.totalTrades}</td>
                    <td className={`py-3 px-5 text-right font-sans font-semibold ${run.isValidated ? 'text-[#22C55E]' : 'text-[#D97706]'}`}>
                      {run.isValidated ? 'Aprovado' : 'Reprovado'}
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
