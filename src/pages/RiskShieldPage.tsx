import React, { useEffect, useState } from 'react';
import { Power, Save, ShieldAlert } from 'lucide-react';
import { useTerminal } from '../contexts/TerminalContext';
import { apiFetch } from '../lib/firebase';
import type { RiskConfig, RiskValidationResult } from '../shared/types';

export function RiskShieldPage() {
  const { riskConfig, updateRiskConfig, toggleKillSwitch, riskEvents, paperAccount } = useTerminal();
  const [form, setForm] = useState<RiskConfig>(riskConfig);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // Position sizing preview calculator
  const [simEntry, setSimEntry] = useState(90000);
  const [simStop, setSimStop] = useState(88500);
  const [simSide, setSimSide] = useState<'LONG' | 'SHORT'>('LONG');
  const [simResult, setSimResult] = useState<RiskValidationResult | null>(null);

  useEffect(() => {
    setForm(riskConfig);
  }, [riskConfig]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavedMsg(null);
    await updateRiskConfig(form);
    setSavedMsg('Limites do Risk Shield salvos e aplicados imediatamente.');
  };

  const handleTestSizing = async () => {
    const res = await apiFetch<RiskValidationResult>('/api/risk/validate', {
      method: 'POST',
      body: JSON.stringify({
        capital: paperAccount?.balance ?? 10000,
        symbol: 'BTCUSDT',
        side: simSide,
        entryPrice: simEntry,
        stopLoss: simStop,
        currentDailyLossPct: 0,
        currentWeeklyLossPct: 0,
        currentDrawdownPct: 0,
        dailyTradesCount: 0,
        consecutiveLosses: 0,
        openPositionsCount: 0,
        currentExposurePct: 0,
        spreadBps: 2,
        dataIsFresh: true,
        connectionHealthy: true,
        riskConfig: form,
      }),
    });
    setSimResult(res);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F7FA]">ZK Risk Shield</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Módulo soberano de gerenciamento de risco. Nenhum modelo de IA ou estratégia pode ignorar estas travas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => toggleKillSwitch(!riskConfig.killSwitchActive)}
          className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md border transition-colors ${
            riskConfig.killSwitchActive
              ? 'bg-[#DC2626] border-[#EF4444] text-white'
              : 'bg-[#11141A] border-[#DC2626]/50 text-[#FCA5A5] hover:bg-[#DC2626]/15'
          }`}
        >
          <Power className="w-3.5 h-3.5" />
          <span>
            {riskConfig.killSwitchActive ? 'Desativar Kill Switch' : 'Acionar Kill Switch de Emergência'}
          </span>
        </button>
      </div>

      {savedMsg && (
        <div className="p-3.5 rounded-md bg-[#16A34A]/10 border border-[#16A34A]/30 text-xs text-[#86EFAC]">
          {savedMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Parameters Form */}
        <form
          onSubmit={handleSave}
          className="lg:col-span-7 bg-[#11141A] border border-white/[0.08] rounded-lg p-6 space-y-5"
        >
          <div className="flex items-center gap-2 pb-3 border-b border-white/[0.06]">
            <ShieldAlert className="w-4 h-4 text-[#C8A24A]" />
            <h2 className="text-sm font-semibold text-[#F5F7FA]">Parâmetros de Proteção de Capital</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {[
              { key: 'riskPerTradePct', label: 'Risco por Operação (%)', min: 0.1, max: 10, step: 0.1 },
              { key: 'maxDailyLossPct', label: 'Perda Máx. Diária (%)', min: 0.5, max: 25, step: 0.5 },
              { key: 'maxWeeklyLossPct', label: 'Perda Máx. Semanal (%)', min: 1, max: 40, step: 0.5 },
              { key: 'maxDrawdownPct', label: 'Drawdown Máximo (%)', min: 1, max: 50, step: 0.5 },
              { key: 'maxDailyTrades', label: 'Máx. Operações / Dia', min: 1, max: 100, step: 1 },
              { key: 'maxConsecutiveLosses', label: 'Perdas Consecutivas Máx.', min: 1, max: 20, step: 1 },
              { key: 'maxMarketExposurePct', label: 'Exposição Máx. Mercado (%)', min: 5, max: 100, step: 5 },
              { key: 'maxOpenPositions', label: 'Posições Abertas Máx.', min: 1, max: 20, step: 1 },
              { key: 'maxLeverage', label: 'Alavancagem Máxima (x)', min: 1, max: 10, step: 0.5 },
            ].map((field) => (
              <div key={field.key}>
                <label className="block text-[11px] text-[#9CA3AF] mb-1">{field.label}</label>
                <input
                  type="number"
                  min={field.min}
                  max={field.max}
                  step={field.step}
                  value={form[field.key as keyof RiskConfig] as number}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      [field.key]: Number(e.target.value),
                    }))
                  }
                  className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68]"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Salvar Políticas de Risco</span>
          </button>
        </form>

        {/* Sizing Simulator */}
        <div className="lg:col-span-5 bg-[#11141A] border border-white/[0.08] rounded-lg p-6 space-y-4">
          <h2 className="text-sm font-semibold text-[#F5F7FA] pb-3 border-b border-white/[0.06]">
            Calculadora de Dimensionamento (Backend)
          </h2>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-[#9CA3AF] mb-1">Direção</label>
              <select
                value={simSide}
                onChange={(e) => setSimSide(e.target.value as 'LONG' | 'SHORT')}
                className="w-full px-2.5 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs text-[#F5F7FA]"
              >
                <option value="LONG">LONG</option>
                <option value="SHORT">SHORT</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-[#9CA3AF] mb-1">Entrada</label>
              <input
                type="number"
                value={simEntry}
                onChange={(e) => setSimEntry(Number(e.target.value))}
                className="w-full px-2.5 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[#9CA3AF] mb-1">Stop Loss</label>
              <input
                type="number"
                value={simStop}
                onChange={(e) => setSimStop(Number(e.target.value))}
                className="w-full px-2.5 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs font-mono-tabular text-[#F5F7FA]"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={handleTestSizing}
            className="w-full py-2 px-4 bg-[#1D222C] border border-white/[0.1] text-xs font-semibold text-[#F5F7FA] rounded-md hover:bg-[#272E3B]"
          >
            Validar Dimensionamento
          </button>

          {simResult && (
            <div className="p-4 rounded-md bg-[#0B0D11] border border-white/[0.08] space-y-2 text-xs font-mono-tabular">
              <div className={`font-sans font-semibold ${simResult.approved ? 'text-[#22C55E]' : 'text-[#EF4444]'}`}>
                {simResult.approved ? 'APROVADO PELO RISK SHIELD' : 'BLOQUEADO PELO RISK SHIELD'}
              </div>
              {simResult.reasons.map((r, i) => (
                <p key={i} className="font-sans text-[#FCA5A5]">{r}</p>
              ))}
              <div className="flex justify-between">
                <span className="font-sans text-[#9CA3AF]">Quantidade Sugerida</span>
                <span>{simResult.recommendedQty}</span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-[#9CA3AF]">Nocional / Alavancagem</span>
                <span>${simResult.positionNotional} ({simResult.effectiveLeverage}x)</span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-[#9CA3AF]">Perda Máx. c/ Custos</span>
                <span className="text-[#EF4444]">${simResult.maxLossAmount}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Risk Events Log */}
      <div className="bg-[#11141A] border border-white/[0.08] rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08] text-sm font-semibold text-[#F5F7FA]">
          Eventos e Bloqueios Registrados
        </div>
        <div className="divide-y divide-white/[0.04] text-xs">
          {riskEvents.length === 0 ? (
            <div className="py-8 text-center text-[#6B7280]">Nenhum evento de risco registrado.</div>
          ) : (
            riskEvents.map((ev) => (
              <div key={ev.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <span className="font-mono-tabular font-semibold text-[#C8A24A]">{ev.eventType}</span>
                  <span className="text-[#D1D5DB]">{ev.reason}</span>
                </div>
                <span className="text-[#6B7280] font-mono-tabular">
                  {ev.symbol || '--'}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
