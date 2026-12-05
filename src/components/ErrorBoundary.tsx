import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Erro inesperado na renderização do terminal.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ZK VYRON TRADER ErrorBoundary:', error, info.componentStack);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message);
        if (parsed?.error) {
          friendly = `Falha de permissão ou integridade (${parsed.operationType} em ${parsed.path}): ${parsed.error}`;
        }
      } catch {
        // Keep raw message
      }

      return (
        <div className="min-h-screen bg-[#07080A] text-[#F5F7FA] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#11141A] border border-white/10 rounded-lg p-8 space-y-5">
            <div className="flex items-center gap-3 text-[#D97706]">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold text-[#F5F7FA]">
                Proteção de Sessão Ativada
              </h2>
            </div>
            <p className="text-sm text-[#9CA3AF] leading-relaxed">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#C8A24A] text-[#07080A] text-sm font-semibold rounded-md hover:bg-[#DFBE68] transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Recarregar Terminal
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
