import { useCallback, useEffect, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTerminal } from '../contexts/TerminalContext';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase';

interface AdminDiagnostics {
  serviceStatus: string;
  uptimeSeconds: number;
  nodeVersion: string;
  adapters: { provider: string; configured: boolean; status: string; details: string }[];
  geminiConfigured: boolean;
  realTradingEnabled: boolean;
  checkedAt: number;
}

export function AdminCenterPage() {
  const { user, isAdmin } = useAuth();
  const { auditLogs, recordAuditLog } = useTerminal();

  const [diag, setDiag] = useState<AdminDiagnostics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [globalKillSwitch, setGlobalKillSwitch] = useState(false);
  const [maxGlobalLeverage, setMaxGlobalLeverage] = useState(2);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const loadDiagnostics = useCallback(async () => {
    setError(null);
    try {
      const res = await apiFetch<AdminDiagnostics>('/api/admin/diagnostics');
      setDiag(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao consultar diagnóstico administrativo.');
    }
  }, []);

  useEffect(() => {
    if (isAdmin) loadDiagnostics();
  }, [isAdmin, loadDiagnostics]);

  if (!isAdmin) {
    return (
      <div className="p-8 bg-[#11141A] border border-[#DC2626]/30 rounded-lg text-sm text-[#FCA5A5]">
        Acesso negado: o Admin Center é validado exclusivamente no servidor e nas regras de segurança para administradores verificados.
      </div>
    );
  }

  const saveGlobalSettings = async () => {
    if (!user) return;
    setSavedMsg(null);
    try {
      await setDoc(doc(db, 'admin_settings', 'global'), {
        realTradingAllowed: false,
        globalKillSwitch,
        maxGlobalLeverage,
        maintenanceMode,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog(
        'UPDATE_ADMIN_SETTINGS',
        'AdminCenter',
        `globalKillSwitch=${globalKillSwitch}, maxLev=${maxGlobalLeverage}`,
      );
      setSavedMsg('Configurações globais de governança atualizadas.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'admin_settings/global');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#C8A24A]" />
            <h1 className="text-2xl font-bold text-[#F5F7FA]">ZK Admin Center</h1>
          </div>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Monitoramento de infraestrutura, saúde das APIs, governança global e trilha de auditoria imutável
          </p>
        </div>

        <button
          type="button"
          onClick={loadDiagnostics}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#11141A] border border-white/[0.1] text-xs font-medium text-[#F5F7FA] rounded-md"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#C8A24A]" />
          <span>Atualizar Diagnóstico</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-md bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      {savedMsg && (
        <div className="p-3.5 rounded-md bg-[#16A34A]/10 border border-[#16A34A]/30 text-xs text-[#86EFAC]">
          {savedMsg}
        </div>
      )}

      {diag && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-4">
            <div className="text-xs text-[#9CA3AF]">Saúde do Serviço</div>
            <div className="text-lg font-bold text-[#22C55E] mt-1">{diag.serviceStatus}</div>
            <div className="text-[11px] font-mono-tabular text-[#6B7280] mt-1">
              Uptime: {diag.uptimeSeconds}s · {diag.nodeVersion}
            </div>
          </div>
          <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-4">
            <div className="text-xs text-[#9CA3AF]">Gemini AI (Servidor)</div>
            <div className={`text-lg font-bold mt-1 ${diag.geminiConfigured ? 'text-[#22C55E]' : 'text-[#D97706]'}`}>
              {diag.geminiConfigured ? 'CONFIGURADA' : 'CHAVE AUSENTE'}
            </div>
            <div className="text-[11px] text-[#6B7280] mt-1">Modelo gemini-4-hydrogen</div>
          </div>
          <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-4">
            <div className="text-xs text-[#9CA3AF]">Execução Real</div>
            <div className="text-lg font-bold text-[#F5F7FA] mt-1">
              {diag.realTradingEnabled ? 'HABILITADA' : 'BLOQUEADA'}
            </div>
            <div className="text-[11px] text-[#6B7280] mt-1">Política padrão de segurança</div>
          </div>
          <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-4">
            <div className="text-xs text-[#9CA3AF]">Conectores de Dados</div>
            <div className="text-lg font-bold font-mono-tabular text-[#F5F7FA] mt-1">
              {diag.adapters.filter((a) => a.configured).length}/{diag.adapters.length}
            </div>
            <div className="text-[11px] text-[#6B7280] mt-1">Binance ativa · MT5/IBKR standby</div>
          </div>
        </div>
      )}

      {/* Global Governance */}
      <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-4">
        <h2 className="text-sm font-semibold text-[#F5F7FA]">Limites Globais da Plataforma</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center text-xs">
          <label className="flex items-center gap-2 text-[#D1D5DB]">
            <input
              type="checkbox"
              checked={globalKillSwitch}
              onChange={(e) => setGlobalKillSwitch(e.target.checked)}
              className="accent-[#DC2626]"
            />
            <span>Kill Switch Global</span>
          </label>
          <label className="flex items-center gap-2 text-[#D1D5DB]">
            <input
              type="checkbox"
              checked={maintenanceMode}
              onChange={(e) => setMaintenanceMode(e.target.checked)}
              className="accent-[#C8A24A]"
            />
            <span>Modo Manutenção</span>
          </label>
          <div>
            <label className="block text-[11px] text-[#9CA3AF] mb-1">Alavancagem Global Máx. (x)</label>
            <input
              type="number"
              min={1}
              max={10}
              value={maxGlobalLeverage}
              onChange={(e) => setMaxGlobalLeverage(Number(e.target.value))}
              className="w-full px-3 py-1.5 bg-[#0B0D11] border border-white/[0.1] rounded font-mono-tabular text-[#F5F7FA]"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={saveGlobalSettings}
          className="px-4 py-2 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68]"
        >
          Aplicar Governança Global
        </button>
      </div>

      {/* Audit Logs */}
      <div className="bg-[#11141A] border border-white/[0.08] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08] text-sm font-semibold text-[#F5F7FA]">
          Trilha de Auditoria Imutável
        </div>
        <div className="divide-y divide-white/[0.04] text-xs">
          {auditLogs.length === 0 ? (
            <div className="py-8 text-center text-[#6B7280]">Nenhum log registrado ainda.</div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular text-[#C8A24A] font-semibold">{log.action}</span>
                  <span className="text-[#9CA3AF]">{log.module}</span>
                  <span className="text-[#E5E7EB]">{log.details}</span>
                </div>
                <span className="font-mono-tabular text-[#6B7280]">{log.userId.slice(0, 10)}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
