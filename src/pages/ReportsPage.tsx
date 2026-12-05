import { useState } from 'react';
import { FileBarChart2 } from 'lucide-react';
import { useTerminal } from '../contexts/TerminalContext';

type PeriodTab = 'daily' | 'weekly' | 'monthly';

export function ReportsPage() {
  const { paperTrades, backtestRuns } = useTerminal();
  const [period, setPeriod] = useState<PeriodTab>('daily');

  const nowSec = Math.floor(Date.now() / 1000);
  const cutoff =
    period === 'daily'
      ? nowSec - 86400
      : period === 'weekly'
        ? nowSec - 7 * 86400
        : nowSec - 30 * 86400;

  const periodTrades = paperTrades.filter((t) => (t.closedAt?.seconds ?? nowSec) >= cutoff);

  const summarize = (list: typeof paperTrades) => {
    const net = list.reduce((a, b) => a + b.netPnl, 0);
    const costs = list.reduce((a, b) => a + b.costs, 0);
    const wins = list.filter((b) => b.netPnl > 0).length;
    return {
      count: list.length,
      net: Number(net.toFixed(2)),
      costs: Number(costs.toFixed(2)),
      winRate: list.length > 0 ? Number(((wins / list.length) * 100).toFixed(1)) : 0,
    };
  };

  const periodSummary = summarize(periodTrades);

  const groupBy = (keyFn: (t: (typeof paperTrades)[0]) => string) => {
    const map = new Map<string, typeof paperTrades>();
    for (const tr of paperTrades) {
      const k = keyFn(tr);
      const arr = map.get(k) ?? [];
      arr.push(tr);
      map.set(k, arr);
    }
    return Array.from(map.entries()).map(([group, list]) => ({
      group,
      ...summarize(list),
    }));
  };

  const byAsset = groupBy((t) => t.symbol);
  const byStrategy = groupBy((t) => t.strategy || 'MANUAL_SIMULATED');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F7FA]">Relatórios Quantitativos</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Consolidado real de operações simuladas e validações por período, ativo, estratégia e modelo
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#11141A] border border-white/[0.08] rounded-lg">
          {(
            [
              ['daily', 'Diário (24h)'],
              ['weekly', 'Semanal (7d)'],
              ['monthly', 'Mensal (30d)'],
            ] as [PeriodTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPeriod(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                period === id
                  ? 'bg-[#C8A24A] text-[#07080A]'
                  : 'text-[#9CA3AF] hover:text-[#F5F7FA]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Period KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Operações no Período', val: String(periodSummary.count) },
          { label: 'Resultado Líquido Simulado', val: `${periodSummary.net >= 0 ? '+' : ''}${periodSummary.net.toFixed(2)}` },
          { label: 'Custos Pagos (Taxas/Slip)', val: `${periodSummary.costs.toFixed(2)}` },
          { label: 'Taxa de Acerto', val: `${periodSummary.winRate}%` },
        ].map((k) => (
          <div key={k.label} className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5">
            <div className="text-xs text-[#9CA3AF]">{k.label}</div>
            <div className="text-xl font-bold font-mono-tabular text-[#F5F7FA] mt-1">{k.val}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* By Asset */}
        <div className="bg-[#11141A] border border-white/[0.08] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center gap-2 text-sm font-semibold text-[#F5F7FA]">
            <FileBarChart2 className="w-4 h-4 text-[#C8A24A]" />
            <span>Resultado por Ativo</span>
          </div>
          <table className="w-full text-left border-collapse text-xs font-mono-tabular">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] text-[#9CA3AF]">
                <th className="py-2.5 px-5 font-medium">Ativo</th>
                <th className="py-2.5 px-4 font-medium text-right">Trades</th>
                <th className="py-2.5 px-4 font-medium text-right">Acerto</th>
                <th className="py-2.5 px-5 font-medium text-right">PnL Líq.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {byAsset.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center font-sans text-[#6B7280]">
                    Sem dados por ativo.
                  </td>
                </tr>
              ) : (
                byAsset.map((r) => (
                  <tr key={r.group}>
                    <td className="py-2.5 px-5 font-sans font-semibold text-[#F5F7FA]">{r.group}</td>
                    <td className="py-2.5 px-4 text-right">{r.count}</td>
                    <td className="py-2.5 px-4 text-right">{r.winRate}%</td>
                    <td className={`py-2.5 px-5 text-right font-semibold ${r.net >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                      {r.net >= 0 ? '+' : ''}
                      {r.net.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* By Strategy / Model */}
        <div className="bg-[#11141A] border border-white/[0.08] rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/[0.08] flex items-center gap-2 text-sm font-semibold text-[#F5F7FA]">
            <FileBarChart2 className="w-4 h-4 text-[#C8A24A]" />
            <span>Resultado por Estratégia & Backtests ({backtestRuns.length})</span>
          </div>
          <table className="w-full text-left border-collapse text-xs font-mono-tabular">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] text-[#9CA3AF]">
                <th className="py-2.5 px-5 font-medium">Estratégia</th>
                <th className="py-2.5 px-4 font-medium text-right">Trades</th>
                <th className="py-2.5 px-4 font-medium text-right">Acerto</th>
                <th className="py-2.5 px-5 font-medium text-right">PnL Líq.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04]">
              {byStrategy.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center font-sans text-[#6B7280]">
                    Sem dados por estratégia.
                  </td>
                </tr>
              ) : (
                byStrategy.map((r) => (
                  <tr key={r.group}>
                    <td className="py-2.5 px-5 font-sans font-semibold text-[#F5F7FA]">{r.group}</td>
                    <td className="py-2.5 px-4 text-right">{r.count}</td>
                    <td className="py-2.5 px-4 text-right">{r.winRate}%</td>
                    <td className={`py-2.5 px-5 text-right font-semibold ${r.net >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                      {r.net >= 0 ? '+' : ''}
                      {r.net.toFixed(2)}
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
