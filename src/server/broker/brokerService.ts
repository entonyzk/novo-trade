import crypto from 'node:crypto';
import type { BrokerConnectorStatus, ProviderName, RiskValidationResult } from '../../shared/types.js';

// Real trading stays disabled by default per architectural rules
const REAL_TRADING_ENABLED = false;

// In-memory idempotency & sandbox order store (per server process; persisted metadata also lives in Firestore)
const processedClientOrderIds = new Map<string, { orderId: string; status: string; createdAt: number }>();

export async function checkBrokerConnectors(): Promise<BrokerConnectorStatus[]> {
  const now = Date.now();
  const binanceKey = process.env.BINANCE_TESTNET_API_KEY?.trim();
  const binanceSecret = process.env.BINANCE_TESTNET_API_SECRET?.trim();
  const binanceConfigured = Boolean(binanceKey && binanceSecret);

  let binanceStatus: BrokerConnectorStatus['status'] = binanceConfigured ? 'DISCONNECTED' : 'NOT_CONFIGURED';
  let binanceMessage = binanceConfigured
    ? 'Credenciais Binance Testnet detectadas no servidor.'
    : 'Credenciais BINANCE_TESTNET_API_KEY/SECRET ausentes no servidor. Modo Paper Trading ativo.';

  if (binanceConfigured) {
    try {
      const res = await fetch('https://testnet.binance.vision/api/v3/ping');
      if (res.ok) {
        binanceStatus = 'CONNECTED';
        binanceMessage = 'Binance Spot Testnet acessível (ambiente sandbox, sem saque e sem execução real).';
      }
    } catch {
      binanceStatus = 'DISCONNECTED';
      binanceMessage = 'Falha ao alcançar Binance Spot Testnet.';
    }
  }

  const mt5Url = process.env.MT5_BRIDGE_URL?.trim();
  const ibkrUrl = process.env.IBKR_GATEWAY_URL?.trim();

  return [
    {
      provider: 'BINANCE',
      name: 'Binance Spot Testnet',
      environment: 'SANDBOX',
      realTradingEnabled: REAL_TRADING_ENABLED,
      status: binanceStatus,
      configuredInServer: binanceConfigured,
      message: binanceMessage,
      supportedMarkets: ['CRYPTO'],
      lastCheckedAt: now,
    },
    {
      provider: 'MT5',
      name: 'MetaTrader 5 Bridge',
      environment: 'SANDBOX',
      realTradingEnabled: REAL_TRADING_ENABLED,
      status: mt5Url ? 'DISCONNECTED' : 'NOT_CONFIGURED',
      configuredInServer: Boolean(mt5Url),
      message: mt5Url
        ? 'MT5_BRIDGE_URL configurada; aguardando handshake autenticado.'
        : 'Conector arquitetural pronto. Configure MT5_BRIDGE_URL nas variáveis do servidor para ativar.',
      supportedMarkets: ['FOREX', 'INDICES', 'FUTURES'],
      lastCheckedAt: now,
    },
    {
      provider: 'IBKR',
      name: 'Interactive Brokers Client Portal',
      environment: 'SANDBOX',
      realTradingEnabled: REAL_TRADING_ENABLED,
      status: ibkrUrl ? 'DISCONNECTED' : 'NOT_CONFIGURED',
      configuredInServer: Boolean(ibkrUrl),
      message: ibkrUrl
        ? 'IBKR_GATEWAY_URL configurada; aguardando sessão Client Portal Gateway.'
        : 'Conector arquitetural pronto. Configure IBKR_GATEWAY_URL nas variáveis do servidor para ativar.',
      supportedMarkets: ['STOCKS', 'ETFS', 'FUTURES'],
      lastCheckedAt: now,
    },
  ];
}

export async function authorizeSemiAutoOrder(params: {
  userId: string;
  provider: ProviderName;
  clientOrderId: string;
  symbol: string;
  side: 'LONG' | 'SHORT';
  quantity: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit?: number;
  userConfirmed: boolean;
  riskValidation: RiskValidationResult;
}): Promise<{
  accepted: boolean;
  orderId: string;
  status: 'EXECUTED_SANDBOX' | 'REJECTED';
  message: string;
  duplicate?: boolean;
}> {
  if (!params.userConfirmed) {
    return {
      accepted: false,
      orderId: '',
      status: 'REJECTED',
      message: 'Autorização individual explícita do usuário é obrigatória.',
    };
  }

  if (!params.riskValidation.approved) {
    return {
      accepted: false,
      orderId: '',
      status: 'REJECTED',
      message: `Bloqueado pelo Risk Shield: ${params.riskValidation.reasons.join(' ')}`,
    };
  }

  const dedupeKey = `${params.userId}:${params.clientOrderId}`;
  const existing = processedClientOrderIds.get(dedupeKey);
  if (existing) {
    return {
      accepted: false,
      orderId: existing.orderId,
      status: 'REJECTED',
      duplicate: true,
      message: `Ordem duplicada bloqueada pela chave de idempotência (${params.clientOrderId}).`,
    };
  }

  const orderId = `SBX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

  if (params.provider !== 'BINANCE') {
    return {
      accepted: false,
      orderId,
      status: 'REJECTED',
      message: `Provedor ${params.provider} não está ativo em produção/sandbox neste servidor. Utilize Paper Trading ou Binance Testnet.`,
    };
  }

  // Record idempotency key and execute strictly in SANDBOX/PAPER mode (real trading disabled)
  processedClientOrderIds.set(dedupeKey, {
    orderId,
    status: 'EXECUTED_SANDBOX',
    createdAt: Date.now(),
  });

  return {
    accepted: true,
    orderId,
    status: 'EXECUTED_SANDBOX',
    message: `Ordem semiautomática autorizada e registrada em ambiente SANDBOX (${orderId}). Execução real permanece desabilitada por segurança.`,
  };
}
