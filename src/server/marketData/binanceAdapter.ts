import WebSocket from 'ws';
import type {
  AssetDefinition,
  Candle,
  DataQualityReport,
  MarketCandlesResponse,
  PublicTrade,
  Ticker24h,
  Timeframe,
} from '../../shared/types.js';

const BINANCE_REST_ENDPOINTS = [
  'https://data-api.binance.vision',
  'https://api.binance.com',
];

const BINANCE_WS_ENDPOINTS = [
  'wss://data-stream.binance.vision/ws',
  'wss://stream.binance.com:9443/ws',
];

const TIMEFRAME_MS: Record<Timeframe, number> = {
  '1m': 60_000,
  '5m': 5 * 60_000,
  '15m': 15 * 60_000,
  '30m': 30 * 60_000,
  '1h': 60 * 60_000,
  '4h': 4 * 60 * 60_000,
  '1d': 24 * 60 * 60_000,
  '1w': 7 * 24 * 60 * 60_000,
};

export const CRYPTO_ASSETS: AssetDefinition[] = [
  { symbol: 'BTCUSDT', name: 'Bitcoin / Tether', market: 'CRYPTO', provider: 'BINANCE', baseAsset: 'BTC', quoteAsset: 'USDT', minQty: 0.00001, tickSize: 0.01, supported: true },
  { symbol: 'ETHUSDT', name: 'Ethereum / Tether', market: 'CRYPTO', provider: 'BINANCE', baseAsset: 'ETH', quoteAsset: 'USDT', minQty: 0.0001, tickSize: 0.01, supported: true },
  { symbol: 'SOLUSDT', name: 'Solana / Tether', market: 'CRYPTO', provider: 'BINANCE', baseAsset: 'SOL', quoteAsset: 'USDT', minQty: 0.01, tickSize: 0.01, supported: true },
  { symbol: 'BNBUSDT', name: 'BNB / Tether', market: 'CRYPTO', provider: 'BINANCE', baseAsset: 'BNB', quoteAsset: 'USDT', minQty: 0.001, tickSize: 0.01, supported: true },
  { symbol: 'XRPUSDT', name: 'XRP / Tether', market: 'CRYPTO', provider: 'BINANCE', baseAsset: 'XRP', quoteAsset: 'USDT', minQty: 1, tickSize: 0.0001, supported: true },
  { symbol: 'ADAUSDT', name: 'Cardano / Tether', market: 'CRYPTO', provider: 'BINANCE', baseAsset: 'ADA', quoteAsset: 'USDT', minQty: 1, tickSize: 0.0001, supported: true },
  { symbol: 'AVAXUSDT', name: 'Avalanche / Tether', market: 'CRYPTO', provider: 'BINANCE', baseAsset: 'AVAX', quoteAsset: 'USDT', minQty: 0.01, tickSize: 0.01, supported: true },
  { symbol: 'LINKUSDT', name: 'Chainlink / Tether', market: 'CRYPTO', provider: 'BINANCE', baseAsset: 'LINK', quoteAsset: 'USDT', minQty: 0.01, tickSize: 0.001, supported: true },
];

export function evaluateCandleQuality(
  candles: Candle[],
  timeframe: Timeframe,
  nowMs = Date.now(),
): { cleaned: Candle[]; quality: DataQualityReport } {
  const intervalMs = TIMEFRAME_MS[timeframe];
  const intervalSec = Math.floor(intervalMs / 1000);
  const warnings: string[] = [];

  if (candles.length === 0) {
    return {
      cleaned: [],
      quality: {
        isFresh: false,
        hasFormingCandle: false,
        gapCount: 0,
        duplicateCount: 0,
        staleAgeMs: Infinity,
        connectionOk: false,
        warnings: ['Nenhum candle retornado pelo provedor de mercado.'],
      },
    };
  }

  // Deduplicate by timestamp without inventing any missing bars
  const seen = new Set<number>();
  let duplicateCount = 0;
  const deduped: Candle[] = [];

  for (const c of candles) {
    if (seen.has(c.time)) {
      duplicateCount++;
      continue;
    }
    seen.add(c.time);
    deduped.push(c);
  }

  deduped.sort((a, b) => a.time - b.time);

  let gapCount = 0;
  for (let i = 1; i < deduped.length; i++) {
    const diff = deduped[i].time - deduped[i - 1].time;
    if (diff > intervalSec * 1.1) {
      gapCount += Math.round(diff / intervalSec) - 1;
    }
  }

  const latest = deduped[deduped.length - 1];
  const latestMs = latest.time * 1000;
  const staleAgeMs = Math.max(0, nowMs - latestMs);
  const staleLimit = intervalMs * 2.5;
  const isFresh = staleAgeMs <= staleLimit;
  const hasFormingCandle = !latest.isClosed;

  if (duplicateCount > 0) warnings.push(`${duplicateCount} candle(s) duplicado(s) removido(s).`);
  if (gapCount > 0) warnings.push(`${gapCount} lacuna(s) detectada(s) na série (não preenchidas artificialmente).`);
  if (!isFresh) warnings.push(`Dados potencialmente desatualizados (${Math.round(staleAgeMs / 1000)}s desde último candle).`);
  if (hasFormingCandle) warnings.push('Último candle ainda em formação (aberto).');

  return {
    cleaned: deduped,
    quality: {
      isFresh,
      hasFormingCandle,
      gapCount,
      duplicateCount,
      staleAgeMs,
      connectionOk: true,
      warnings,
    },
  };
}

async function fetchBinanceJson<T>(pathAndQuery: string): Promise<{ data: T; endpoint: string; latencyMs: number }> {
  let lastErr: unknown;
  for (const base of BINANCE_REST_ENDPOINTS) {
    const started = Date.now();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const res = await fetch(`${base}${pathAndQuery}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      clearTimeout(timeout);
      if (!res.ok) {
        lastErr = new Error(`Binance HTTP ${res.status} (${base})`);
        continue;
      }
      const data = (await res.json()) as T;
      return { data, endpoint: base, latencyMs: Date.now() - started };
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Falha ao conectar aos endpoints públicos da Binance.');
}

interface BinanceKlineRaw extends Array<string | number> {
  0: number; // openTime
  1: string; // open
  2: string; // high
  3: string; // low
  4: string; // close
  5: string; // volume
  6: number; // closeTime
}

interface BinanceTicker24Raw {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  quoteVolume: string;
  bidPrice: string;
  askPrice: string;
  closeTime: number;
}

interface BinanceTradeRaw {
  id: number;
  price: string;
  qty: string;
  time: number;
  isBuyerMaker: boolean;
}

export class BinanceMarketAdapter {
  private liveTickers = new Map<string, Ticker24h>();
  private ws: WebSocket | null = null;
  private wsStatus: 'CONNECTED' | 'CONNECTING' | 'DISCONNECTED' | 'ERROR' = 'DISCONNECTED';
  private wsEndpointIndex = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private lastWsError: string | null = null;
  private lastLatencyMs: number | null = null;
  private listeners = new Set<(ticker: Ticker24h) => void>();

  public getStatus() {
    return {
      provider: 'BINANCE' as const,
      wsStatus: this.wsStatus,
      lastWsError: this.lastWsError,
      lastRestLatencyMs: this.lastLatencyMs,
      cachedTickersCount: this.liveTickers.size,
    };
  }

  public subscribeTickers(cb: (ticker: Ticker24h) => void): () => void {
    this.listeners.add(cb);
    if (!this.ws && this.wsStatus !== 'CONNECTING') {
      this.startWebSocket();
    }
    return () => {
      this.listeners.delete(cb);
    };
  }

  public startWebSocket(): void {
    if (this.ws || this.wsStatus === 'CONNECTING') return;
    const streams = CRYPTO_ASSETS.map((a) => `${a.symbol.toLowerCase()}@ticker`).join('/');
    const base = BINANCE_WS_ENDPOINTS[this.wsEndpointIndex % BINANCE_WS_ENDPOINTS.length];
    const url = `${base}/${streams}`;

    this.wsStatus = 'CONNECTING';
    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.on('open', () => {
        this.wsStatus = 'CONNECTED';
        this.lastWsError = null;
      });

      ws.on('message', (rawData) => {
        try {
          const parsed = JSON.parse(rawData.toString());
          const payload = parsed.data ?? parsed;
          if (!payload?.s || !payload?.c) return;
          const bid = Number(payload.b || payload.c);
          const ask = Number(payload.a || payload.c);
          const mid = (bid + ask) / 2 || Number(payload.c);
          const spreadBps = mid > 0 ? ((ask - bid) / mid) * 10_000 : 0;

          const ticker: Ticker24h = {
            symbol: String(payload.s),
            market: 'CRYPTO',
            provider: 'BINANCE',
            lastPrice: Number(payload.c),
            priceChangePct: Number(payload.P ?? 0),
            high24h: Number(payload.h ?? payload.c),
            low24h: Number(payload.l ?? payload.c),
            volume24h: Number(payload.v ?? 0),
            quoteVolume24h: Number(payload.q ?? 0),
            bidPrice: bid,
            askPrice: ask,
            spreadBps: Number(spreadBps.toFixed(2)),
            updatedAt: Date.now(),
            dataStatus: 'REAL_LIVE',
          };
          this.liveTickers.set(ticker.symbol, ticker);
          for (const listener of this.listeners) {
            listener(ticker);
          }
        } catch {
          // Ignore malformed frame
        }
      });

      ws.on('error', (err) => {
        this.wsStatus = 'ERROR';
        this.lastWsError = err.message;
      });

      ws.on('close', () => {
        this.ws = null;
        if (this.wsStatus !== 'ERROR') {
          this.wsStatus = 'DISCONNECTED';
        }
        this.wsEndpointIndex++;
        if (this.listeners.size > 0) {
          this.scheduleReconnect();
        }
      });
    } catch (err) {
      this.ws = null;
      this.wsStatus = 'ERROR';
      this.lastWsError = err instanceof Error ? err.message : 'Erro WebSocket Binance';
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.startWebSocket();
    }, 4000);
  }

  public async fetchTickers(symbols: string[]): Promise<{ tickers: Ticker24h[]; error?: string }> {
    const allowed = new Set(CRYPTO_ASSETS.map((a) => a.symbol));
    const requested = symbols.filter((s) => allowed.has(s));
    if (requested.length === 0) return { tickers: [] };

    try {
      const encoded = encodeURIComponent(JSON.stringify(requested));
      const { data, latencyMs } = await fetchBinanceJson<BinanceTicker24Raw[]>(
        `/api/v3/ticker/24hr?symbols=${encoded}`,
      );
      this.lastLatencyMs = latencyMs;
      const now = Date.now();
      const tickers: Ticker24h[] = data.map((item) => {
        const last = Number(item.lastPrice);
        const bid = Number(item.bidPrice) || last;
        const ask = Number(item.askPrice) || last;
        const mid = (bid + ask) / 2 || last;
        const spreadBps = mid > 0 ? ((ask - bid) / mid) * 10_000 : 0;

        const ticker: Ticker24h = {
          symbol: item.symbol,
          market: 'CRYPTO',
          provider: 'BINANCE',
          lastPrice: last,
          priceChangePct: Number(item.priceChangePercent),
          high24h: Number(item.highPrice),
          low24h: Number(item.lowPrice),
          volume24h: Number(item.volume),
          quoteVolume24h: Number(item.quoteVolume),
          bidPrice: bid,
          askPrice: ask,
          spreadBps: Number(Math.max(0, spreadBps).toFixed(2)),
          updatedAt: now,
          dataStatus: 'REAL_LIVE',
        };
        this.liveTickers.set(ticker.symbol, ticker);
        return ticker;
      });
      return { tickers };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Binance indisponível';
      return { tickers: [], error: msg };
    }
  }

  public async fetchCandles(
    symbol: string,
    timeframe: Timeframe,
    limit = 300,
  ): Promise<MarketCandlesResponse> {
    const safeLimit = Math.min(Math.max(limit, 20), 1000);
    try {
      const { data, latencyMs } = await fetchBinanceJson<BinanceKlineRaw[]>(
        `/api/v3/klines?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(timeframe)}&limit=${safeLimit}`,
      );
      this.lastLatencyMs = latencyMs;
      const now = Date.now();
      const rawCandles: Candle[] = data.map((k) => ({
        time: Math.floor(Number(k[0]) / 1000),
        open: Number(k[1]),
        high: Number(k[2]),
        low: Number(k[3]),
        close: Number(k[4]),
        volume: Number(k[5]),
        isClosed: now > Number(k[6]),
      }));

      const { cleaned, quality } = evaluateCandleQuality(rawCandles, timeframe, now);
      return {
        symbol,
        market: 'CRYPTO',
        provider: 'BINANCE',
        timeframe,
        dataStatus: cleaned.length > 0 ? (quality.isFresh ? 'REAL_LIVE' : 'REAL_HISTORICAL') : 'UNAVAILABLE',
        candles: cleaned,
        quality,
        fetchedAt: now,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao buscar candles Binance';
      return {
        symbol,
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
          warnings: [msg],
        },
        fetchedAt: Date.now(),
        error: msg,
      };
    }
  }

  public async fetchPublicTrades(symbol: string, limit = 25): Promise<{ trades: PublicTrade[]; error?: string }> {
    try {
      const { data } = await fetchBinanceJson<BinanceTradeRaw[]>(
        `/api/v3/trades?symbol=${encodeURIComponent(symbol)}&limit=${Math.min(limit, 50)}`,
      );
      return {
        trades: data.map((t) => ({
          id: String(t.id),
          price: Number(t.price),
          qty: Number(t.qty),
          time: t.time,
          isBuyerMaker: Boolean(t.isBuyerMaker),
        })),
      };
    } catch (err) {
      return {
        trades: [],
        error: err instanceof Error ? err.message : 'Erro ao consultar trades públicos',
      };
    }
  }
}

export const binanceAdapter = new BinanceMarketAdapter();
