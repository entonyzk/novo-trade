import React, { useState } from 'react';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { BarChart3, FlaskConical, Plus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTerminal } from '../contexts/TerminalContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { StrategyType } from '../shared/types';

const INITIAL_STRATEGIES: {
  type: StrategyType;
  name: string;
  desc: string;
}[] = [
  { type: 'EMA_CROSS', name: 'Cruzamento de Médias (EMA)', desc: 'Cruzamento causal EMA rápida/lenta sem viés futuro.' },
  { type: 'RSI_TREND', name: 'RSI com Confirmação de Tendência', desc: 'Pullbacks de RSI alinhados à tendência da EMA 50.' },
  { type: 'MACD_VOL', name: 'MACD com Filtro de Volatilidade', desc: 'Sinais de histograma MACD filtrados por ATR mínimo.' },
  { type: 'BREAKOUT', name: 'Rompimento de Canal', desc: 'Rompimento de máxima/mínima de N períodos com RVOL elevado.' },
  { type: 'VWAP_VOLUME', name: 'VWAP com Volume', desc: 'Deslocamento acima/abaixo do VWAP validado por volume relativo.' },
  { type: 'MOMENTUM', name: 'Momentum Quantitativo', desc: 'Taxa de variação direcional com filtro ADX >= 20.' },
  { type: 'MEAN_REVERSION', name: 'Reversão à Média', desc: 'Extremos de Bandas de Bollinger + RSI em baixa tendência.' },
  { type: 'TREND_FOLLOWING', name: 'Acompanhamento de Tendência', desc: 'Tendência estruturada com ADX >= 23 e DI+/DI-.' },
];

export function StrategyLabPage() {
  const { user } = useAuth();
  const { strategies, setActivePage, recordAuditLog } = useTerminal();

  const [name, setName] = useState('');
  const [type, setType] = useState<StrategyType>('EMA_CROSS');
  const [description, setDescription] = useState('');
  const [paramsSummary, setParamsSummary] = useState('fast=9, slow=21, sl=2%, tp=4%');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified || !name.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const ref = await addDoc(collection(db, 'strategies'), {
        userId: user.uid,
        name: name.trim().slice(0, 100),
        type,
        description: description.trim().slice(0, 1000),
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'strategy_versions'), {
        userId: user.uid,
        strategyId: ref.id,
        version: 'v1.0.0',
        paramsSummary: paramsSummary.trim().slice(0, 500),
        createdAt: serverTimestamp(),
      });
      await recordAuditLog('CREATE_STRATEGY', 'StrategyLab', `${name.trim()} (${type})`);
      setName('');
      setDescription('');
      setMsg('Estratégia e versão v1.0.0 registradas no Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'strategies');
    } finally {
      setBusy(false);
    }
  };

  const toggleStrategyActive = async (id: string, current: boolean) => {
    try {
      await updateDoc(doc(db, 'strategies', id), {
        active: !current,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `strategies/${id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F7FA]">ZK Strategy Lab</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Catálogo de 8 arquiteturas quantitativas iniciais e versionamento de estratégias do operador
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActivePage('backtesting')}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68]"
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Ir para Backtesting</span>
        </button>
      </div>

      {msg && (
        <div className="p-3.5 rounded-md bg-[#16A34A]/10 border border-[#16A34A]/30 text-xs text-[#86EFAC]">
          {msg}
        </div>
      )}

      {/* 8 Base Quantitative Strategies */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {INITIAL_STRATEGIES.map((st, idx) => (
          <div
            key={st.type}
            className="bg-[#11141A] border border-white/[0.08] rounded-lg p-4 flex flex-col justify-between space-y-3"
          >
            <div>
              <div className="text-[11px] font-mono-tabular text-[#C8A24A]">
                0{idx + 1}. {st.type}
              </div>
              <h2 className="text-sm font-semibold text-[#F5F7FA] mt-1">{st.name}</h2>
              <p className="text-xs text-[#9CA3AF] mt-1.5 leading-relaxed">{st.desc}</p>
            </div>
            <button
              type="button"
              onClick={() => setActivePage('backtesting')}
              className="w-full py-1.5 px-3 bg-white/[0.04] border border-white/[0.08] rounded text-xs text-[#F5F7FA] hover:bg-white/[0.08] transition-colors"
            >
              Testar no Backtesting
            </button>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Create Custom Strategy Version */}
        <form
          onSubmit={handleCreate}
          className="lg:col-span-5 bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-[#C8A24A]" />
            <h2 className="text-sm font-semibold text-[#F5F7FA]">Registrar Nova Estratégia</h2>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-[#D1D5DB]">Nome da Estratégia</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: BTC Tendência Conservadora"
              className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded-md text-xs text-[#F5F7FA]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-[#D1D5DB]">Motor Base</label>
            <select
              value={type}
              onChange={(e) => setType(e.target.value as StrategyType)}
              className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded-md text-xs text-[#F5F7FA]"
            >
              {INITIAL_STRATEGIES.map((st) => (
                <option key={st.type} value={st.type}>
                  {st.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-[#D1D5DB]">Parâmetros da Versão v1.0.0</label>
            <input
              type="text"
              value={paramsSummary}
              onChange={(e) => setParamsSummary(e.target.value)}
              className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded-md text-xs font-mono-tabular text-[#F5F7FA]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs text-[#D1D5DB]">Notas Técnicas</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Hipótese estatística e restrições de regime..."
              className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded-md text-xs text-[#F5F7FA]"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68] inline-flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{busy ? 'Salvando...' : 'Salvar Estratégia'}</span>
          </button>
        </form>

        {/* Saved Strategies List */}
        <div className="lg:col-span-7 bg-[#11141A] border border-white/[0.08] rounded-lg p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#F5F7FA]">Suas Estratégias Registradas</h2>
          {strategies.length === 0 ? (
            <p className="text-xs text-[#6B7280] py-8 text-center">
              Nenhuma estratégia personalizada salva ainda.
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {strategies.map((st) => (
                <div key={st.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-xs font-semibold text-[#F5F7FA]">{st.name}</div>
                    <div className="text-[11px] text-[#9CA3AF] mt-0.5">
                      Motor: {st.type} · {st.description || 'Sem descrição adicional'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleStrategyActive(st.id, st.active)}
                    className={`px-3 py-1.5 text-xs font-medium rounded border transition-colors ${
                      st.active
                        ? 'bg-[#16A34A]/15 border-[#16A34A]/40 text-[#22C55E]'
                        : 'bg-white/[0.04] border-white/[0.1] text-[#9CA3AF]'
                    }`}
                  >
                    {st.active ? 'Ativa' : 'Pausada'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
