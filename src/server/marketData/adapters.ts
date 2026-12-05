import type {
  AssetDefinition,
  MarketCandlesResponse,
  MarketCategory,
  ProviderName,
  Ticker24h,
  Timeframe,
} from '../../shared/types.js';
import { binanceAdapter, CRYPTO_ASSETS } from './binanceAdapter.js';

export const MULTI_MARKET_CATALOG: AssetDefinition[] = [
  ...CRYPTO_ASSETS,
  { symbol: 'EURUSD', name: 'Euro / US Dollar', market: 'FOREX', provider: 'MT5', baseAsset: 'EUR', quoteAsset: 'USD', minQty: 0.01, tickSize: 0.00001, supported: false },
  { symbol: 'GBPUSD', name: 'British Pound / US Dollar', market: 'FOREX', provider: 'MT5', baseAsset: 'GBP', quoteAsset: 'USD', minQty: 0.01, tickSize: 0.00001, supported: false },
  { symbol: 'AAPL', name: 'Apple Inc.', market: 'STOCKS', provider: 'IBKR', baseAsset: 'AAPL', quoteAsset: 'USD', minQty: 1, tickSize: 0.01, supported: false },
  { symbol: 'NVDA', name: 'NVIDIA Corporation', market: 'STOCKS', provider: 'IBKR', baseAsset: 'NVDA', quoteAsset: 'USD', minQty: 1, tickSize: 0.01, supported: false },
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF Trust', market: 'ETFS', provider: 'IBKR', baseAsset: 'SPY', quoteAsset: 'USD', minQty: 1, tickSize: 0.01, supported: false },
  { symbol: 'US500', name: 'S&P 500 Index CFD', market: 'INDICES', provider: 'MT5', baseAsset: 'US500', quoteAsset: 'USD', minQty: 0.1, tickSize: 0.1, supported: false },
  { symbol: 'ES1!', name: 'E-mini S&P 500 Futures', market: 'FUTURES', provider: 'IBKR', baseAsset: 'ES', quoteAsset: 'USD', minQty: 1, tickSize: 0.25, supported: false },
];

export function resolveAsset(symbol: string): AssetDefinition | undefined {
  return MULTI_MARKET_CATALOG.find((a) => a.symbol === symbol.toUpperCase());
}

export async function getMarketTickers(market?: MarketCategory): Promise<{
  tickers: Ticker24h[];
  unavailableAssets: AssetDefinition[];
  error?: string;
}> {
  const catalog = market
    ? MULTI_MARKET_CATALOG.filter((a) => a.market === market)
    : MULTI_MARKET_CATALOG;

  const binanceSymbols = catalog.filter((a) => a.provider === 'BINANCE').map((a) => a.symbol);
  const unavailableAssets = catalog.filter((a) => a.provider !== 'BINANCE');

  if (binanceSymbols.length === 0) {
    return {
      tickers: [],
      unavailableAssets,
      error: 'Provedores MT5/IBKR aguardando configuração externa de bridge/gateway (nenhuma cotação fictícia gerada).',
    };
  }

  const { tickers, error } = await binanceAdapter.fetchTickers(binanceSymbols);
  return { tickers, unavailableAssets, error };
}

export async function getMarketCandles(
  symbol: string,
  timeframe: Timeframe,
  limit = 300,
): Promise<MarketCandlesResponse> {
  const cleanSymbol = symbol.toUpperCase().trim();
  const asset = resolveAsset(cleanSymbol);

  if (!asset) {
    return {
      symbol: cleanSymbol,
      market: 'CRYPTO',
      provider: 'BINANCE',
      timeframe,
      dataStatus: 'UNAVAILABLE',
      candles: [],
      quality: {
        isFresh: false,
        hasFormingCandle: false,
        gapCount: 0,
        duplicateCount: 0,
        staleAgeMs: Infinity,
        connectionOk: false,
        warnings: [`Ativo ${cleanSymbol} não cadastrado no catálogo institucional.`],
      },
      fetchedAt: Date.now(),
      error: `Ativo ${cleanSymbol} não encontrado.`,
    };
  }

  if (asset.provider !== 'BINANCE') {
    return {
      symbol: asset.symbol,
      market: asset.market,
      provider: asset.provider,
      timeframe,
      dataStatus: 'UNAVAILABLE',
      candles: [],
      quality: {
        isFresh: false,
        hasFormingCandle: false,
        gapCount: 0,
        duplicateCount: 0,
        staleAgeMs: Infinity,
        connectionOk: false,
        warnings: [
          `Conector ${asset.provider} não configurado no servidor (variável de ambiente ausente). Dados indisponíveis.`,
        ],
      },
      fetchedAt: Date.now(),
      error: `Provedor ${asset.provider} indisponível sem bridge/gateway configurado.`,
    };
  }

  return binanceAdapter.fetchCandles(asset.symbol, timeframe, limit);
}

export function getAdaptersHealth(): {
  provider: ProviderName;
  configured: boolean;
  status: string;
  details: string;
}[] {
  const binanceStatus = binanceAdapter.getStatus();
  const mt5Configured = Boolean(process.env.MT5_BRIDGE_URL?.trim());
  const ibkrConfigured = Boolean(process.env.IBKR_GATEWAY_URL?.trim());

  return [
    {
      provider: 'BINANCE',
      configured: true,
      status: binanceStatus.wsStatus === 'CONNECTED' || binanceStatus.lastRestLatencyMs !== null ? 'ACTIVE' : 'STANDBY',
      details: `REST ${binanceStatus.lastRestLatencyMs !== null ? `${binanceStatus.lastRestLatencyMs}ms` : 'pronto'} · WS ${binanceStatus.wsStatus}`,
    },
    {
      provider: 'MT5',
      configured: mt5Configured,
      status: mt5Configured ? 'CONFIGURED_UNVERIFIED' : 'NOT_CONFIGURED',
      details: mt5Configured ? 'Bridge URL configurada no servidor' : 'Aguardando MT5_BRIDGE_URL no servidor',
    },
    {
      provider: 'IBKR',
      configured: ibkrConfigured,
      status: ibkrConfigured ? 'CONFIGURED_UNVERIFIED' : 'NOT_CONFIGURED',
      details: ibkrConfigured ? 'Gateway URL configurada no servidor' : 'Aguardando IBKR_GATEWAY_URL no servidor',
    },
  ];
}
