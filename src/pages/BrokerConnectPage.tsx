import { useCallback, useEffect, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { CheckCircle2, Link2, Lock, RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTerminal } from '../contexts/TerminalContext';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { BrokerConnectorStatus, ProviderName, RiskValidationResult } from '../shared/types';

export function BrokerConnectPage() {
  const { user } = useAuth();
  const { tickers, paperAccount, riskConfig, recordAuditLog } = useTerminal();

  const [connectors, setConnectors] = useState<BrokerConnectorStatus[]>([]);
  const [loading, setLoading] = useState(false);

  // Semi-automatic authorization pipeline state
  const [provider, setProvider] = useState<ProviderName>('BINANCE');
  const [symbol, setSymbol] = useState('BTCUSDT');
  const [side, setSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [userAuthorized, setUserAuthorized] = useState(false);
  const [authResult, setAuthResult] = useState<string | null>(null);

  const loadConnectors = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ connectors: BrokerConnectorStatus[] }>('/api/broker/status');
      setConnectors(res.connectors);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConnectors();
  }, [loadConnectors]);

  const activeTicker = tickers[symbol];

  const handleAuthorizeSemiAuto = async () => {
    if (!user || !user.emailVerified) return;
    setAuthResult(null);

    const entryPrice = activeTicker?.lastPrice ?? 0;
    const sl = Number(stopLoss);
    if (!entryPrice || !sl) {
      setAuthResult('Informe um Stop Loss válido e verifique a cotação ao vivo antes de autorizar.');
      return;
    }

    // Step 4: Mandatory Risk Shield Validation
    const riskValidation = await apiFetch<RiskValidationResult>('/api/risk/validate', {
      method: 'POST',
      body: JSON.stringify({
        capital: paperAccount?.balance ?? 10000,
        symbol,
        side,
        entryPrice,
        stopLoss: sl,
        takeProfit: takeProfit ? Number(takeProfit) : undefined,
        currentDailyLossPct: 0,
        currentWeeklyLossPct: 0,
        currentDrawdownPct: 0,
        dailyTradesCount: 0,
        consecutiveLosses: 0,
        openPositionsCount: 0,
        currentExposurePct: 0,
        spreadBps: activeTicker?.spreadBps ?? 2,
        dataIsFresh: true,
        connectionHealthy: true,
        riskConfig,
      }),
    });

    if (!riskValidation.approved) {
      setAuthResult(`Bloqueado pelo Risk Shield: ${riskValidation.reasons.join(' ')}`);
      return;
    }

    const clientOrderId = `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

    // Step 7: Backend Order Gate with Idempotency
    const res = await apiFetch<{
      accepted: boolean;
      orderId: string;
      status: 'EXECUTED_SANDBOX' | 'REJECTED';
      message: string;
    }>('/api/broker/authorize-order', {
      method: 'POST',
      body: JSON.stringify({
        provider,
        clientOrderId,
        symbol,
        side,
        quantity: riskValidation.recommendedQty,
        entryPrice,
        stopLoss: sl,
        takeProfit: takeProfit ? Number(takeProfit) : undefined,
        userConfirmed: userAuthorized,
        riskValidation,
      }),
    });

    setAuthResult(res.message);

    try {
      await addDoc(collection(db, 'broker_orders'), {
        userId: user.uid,
        provider,
        clientOrderId,
        symbol,
        side,
        quantity: riskValidation.recommendedQty,
        stopLoss: sl,
        ...(takeProfit ? { takeProfit: Number(takeProfit) } : {}),
        authorizedByUser: true,
        status: res.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog('SEMI_AUTO_ORDER', 'BrokerConnect', `${provider} ${symbol} ${side} -> ${res.status}`);
    } catch (fsErr) {
      handleFirestoreError(fsErr, OperationType.CREATE, 'broker_orders');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F7FA]">ZK Broker Connect</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Execução real desabilitada por padrão · Segredos mantidos exclusivamente no servidor · Sem permissão de saque
          </p>
        </div>
        <button
          type="button"
          onClick={loadConnectors}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#11141A] border border-white/[0.1] text-xs font-medium text-[#F5F7FA] rounded-md"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#C8A24A] ${loading ? 'animate-spin' : ''}`} />
          <span>Verificar Conectores</span>
        </button>
      </div>

      {/* Safety Lock Banner */}
      <div className="p-4 rounded-lg bg-[#11141A] border border-[#C8A24A]/35 flex items-start gap-3 text-xs text-[#E5E7EB]">
        <Lock className="w-4 h-4 text-[#C8A24A] shrink-0 mt-0.5" />
        <div>
          <span className="font-semibold text-[#F5F7FA]">Trava Institucional Ativa:</span> Operações em dinheiro real permanecem bloqueadas. Todas as autorizações individuais são encaminhadas exclusivamente em modo SANDBOX/PAPER com chave de idempotência.
        </div>
      </div>

      {/* Connector Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {connectors.map((c) => (
          <div key={c.provider} className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#C8A24A]" />
                <h2 className="text-sm font-semibold text-[#F5F7FA]">{c.name}</h2>
              </div>
              <span
                className={`text-xs font-semibold ${
                  c.status === 'CONNECTED'
                    ? 'text-[#22C55E]'
                    : c.status === 'DISCONNECTED'
                      ? 'text-[#D97706]'
                      : 'text-[#9CA3AF]'
                }`}
              >
                {c.status}
              </span>
            </div>
            <p className="text-xs text-[#9CA3AF] leading-relaxed">{c.message}</p>
            <div className="text-[11px] text-[#6B7280] pt-2 border-t border-white/[0.06] flex justify-between">
              <span>Ambiente: {c.environment}</span>
              <span>Mercados: {c.supportedMarkets.join(', ')}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Semi-Automatic Authorization Flow */}
      <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-6 space-y-5">
        <div className="flex items-center gap-2 pb-3 border-b border-white/[0.06]">
          <ShieldCheck className="w-4 h-4 text-[#C8A24A]" />
          <h2 className="text-sm font-semibold text-[#F5F7FA]">
            Fluxo Semiautomático (Autorização Individual Obrigatória)
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Corretora (Sandbox)</label>
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as ProviderName)}
              className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs text-[#F5F7FA]"
            >
              <option value="BINANCE">Binance Spot Testnet</option>
              <option value="MT5">MetaTrader 5 Bridge</option>
              <option value="IBKR">Interactive Brokers</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Ativo</label>
            <input
              type="text"
              value={symbol}
              onChange={(e) => setSymbol(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Direção</label>
            <select
              value={side}
              onChange={(e) => setSide(e.target.value as 'LONG' | 'SHORT')}
              className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs text-[#F5F7FA]"
            >
              <option value="LONG">LONG</option>
              <option value="SHORT">SHORT</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Stop Loss</label>
            <input
              type="number"
              step="any"
              value={stopLoss}
              onChange={(e) => setStopLoss(e.target.value)}
              placeholder={activeTicker ? String((activeTicker.lastPrice * 0.985).toFixed(2)) : 'Obrigatório'}
              className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
            />
          </div>
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Take Profit</label>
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

        <label className="flex items-center gap-2.5 text-xs text-[#D1D5DB] cursor-pointer">
          <input
            type="checkbox"
            checked={userAuthorized}
            onChange={(e) => setUserAuthorized(e.target.checked)}
            className="rounded border-white/20 bg-[#0B0D11] accent-[#C8A24A]"
          />
          <span>
            Autorizo individualmente o encaminhamento desta ordem após validação do Risk Shield (ambiente SANDBOX).
          </span>
        </label>

        {authResult && (
          <div className="p-3.5 rounded-md bg-[#0B0D11] border border-white/[0.1] text-xs text-[#F5F7FA]">
            {authResult}
          </div>
        )}

        <button
          type="button"
          onClick={handleAuthorizeSemiAuto}
          disabled={!userAuthorized}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68] disabled:opacity-40"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Validar no Risk Shield & Encaminhar (Sandbox)</span>
        </button>
      </div>
    </div>
  );
}
