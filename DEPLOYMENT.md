# Guia de Implantação — Google Cloud Run & GitHub

## 1. Pré-requisitos e Variáveis de Ambiente
Configure exclusivamente no ambiente do servidor (Cloud Run Secrets / `.env` nunca versionado):
- `GEMINI_API_KEY`: Chave da API Gemini utilizada exclusivamente por `/src/server/ai/geminiAnalyst.ts`.
- `PORT`: `3000` (padrão exigido no runtime).
- `APP_URL`: URL pública do serviço Cloud Run.
- Variáveis opcionais de Sandbox (somente servidor):
  - `BINANCE_TESTNET_API_KEY` / `BINANCE_TESTNET_API_SECRET`
  - `MT5_BRIDGE_URL`
  - `IBKR_GATEWAY_URL`

## 2. Comandos de Build, Testes e Execução
```bash
npm install
npm test          # Executa suíte Vitest (Quant Engine, Risk Shield, Backtester, Data Quality)
npm run lint      # Verificação TypeScript estrita
npm run build     # Gera bundle Vite em dist/
npm start         # Inicia servidor Express em produção na porta 3000
```

## 3. Health Check (Google Cloud Run)
- Endpoint HTTP `GET /api/health` retorna status do serviço, uptime implícito, saúde dos conectores e confirmação de que a execução real está bloqueada (`realTradingEnabled: false`).

## 4. Condições Obrigatórias Antes de Habilitar Operação Real
1. Validação de backtest Out-of-Sample e Walk-Forward aprovada para a estratégia alvo.
2. Período mínimo de acompanhamento em Paper Trading e Binance Spot Testnet sem violações do Risk Shield.
3. Configuração de chaves de API sem permissão de saque (`withdraw` desabilitado) e com restrição de IP no servidor.
4. Revisão e aprovação explícita das regras `firestore.rules` e IAM do projeto Firebase.
