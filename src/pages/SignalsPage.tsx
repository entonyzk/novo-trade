import { useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Play, XCircle } from 'lucide-react';
import { useTerminal, type SignalDoc } from '../contexts/TerminalContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

export function SignalsPage() {
  const { signals, executePaperOrder, setActivePage } = useTerminal();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const updateSignalStatus = async (sig: SignalDoc, status: SignalDoc['status']) => {
    try {
      await updateDoc(doc(db, 'trading_signals', sig.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      setStatusMsg(`Sinal ${sig.symbol} atualizado para ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `trading_signals/${sig.id}`);
    }
  };

  const simulateFromSignal = async (sig: SignalDoc) => {
    if (sig.direction === 'WAIT' || !sig.stopLoss) {
      setStatusMsg('Sinais WAIT ou sem Stop Loss válido não podem ser simulados.');
      return;
    }
    const res = await executePaperOrder({
      symbol: sig.symbol,
      side: sig.direction,
      stopLoss: sig.stopLoss,
      takeProfit: sig.takeProfit,
      strategy: sig.modelName || 'SIGNAL_EXECUTION',
      signalId: sig.id,
    });
    setStatusMsg(res.message);
    if (res.ok && sig.status === 'ACTIVE') {
      await updateSignalStatus(sig, 'EXECUTED');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F7FA]">Sinais Quantitativos</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Registro persistente de recomendações geradas e acompanhamento de estado operacional
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActivePage('scanner')}
          className="px-4 py-2 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68] transition-colors"
        >
          Gerar Novos Sinais no Scanner
        </button>
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-md bg-[#11141A] border border-[#C8A24A]/40 text-xs text-[#F5F7FA]">
          {statusMsg}
        </div>
      )}

      <div className="bg-[#11141A] border border-white/[0.08] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-[11px] text-[#9CA3AF]">
                <th className="py-3 px-4 font-medium">Ativo</th>
                <th className="py-3 px-4 font-medium">Direção</th>
                <th className="py-3 px-4 font-medium text-right">Preço Ref.</th>
                <th className="py-3 px-4 font-medium text-right">Stop Loss</th>
                <th className="py-3 px-4 font-medium text-right">Take Profit</th>
                <th className="py-3 px-4 font-medium">Estado</th>
                <th className="py-3 px-4 font-medium">Modelo</th>
                <th className="py-3 px-5 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04] text-xs font-mono-tabular">
              {signals.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center font-sans text-[#6B7280]">
                    Nenhum sinal salvo no Firestore. Utilize o Scanner para salvar sinais.
                  </td>
                </tr>
              ) : (
                signals.map((sig) => (
                  <tr key={sig.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 px-4 font-sans font-semibold text-[#F5F7FA]">
                      {sig.symbol}
                      <span className="ml-2 text-[11px] font-normal text-[#9CA3AF]">
                        {sig.timeframe || '15m'}
                      </span>
                    </td>
                    <td
                      className={`py-3 px-4 font-semibold ${
                        sig.direction === 'LONG'
                          ? 'text-[#22C55E]'
                          : sig.direction === 'SHORT'
                            ? 'text-[#EF4444]'
                            : 'text-[#D97706]'
                      }`}
                    >
                      {sig.direction}
                    </td>
                    <td className="py-3 px-4 text-right">${sig.referencePrice}</td>
                    <td className="py-3 px-4 text-right text-[#EF4444]">
                      {sig.stopLoss ? `$${sig.stopLoss}` : '--'}
                    </td>
                    <td className="py-3 px-4 text-right text-[#22C55E]">
                      {sig.takeProfit ? `$${sig.takeProfit}` : '--'}
                    </td>
                    <td className="py-3 px-4 font-sans text-[#D1D5DB]">{sig.status}</td>
                    <td className="py-3 px-4 font-sans text-[#9CA3AF] max-w-[200px] truncate">
                      {sig.modelName || 'ZK Quant'}
                    </td>
                    <td className="py-3 px-5 text-right font-sans whitespace-nowrap space-x-2">
                      {sig.status === 'ACTIVE' && sig.direction !== 'WAIT' && (
                        <button
                          type="button"
                          onClick={() => simulateFromSignal(sig)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#C8A24A]/15 border border-[#C8A24A]/30 rounded text-[11px] text-[#DFBE68] hover:bg-[#C8A24A]/25"
                        >
                          <Play className="w-3 h-3" />
                          <span>Simular</span>
                        </button>
                      )}
                      {sig.status === 'ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => updateSignalStatus(sig, 'INVALIDATED')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-white/[0.04] border border-white/[0.08] rounded text-[11px] text-[#9CA3AF] hover:text-[#EF4444]"
                        >
                          <XCircle className="w-3 h-3" />
                          <span>Invalidar</span>
                        </button>
                      )}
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
