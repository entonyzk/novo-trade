import React, { useState } from 'react';
import { ArrowRight, KeyRound, Mail, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

type AuthMode = 'login' | 'register' | 'reset';

export function AuthViews() {
  const {
    user,
    loginWithGoogle,
    loginWithEmail,
    registerWithEmail,
    resetPassword,
    resendVerification,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Handle signed-in user with unverified email
  if (user && !user.emailVerified) {
    return (
      <div className="min-h-screen bg-[#07080A] text-[#F5F7FA] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#11141A] border border-white/10 rounded-lg p-8 space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium tracking-wide text-[#C8A24A]">
              ZK VYRON TRADER · Verificação de Segurança
            </p>
            <h1 className="text-2xl font-bold text-[#F5F7FA]">Confirme seu e-mail</h1>
            <p className="text-sm text-[#9CA3AF] leading-relaxed">
              Enviamos um link de confirmação para <strong className="text-[#F5F7FA]">{user.email}</strong>.
              Por segurança do Firestore, a verificação de e-mail é obrigatória antes de operar o terminal.
            </p>
          </div>
          {info && (
            <div className="p-3 rounded-md bg-[#16A34A]/10 border border-[#16A34A]/30 text-xs text-[#86EFAC]">
              {info}
            </div>
          )}
          {error && (
            <div className="p-3 rounded-md bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#FCA5A5]">
              {error}
            </div>
          )}
          <div className="flex flex-col gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await user.reload();
                  window.location.reload();
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Erro ao atualizar sessão.');
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full py-2.5 px-4 bg-[#C8A24A] text-[#07080A] font-semibold text-sm rounded-md hover:bg-[#DFBE68] transition-colors"
            >
              Já verifiquei meu e-mail
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                try {
                  await resendVerification();
                  setInfo('Novo e-mail de verificação enviado.');
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Erro ao reenviar verificação.');
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full py-2.5 px-4 bg-white/[0.04] border border-white/10 text-sm text-[#F5F7FA] rounded-md hover:bg-white/[0.08] transition-colors"
            >
              Reenviar link de confirmação
            </button>
            <button
              type="button"
              onClick={logout}
              className="w-full py-2 text-xs text-[#9CA3AF] hover:text-[#F5F7FA] transition-colors"
            >
              Entrar com outra conta (ou Google)
            </button>
          </div>
        </div>
      </div>
    );
  }

  const formatFirebaseAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('auth/operation-not-allowed')) {
      return 'O provedor E-mail/Senha ainda não foi habilitado no Console do Firebase (Authentication > Sign-in method). Use "Entrar com Google" agora ou habilite E-mail/Senha no Firebase Console.';
    }
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
      return 'E-mail ou senha inválidos.';
    }
    if (msg.includes('auth/email-already-in-use')) {
      return 'Este e-mail já possui cadastro ativo.';
    }
    if (msg.includes('auth/weak-password')) {
      return 'A senha deve conter pelo menos 6 caracteres.';
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return 'Janela de autenticação Google fechada antes da conclusão.';
    }
    return msg;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
      } else if (mode === 'register') {
        await registerWithEmail(email, password, displayName);
        setInfo('Cadastro realizado. Verifique sua caixa de entrada para confirmar o e-mail.');
      } else {
        await resetPassword(email);
        setInfo('Instruções de recuperação enviadas para o e-mail informado.');
      }
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#07080A] text-[#F5F7FA] grid lg:grid-cols-12">
      {/* Left Institutional Architectural Panel */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden border-r border-white/[0.08] bg-[#0B0D11]">
        <img
          src="/src/assets/images/vyron_institutional_vault_1796239354931.jpg"
          alt="Arquitetura institucional grafite e dourado metálico ZK VYRON TRADER"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#07080A] via-[#07080A]/55 to-transparent" />
        <div className="relative z-10 flex flex-col justify-between p-12 w-full">
          <div>
            <span className="text-sm font-semibold tracking-[0.18em] text-[#C8A24A]">
              ZK VYRON TRADER
            </span>
          </div>
          <div className="max-w-lg space-y-5">
            <h1 className="text-4xl font-bold tracking-tight text-[#F5F7FA] leading-[1.15]">
              Terminal Quantitativo Multimercado
            </h1>
            <p className="text-base text-[#D1D5DB] leading-relaxed">
              Dados reais em tempo real, motor matemático causal, backtesting fora da amostra,
              simulação Paper Trading e inteligência artificial subordinada ao Risk Shield.
            </p>
            <div className="grid grid-cols-3 gap-6 pt-4 border-t border-white/10 text-xs text-[#9CA3AF]">
              <div>
                <p className="text-[#F5F7FA] font-semibold">Motor Quant</p>
                <p className="mt-1">10 indicadores e 8 estratégias sem viés futuro</p>
              </div>
              <div>
                <p className="text-[#F5F7FA] font-semibold">Risk Shield</p>
                <p className="mt-1">Dimensionamento e Kill Switch prioritário</p>
              </div>
              <div>
                <p className="text-[#F5F7FA] font-semibold">Semiautomático</p>
                <p className="mt-1">Execução real bloqueada por padrão</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Authentication Form */}
      <div className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-2">
            <div className="lg:hidden text-xs font-semibold tracking-[0.18em] text-[#C8A24A]">
              ZK VYRON TRADER
            </div>
            <h2 className="text-2xl font-bold text-[#F5F7FA]">
              {mode === 'login' && 'Acesso ao Terminal'}
              {mode === 'register' && 'Criar Conta Institucional'}
              {mode === 'reset' && 'Recuperar Acesso'}
            </h2>
            <p className="text-sm text-[#9CA3AF]">
              {mode === 'login' && 'Autentique-se para acessar dados de mercado, simulador e engines.'}
              {mode === 'register' && 'Configure seu perfil de operador com proteção Firebase Auth.'}
              {mode === 'reset' && 'Informe seu e-mail cadastrado para receber o link de redefinição.'}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#11141A] border border-white/[0.08] rounded-lg">
            <button
              type="button"
              onClick={() => { setMode('login'); setError(null); setInfo(null); }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
                mode === 'login' ? 'bg-[#1D222C] text-[#F5F7FA]' : 'text-[#9CA3AF] hover:text-[#F5F7FA]'
              }`}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setError(null); setInfo(null); }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
                mode === 'register' ? 'bg-[#1D222C] text-[#F5F7FA]' : 'text-[#9CA3AF] hover:text-[#F5F7FA]'
              }`}
            >
              Cadastro
            </button>
            <button
              type="button"
              onClick={() => { setMode('reset'); setError(null); setInfo(null); }}
              className={`flex-1 py-2 text-xs font-medium rounded-md transition-colors ${
                mode === 'reset' ? 'bg-[#1D222C] text-[#F5F7FA]' : 'text-[#9CA3AF] hover:text-[#F5F7FA]'
              }`}
            >
              Recuperar Senha
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-md bg-[#DC2626]/10 border border-[#DC2626]/30 text-xs text-[#FCA5A5] leading-relaxed">
              {error}
            </div>
          )}

          {info && (
            <div className="p-3.5 rounded-md bg-[#16A34A]/10 border border-[#16A34A]/30 text-xs text-[#86EFAC] leading-relaxed">
              {info}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className="w-full py-2.5 px-4 bg-[#F5F7FA] text-[#07080A] font-semibold text-sm rounded-md hover:bg-white transition-colors flex items-center justify-center gap-2.5 disabled:opacity-60"
          >
            <ShieldCheck className="w-4 h-4 text-[#07080A]" />
            <span>Entrar com Google (Recomendado)</span>
          </button>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-white/[0.08]" />
            <span className="px-3 text-xs text-[#6B7280]">ou por e-mail</span>
            <div className="flex-grow border-t border-white/[0.08]" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#D1D5DB]">Nome do Operador</label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ex.: Mesa Quantitativa"
                  className="w-full px-3.5 py-2.5 bg-[#11141A] border border-white/[0.1] rounded-md text-sm text-[#F5F7FA] placeholder-[#6B7280] focus:outline-none focus:border-[#C8A24A]"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#D1D5DB]">E-mail</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operador@instituicao.com"
                className="w-full px-3.5 py-2.5 bg-[#11141A] border border-white/[0.1] rounded-md text-sm text-[#F5F7FA] placeholder-[#6B7280] focus:outline-none focus:border-[#C8A24A]"
              />
            </div>

            {mode !== 'reset' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#D1D5DB]">Senha</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 bg-[#11141A] border border-white/[0.1] rounded-md text-sm text-[#F5F7FA] placeholder-[#6B7280] focus:outline-none focus:border-[#C8A24A]"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 bg-[#C8A24A] text-[#07080A] font-semibold text-sm rounded-md hover:bg-[#DFBE68] transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {mode === 'login' && <ArrowRight className="w-4 h-4" />}
              {mode === 'register' && <UserPlus className="w-4 h-4" />}
              {mode === 'reset' && <KeyRound className="w-4 h-4" />}
              <span>
                {busy
                  ? 'Processando...'
                  : mode === 'login'
                    ? 'Acessar Terminal'
                    : mode === 'register'
                      ? 'Criar Conta'
                      : 'Enviar Link de Recuperação'}
              </span>
            </button>
          </form>

          <p className="text-[11px] text-[#6B7280] leading-relaxed flex items-start gap-2 pt-2">
            <Mail className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#9CA3AF]" />
            <span>
              Ambiente de análise quantitativa e simulação. Nenhum modelo garante lucratividade e ordens reais permanecem desabilitadas por padrão.
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
