import { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Briefcase, Camera } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTerminal } from '../contexts/TerminalContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { EnvironmentIndicator } from '../components/EnvironmentBadge';

export function PortfolioPage() {
  const { user } = useAuth();
  const { paperAccount, paperPositions, tickers, recordAuditLog } = useTerminal();
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const openPositions = paperPositions.filter((p) => p.status === 'OPEN');
  const totalNotional = openPositions.reduce(
    (acc, p) => acc + p.quantity * (tickers[p.symbol]?.lastPrice ?? p.entryPrice),
    0,
  );
  const equity = paperAccount?.equity ?? 10000;
  const initialCap = paperAccount?.initialCapital ?? 10000;
  const drawdownPct =
    equity < initialCap && initialCap > 0 ? ((initialCap - equity) / initialCap) * 100 : 0;

  const handleSnapshot = async () => {
    if (!user || !user.emailVerified) return;
    try {
      await addDoc(collection(db, 'portfolio_snapshots'), {
        userId: user.uid,
        portfolioId: `port_${user.uid}`,
        equity,
        drawdownPct: Number(drawdownPct.toFixed(2)),
        recordedAt: serverTimestamp(),
      });
      await recordAuditLog('PORTFOLIO_SNAPSHOT', 'Portfolio', `Equity=${equity}, DD=${drawdownPct.toFixed(2)}%`);
      setSavedMsg('Snapshot consolidado registrado em portfolio_snapshots.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'portfolio_snapshots');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-[#F5F7FA]">Portfólio & Exposição</h1>
            <EnvironmentIndicator status="SIMULATED" />
          </div>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Alocação atual e exposição nocional da conta simulada Paper Trading
          </p>
        </div>

        <button
          type="button"
          onClick={handleSnapshot}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#11141A] border border-white/[0.1] text-xs font-medium text-[#F5F7FA] rounded-md hover:border-white/25"
        >
          <Camera className="w-3.5 h-3.5 text-[#C8A24A]" />
          <span>Registrar Snapshot</span>
        </button>
      </div>

      {savedMsg && (
        <div className="p-3.5 rounded-md bg-[#16A34A]/10 border border-[#16A34A]/30 text-xs text-[#86EFAC]">
          {savedMsg}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5">
          <div className="text-xs text-[#9CA3AF]">Patrimônio Total (Simulado)</div>
          <div className="text-2xl font-bold font-mono-tabular text-[#F5F7FA] mt-1">
            {equity.toFixed(2)} {paperAccount?.currency ?? 'USDT'}
          </div>
        </div>
        <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5">
          <div className="text-xs text-[#9CA3AF]">Exposição Nocional Aberta</div>
          <div className="text-2xl font-bold font-mono-tabular text-[#F5F7FA] mt-1">
            ${totalNotional.toFixed(2)}
          </div>
        </div>
        <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5">
          <div className="text-xs text-[#9CA3AF]">Alavancagem Efetiva</div>
          <div className="text-2xl font-bold font-mono-tabular text-[#C8A24A] mt-1">
            {equity > 0 ? (totalNotional / equity).toFixed(2) : '0.00'}x
          </div>
        </div>
      </div>

      <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-[#C8A24A]" />
          <h2 className="text-sm font-semibold text-[#F5F7FA]">Composição por Ativo</h2>
        </div>

        {openPositions.length === 0 ? (
          <p className="text-xs text-[#6B7280] py-6 text-center">
            100% em liquidez ({paperAccount?.currency ?? 'USDT'}). Nenhuma exposição ativa no momento.
          </p>
        ) : (
          <div className="space-y-3">
            {openPositions.map((pos) => {
              const mark = tickers[pos.symbol]?.lastPrice ?? pos.entryPrice;
              const notional = pos.quantity * mark;
              const pct = totalNotional > 0 ? (notional / totalNotional) * 100 : 0;
              return (
                <div key={pos.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono-tabular">
                    <span className="font-sans font-semibold text-[#F5F7FA]">
                      {pos.symbol} ({pos.side})
                    </span>
                    <span className="text-[#D1D5DB]">
                      ${notional.toFixed(2)} ({pct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-1.5 bg-[#0B0D11] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#C8A24A]"
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
