# ZK VYRON TRADER — Arquitetura e Documentação Técnica

## 1. Módulos do Sistema
- **Frontend (`/src`)**: React 19 + TypeScript + Tailwind CSS v4 + Lightweight Charts v5.
- **Backend (`/server.ts`, `/src/server`)**: Express + Node.js TypeScript servindo rotas protegidas `/api/*`, streaming SSE (`/api/market/stream`) e build estático/Vite.
- **Authentication (`/src/contexts/AuthContext.tsx`, `/src/server/authMiddleware.ts`)**: Firebase Auth com verificação de token ID (`verifyIdToken`) no backend.
- **Market Data (`/src/server/marketData`)**: Adaptador real da API pública Binance (`data-api.binance.vision` / `api.binance.com` + WebSocket com reconexão automática) e adaptadores arquiteturais honestos para MT5 e IBKR.
- **Quant Engine (`/src/server/quant`)**: Estatística descritiva, 10 indicadores técnicos, detecção de regimes de mercado, expectativa matemática líquida e separação explícita entre frequência histórica, probabilidade bayesiana estimada, confiança do modelo e incerteza estatística.
- **Scanner (`/src/server/scanner`)**: Classificação `LONG`, `SHORT` e `WAIT` multiativos com fallback obrigatório `WAIT` em divergências ou dados comprometidos.
- **Gemini AI Intelligence (`/src/server/ai`)**: Integração exclusiva no servidor via `@google/genai` (`gemini-4-hydrogen`) com `responseSchema` JSON estruturado, proteção contra prompt injection e subordinação obrigatória ao Risk Shield.
- **Strategy Lab & Backtesting (`/src/server/strategy`)**: 8 estratégias causais + simulador cronológico com split In-Sample/Out-of-Sample (70/30), Walk-Forward de 3 janelas e modelagem de comissão, slippage, spread e latência.
- **Paper Trading & Risk Shield (`/src/server/risk`, `/src/contexts/TerminalContext.tsx`)**: Conta virtual simulada com bloqueio independente de risco, dimensionamento automático e Kill Switch prioritário.
- **Broker Connect (`/src/server/broker`)**: Execução real desabilitada por padrão, chaves exclusivamente em `process.env`, idempotência por `clientOrderId` e fluxo semiautomático com autorização individual.
- **Extensibilidade Python ML**: O motor `Quant Engine` e o registro `model_registry` (`kind: 'ML_PYTHON_FUTURE'`) estão desacoplados para acoplar microserviços Python via HTTP/gRPC interno no Cloud Run.

## 2. Coleções Firestore & Segurança
As 24 coleções (`users`, `user_preferences`, `watchlists`, `market_assets`, `market_data_sources`, `trading_signals`, `strategies`, `strategy_versions`, `backtest_runs`, `paper_accounts`, `paper_positions`, `paper_orders`, `paper_trades`, `risk_settings`, `risk_events`, `portfolios`, `portfolio_snapshots`, `broker_connections`, `broker_orders`, `model_registry`, `model_predictions`, `notifications`, `audit_logs`, `admin_settings`) são descritas em `firebase-blueprint.json` e protegidas em `firestore.rules` por:
- Isolamento estrito de PII em `/users/{uid}` (leitura apenas pelo próprio dono ou admin verificado).
- Verificação obrigatória `request.auth.token.email_verified == true` em gravações.
- Checagem de propriedade (`userId == request.auth.uid`) tanto em `get` quanto em `list` (`resource.data`).
- Bloqueio de escalonamento de privilégios (`role` imutável pelo cliente) e chaves de corretoras proibidas no schema de `broker_connections`.
