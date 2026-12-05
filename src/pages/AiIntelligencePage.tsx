import React, { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Bot, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTerminal } from '../contexts/TerminalContext';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { GeminiStructuredAnalysis, QuantAnalysisResult, Timeframe } from '../shared/types';

export function AiIntelligencePage() {
  const { user } = useAuth();
  const {
    catalog,
    selectedSymbol,
    setSelectedSymbol,
    selectedTimeframe,
    setSelectedTimeframe,
    language,
    recordAuditLog,
  } = useTerminal();

  const [analysis, setAnalysis] = useState<GeminiStructuredAnalysis | null>(null);
  const [quantSummary, setQuantSummary] = useState<QuantAnalysisResult | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [question, setQuestion] = useState('');
  const [qaReply, setQaReply] = useState<string | null>(null);
  const [loadingQa, setLoadingQa] = useState(false);

  const supportedAssets = catalog.filter((a) => a.supported);

  const runStructuredAnalysis = async () => {
    setLoadingAnalysis(true);
    setError(null);
    try {
      const res = await apiFetch<{
        analysis: GeminiStructuredAnalysis;
        quantSummary: QuantAnalysisResult;
      }>('/api/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({
          symbol: selectedSymbol,
          timeframe: selectedTimeframe,
          language,
        }),
      });
      setAnalysis(res.analysis);
      setQuantSummary(res.quantSummary);

      if (user && user.emailVerified) {
        try {
          await addDoc(collection(db, 'model_predictions'), {
            userId: user.uid,
            symbol: res.analysis.asset,
            direction: res.analysis.direction,
            recommendation: res.analysis.recommendation,
            summary: res.analysis.summary.slice(0, 1500),
            modelName: res.analysis.modelUsed.slice(0, 64),
            createdAt: serverTimestamp(),
          });
          await recordAuditLog(
            'GEMINI_ANALYSIS',
            'AiIntelligence',
            `${res.analysis.asset} (${selectedTimeframe}) -> ${res.analysis.recommendation}`,
          );
        } catch (fsErr) {
          handleFirestoreError(fsErr, OperationType.CREATE, 'model_predictions');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao consultar Gemini AI Intelligence.');
    } finally {
      setLoadingAnalysis(false);
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setLoadingQa(true);
    setError(null);
    try {
      const res = await apiFetch<{ answer: string; modelUsed: string }>('/api/ai/ask', {
        method: 'POST',
        body: JSON.stringify({
          symbol: selectedSymbol,
          timeframe: selectedTimeframe,
          question: question.trim(),
          language,
        }),
      });
      setQaReply(res.answer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro na consulta ao analista Gemini.');
    } finally {
      setLoadingQa(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F7FA]">ZK Gemini AI Intelligence</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Analista financeiro auxiliar executado exclusivamente no servidor, fundamentado nos cálculos reais do Quant Engine e subordinado ao Risk Shield.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSymbol}
            onChange={(e) => setSelectedSymbol(e.target.value)}
            className="px-3 py-2 bg-[#11141A] border border-white/[0.1] rounded-md text-xs text-[#F5F7FA]"
          >
            {supportedAssets.map((a) => (
              <option key={a.symbol} value={a.symbol}>
                {a.symbol}
              </option>
            ))}
          </select>

          <select
            value={selectedTimeframe}
            onChange={(e) => setSelectedTimeframe(e.target.value as Timeframe)}
            className="px-3 py-2 bg-[#11141A] border border-white/[0.1] rounded-md text-xs text-[#F5F7FA]"
          >
            {(['5m', '15m', '1h', '4h', '1d'] as Timeframe[]).map((tf) => (
              <option key={tf} value={tf}>
                {tf}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={runStructuredAnalysis}
            disabled={loadingAnalysis}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#C8A24A] text-[#07080A] text-xs font-semibold rounded-md hover:bg-[#DFBE68] transition-colors disabled:opacity-50"
          >
            <Bot className="w-3.5 h-3.5" />
            <span>{loadingAnalysis ? 'Analisando...' : 'Gerar Parecer Estruturado'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-md bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#FCA5A5]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Structured Output Card */}
        <div className="xl:col-span-7 bg-[#11141A] border border-white/[0.08] rounded-lg p-6 space-y-5">
          {!analysis ? (
            <div className="py-12 text-center space-y-3">
              <Bot className="w-8 h-8 text-[#C8A24A] mx-auto" />
              <p className="text-sm font-medium text-[#F5F7FA]">
                Pronto para interpretar os dados quantitativos de {selectedSymbol}
              </p>
              <p className="text-xs text-[#9CA3AF] max-w-md mx-auto">
                O backend calcula indicadores, estatísticas e regime de mercado em tempo real e solicita ao Gemini uma síntese estruturada sem alucinações.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                <div>
                  <div className="text-xs text-[#9CA3AF]">
                    {analysis.asset} · {selectedTimeframe} · Modelo {analysis.modelUsed}
                  </div>
                  <h2 className="text-lg font-bold text-[#F5F7FA] mt-0.5">
                    Direção: {analysis.direction} · Recomendação: {analysis.recommendation === 'ANALYZE_ENTRY' ? 'Analisar Entrada' : 'Aguardar (WAIT)'}
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs text-[#22C55E]">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Validado pelo Servidor</span>
                </span>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-[#C8A24A]">Resumo Executivo</h3>
                <p className="text-sm text-[#E5E7EB] leading-relaxed">{analysis.summary}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#22C55E]">Evidências Quantitativas</h3>
                  <ul className="space-y-1.5 text-xs text-[#D1D5DB] list-disc pl-4">
                    {analysis.evidences.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#D97706]">Fatores Contrários</h3>
                  <ul className="space-y-1.5 text-xs text-[#D1D5DB] list-disc pl-4">
                    {analysis.contraryFactors.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#EF4444]">Riscos Identificados</h3>
                  <ul className="space-y-1.5 text-xs text-[#D1D5DB] list-disc pl-4">
                    {analysis.risks.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#9CA3AF]">Condições de Invalidação</h3>
                  <ul className="space-y-1.5 text-xs text-[#D1D5DB] list-disc pl-4">
                    {analysis.invalidationConditions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {quantSummary && (
                <div className="pt-4 border-t border-white/[0.08] flex flex-wrap gap-4 text-xs font-mono-tabular text-[#9CA3AF]">
                  <span>Preço Ref.: ${quantSummary.referencePrice}</span>
                  <span>Regime: {quantSummary.regime.primaryRegime}</span>
                  <span>RSI14: {quantSummary.indicators.rsi14?.toFixed(2) ?? '--'}</span>
                  <span>ADX14: {quantSummary.indicators.adx14?.toFixed(2) ?? '--'}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Contextual Q&A Panel */}
        <div className="xl:col-span-5 bg-[#11141A] border border-white/[0.08] rounded-lg p-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-[#F5F7FA]">
              Perguntar ao Analista Quantitativo
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              Consulte sobre divergências de indicadores, volatilidade ou condições de invalidação para {selectedSymbol}. A IA não envia ordens nem altera limites de risco.
            </p>

            {qaReply ? (
              <div className="p-4 rounded-md bg-[#0B0D11] border border-white/[0.08] text-xs text-[#E5E7EB] leading-relaxed whitespace-pre-wrap max-h-80 overflow-y-auto">
                {qaReply}
              </div>
            ) : (
              <div className="p-4 rounded-md bg-[#0B0D11] border border-white/[0.04] text-xs text-[#6B7280]">
                Ex.: &ldquo;Qual a relação entre a volatilidade atual (ATR) e a força da tendência (ADX) neste ativo?&rdquo;
              </div>
            )}
          </div>

          <form onSubmit={handleAsk} className="space-y-3 pt-2">
            <textarea
              rows={3}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={`Pergunta técnica sobre ${selectedSymbol} (${selectedTimeframe})...`}
              className="w-full p-3 bg-[#0B0D11] border border-white/[0.1] rounded-md text-xs text-[#F5F7FA] placeholder-[#6B7280] focus:outline-none focus:border-[#C8A24A]"
            />
            <button
              type="submit"
              disabled={loadingQa || !question.trim()}
              className="w-full py-2.5 px-4 bg-[#1D222C] border border-white/[0.1] text-xs font-semibold text-[#F5F7FA] rounded-md hover:bg-[#272E3B] inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5 text-[#C8A24A]" />
              <span>{loadingQa ? 'Consultando...' : 'Enviar Pergunta ao Gemini'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
