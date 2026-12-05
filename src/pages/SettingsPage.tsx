import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Save } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTerminal } from '../contexts/TerminalContext';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { Language } from '../i18n/translations';
import type { MarketCategory, Timeframe } from '../shared/types';

export function SettingsPage() {
  const { user, isAdmin } = useAuth();
  const {
    language,
    setLanguage,
    selectedTimeframe,
    setSelectedTimeframe,
    recordAuditLog,
  } = useTerminal();

  const [defaultMarket, setDefaultMarket] = useState<MarketCategory>('CRYPTO');
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [saved, setSaved] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) return;
    setSaved(null);
    try {
      await setDoc(
        doc(db, 'user_preferences', user.uid),
        {
          userId: user.uid,
          language,
          defaultTimeframe: selectedTimeframe,
          defaultMarket,
          notificationsEnabled,
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
      await recordAuditLog('UPDATE_SETTINGS', 'Settings', `Lang=${language}, TF=${selectedTimeframe}`);
      setSaved('Preferências salvas no Firestore.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `user_preferences/${user.uid}`);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#F5F7FA]">Configurações do Operador</h1>
        <p className="text-xs text-[#9CA3AF] mt-1">
          Preferências pessoais de idioma, temporalidade padrão e perfil autenticado
        </p>
      </div>

      {saved && (
        <div className="p-3.5 rounded-md bg-[#16A34A]/10 border border-[#16A34A]/30 text-xs text-[#86EFAC]">
          {saved}
        </div>
      )}

      <div className="bg-[#11141A] border border-white/[0.08] rounded-lg p-6 space-y-3 text-xs">
        <h2 className="text-sm font-semibold text-[#F5F7FA]">Identidade Autenticada</h2>
        <div className="flex justify-between py-1.5 border-b border-white/[0.05]">
          <span className="text-[#9CA3AF]">E-mail</span>
          <span className="font-mono-tabular text-[#F5F7FA]">{user?.email}</span>
        </div>
        <div className="flex justify-between py-1.5 border-b border-white/[0.05]">
          <span className="text-[#9CA3AF]">UID</span>
          <span className="font-mono-tabular text-[#D1D5DB]">{user?.uid}</span>
        </div>
        <div className="flex justify-between py-1.5">
          <span className="text-[#9CA3AF]">Perfil de Acesso</span>
          <span className="font-semibold text-[#C8A24A]">
            {isAdmin ? 'Administrador Verificado' : 'Operador (Trader)'}
          </span>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-[#11141A] border border-white/[0.08] rounded-lg p-6 space-y-4"
      >
        <h2 className="text-sm font-semibold text-[#F5F7FA]">Preferências do Terminal</h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs text-[#9CA3AF] mb-1">Idioma</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as Language)}
              className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs text-[#F5F7FA]"
            >
              <option value="pt-BR">Português (Brasil)</option>
              <option value="en-US">English (US)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-[#9CA3AF] mb-1">Temporalidade Padrão</label>
            <select
              value={selectedTimeframe}
              onChange={(e) => setSelectedTimeframe(e.target.value as Timeframe)}
              className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs text-[#F5F7FA]"
            >
              {(['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w'] as Timeframe[]).map((tf) => (
                <option key={tf} value={tf}>
                  {tf}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-[#9CA3AF] mb-1">Mercado Padrão</label>
            <select
              value={defaultMarket}
              onChange={(e) => setDefaultMarket(e.target.value as MarketCategory)}
              className="w-full px-3 py-2 bg-[#0B0D11] border border-white/[0.1] rounded text-xs text-[#F5F7FA]"
            >
              <option value="CRYPTO">Criptomoedas</option>
              <option value="FOREX">Forex</option>
              <option value="STOCKS">Ações</option>
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-[#D1D5DB] pt-1 cursor-pointer">
          <input
            type="checkbox"
            checked={notificationsEnabled}
            onChange={(e) => setNotificationsEnabled(e.target.checked)}
            className="accent-[#C8A24A]"
          />
          <span>Receber notificações de sinais e alertas do Risk Shield</span>
        </label>

        <button
          type="submit"
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68]"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Salvar Preferências</span>
        </button>
      </form>
    </div>
  );
}
