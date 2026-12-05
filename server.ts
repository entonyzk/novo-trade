import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import type {
  BacktestConfig,
  MarketCategory,
  RiskValidationRequest,
  RiskValidationResult,
  SignalDirection,
  StrategyType,
  Timeframe,
} from './src/shared/types.js';
import { requireAdmin, requireAuth, type AuthenticatedRequest } from './src/server/authMiddleware.js';
import { binanceAdapter, CRYPTO_ASSETS } from './src/server/marketData/binanceAdapter.js';
import {
  getAdaptersHealth,
  getMarketCandles,
  getMarketTickers,
  MULTI_MARKET_CATALOG,
} from './src/server/marketData/adapters.js';
import { runQuantAnalysis } from './src/server/quant/engine.js';
import { runMultiMarketScanner } from './src/server/scanner/scannerEngine.js';
import { runChronologicalBacktest } from './src/server/strategy/backtester.js';
import { STRATEGY_CATALOG } from './src/server/strategy/strategies.js';
import { evaluateRiskShield } from './src/server/risk/riskShield.js';
import { answerMarketQuestion, generateStructuredMarketAnalysis } from './src/server/ai/geminiAnalyst.js';
import { authorizeSemiAutoOrder, checkBrokerConnectors } from './src/server/broker/brokerService.js';

const PORT = Number(process.env.PORT || 3000);
const VALID_TIMEFRAMES = new Set<Timeframe>(['1m', '5m', '15m', '30m', '1h', '4h', '1d', '1w']);
const VALID_STRATEGIES = new Set<StrategyType>([
  'EMA_CROSS',
  'RSI_TREND',
  'MACD_VOL',
  'BREAKOUT',
  'VWAP_VOLUME',
  'MOMENTUM',
  'MEAN_REVERSION',
  'TREND_FOLLOWING',
]);

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Start Binance WebSocket stream cleanly
  binanceAdapter.startWebSocket();

  // Public Health Check (Cloud Run)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'zk-vyron-trader',
      timestamp: Date.now(),
      adapters: getAdaptersHealth(),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      realTradingEnabled: false,
    });
  });

  // Public Market Catalog & Public Market Data (Binance public endpoints)
  app.get('/api/market/catalog', (_req, res) => {
    res.json({ assets: MULTI_MARKET_CATALOG, strategies: STRATEGY_CATALOG });
  });

  app.get('/api/market/tickers', async (req, res) => {
    const market = typeof req.query.market === 'string' ? (req.query.market as MarketCategory) : undefined;
    const data = await getMarketTickers(market);
    res.json(data);
  });

  app.get('/api/market/candles', async (req, res) => {
    const symbol = typeof req.query.symbol === 'string' ? req.query.symbol.toUpperCase() : 'BTCUSDT';
    const tfRaw = typeof req.query.timeframe === 'string' ? (req.query.timeframe as Timeframe) : '15m';
    const timeframe: Timeframe = VALID_TIMEFRAMES.has(tfRaw) ? tfRaw : '15m';
    const limit = Math.min(Math.max(Number(req.query.limit) || 300, 30), 1000);
    const result = await getMarketCandles(symbol, timeframe, limit);
    res.json(result);
  });

  app.get('/api/market/trades', async (req, res) => {
    const symbol = typeof req.query.symbol === 'string' ? req.query.symbol.toUpperCase() : 'BTCUSDT';
    const allowed = CRYPTO_ASSETS.some((a) => a.symbol === symbol);
    if (!allowed) {
      res.status(400).json({ trades: [], error: 'Trades públicos disponíveis apenas para ativos Binance ativos.' });
      return;
    }
    const result = await binanceAdapter.fetchPublicTrades(symbol, 25);
    res.json(result);
  });

  // SSE Live Market Stream backed by Binance WebSocket
  app.get('/api/market/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const unsubscribe = binanceAdapter.subscribeTickers((ticker) => {
      res.write(`data: ${JSON.stringify(ticker)}\n\n`);
    });

    const heartbeat = setInterval(() => {
      res.write(`: keepalive\n\n`);
    }, 15_000);

    req.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  // Protected Quant Engine Analysis
  app.get('/api/quant/analyze', requireAuth, async (req, res) => {
    const symbol = typeof req.query.symbol === 'string' ? req.query.symbol.toUpperCase() : 'BTCUSDT';
    const tfRaw = typeof req.query.timeframe === 'string' ? (req.query.timeframe as Timeframe) : '15m';
    const timeframe: Timeframe = VALID_TIMEFRAMES.has(tfRaw) ? tfRaw : '15m';

    const candleRes = await getMarketCandles(symbol, timeframe, 300);
    const btcBench = symbol === 'BTCUSDT' ? undefined : await getMarketCandles('BTCUSDT', timeframe, 300);

    const analysis = runQuantAnalysis({
      symbol,
      timeframe,
      candles: candleRes.candles,
      dataSource: `${candleRes.provider} Public API`,
      dataStatus: candleRes.dataStatus,
      benchmarkCandles: btcBench?.candles,
    });

    res.json({ analysis, quality: candleRes.quality, candles: candleRes.candles });
  });

  // Protected Multi-Market Scanner
  app.get('/api/scanner/run', requireAuth, async (req, res) => {
    const market = typeof req.query.market === 'string' && req.query.market !== 'ALL'
      ? (req.query.market as MarketCategory)
      : undefined;
    const tfRaw = typeof req.query.timeframe === 'string' ? (req.query.timeframe as Timeframe) : '15m';
    const timeframe: Timeframe = VALID_TIMEFRAMES.has(tfRaw) ? tfRaw : '15m';
    const stratRaw = typeof req.query.strategy === 'string' ? (req.query.strategy as StrategyType) : 'EMA_CROSS';
    const strategyType: StrategyType = VALID_STRATEGIES.has(stratRaw) ? stratRaw : 'EMA_CROSS';

    const result = await runMultiMarketScanner({ market, timeframe, strategyType });
    res.json(result);
  });

  // Protected Strategy Lab & Chronological Backtester
  app.post('/api/backtest/run', requireAuth, async (req, res) => {
    try {
      const body = req.body as Partial<BacktestConfig>;
      const symbol = typeof body.symbol === 'string' ? body.symbol.toUpperCase() : 'BTCUSDT';
      const timeframe: Timeframe = body.timeframe && VALID_TIMEFRAMES.has(body.timeframe) ? body.timeframe : '1h';
      const strategyType: StrategyType =
        body.strategyType && VALID_STRATEGIES.has(body.strategyType) ? body.strategyType : 'EMA_CROSS';

      const candleRes = await getMarketCandles(symbol, timeframe, 600);
      if (candleRes.dataStatus === 'UNAVAILABLE' || candleRes.candles.length < 120) {
        res.status(400).json({
          error: candleRes.error || 'Dados históricos insuficientes para executar backtest.',
        });
        return;
      }

      const config: BacktestConfig = {
        symbol,
        timeframe,
        strategyType,
        initialCapital: Math.max(100, Math.min(10_000_000, Number(body.initialCapital) || 10_000)),
        commissionBps: Math.max(0, Math.min(100, Number(body.commissionBps) ?? 10)),
        slippageBps: Math.max(0, Math.min(100, Number(body.slippageBps) ?? 5)),
        spreadBps: Math.max(0, Math.min(100, Number(body.spreadBps) ?? 4)),
        stopLossPct: Math.max(0.2, Math.min(25, Number(body.stopLossPct) || 2)),
        takeProfitPct: Math.max(0.4, Math.min(60, Number(body.takeProfitPct) || 4)),
        fastPeriod: body.fastPeriod ? Number(body.fastPeriod) : undefined,
        slowPeriod: body.slowPeriod ? Number(body.slowPeriod) : undefined,
        rsiPeriod: body.rsiPeriod ? Number(body.rsiPeriod) : undefined,
        latencyBars: Math.max(0, Math.min(3, Number(body.latencyBars) || 0)),
      };

      const result = runChronologicalBacktest({
        candles: candleRes.candles,
        config,
        dataSource: `${candleRes.provider} Historical OHLCV`,
        dataStatus: 'REAL_HISTORICAL',
      });

      res.json(result);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao executar backtest.' });
    }
  });

  // Protected Risk Shield Validation
  app.post('/api/risk/validate', requireAuth, (req, res) => {
    const payload = req.body as RiskValidationRequest;
    if (!payload || !payload.riskConfig || typeof payload.entryPrice !== 'number') {
      res.status(400).json({ error: 'Payload de validação de risco inválido.' });
      return;
    }
    const result = evaluateRiskShield(payload);
    res.json(result);
  });

  // Protected Gemini AI Intelligence (Structured Output + Q&A)
  app.post('/api/ai/analyze', requireAuth, async (req, res) => {
    try {
      const symbol = typeof req.body?.symbol === 'string' ? req.body.symbol.toUpperCase() : 'BTCUSDT';
      const tfRaw = typeof req.body?.timeframe === 'string' ? (req.body.timeframe as Timeframe) : '15m';
      const timeframe: Timeframe = VALID_TIMEFRAMES.has(tfRaw) ? tfRaw : '15m';
      const language = req.body?.language === 'en-US' ? 'en-US' : 'pt-BR';
      const suggestedDirection: SignalDirection =
        req.body?.suggestedDirection === 'LONG' || req.body?.suggestedDirection === 'SHORT'
          ? req.body.suggestedDirection
          : 'WAIT';
      const userQuestion = typeof req.body?.question === 'string' ? req.body.question : undefined;
      const riskCheck = req.body?.riskCheck as RiskValidationResult | undefined;

      const candleRes = await getMarketCandles(symbol, timeframe, 250);
      const quant = runQuantAnalysis({
        symbol,
        timeframe,
        candles: candleRes.candles,
        dataSource: `${candleRes.provider} Public API`,
        dataStatus: candleRes.dataStatus,
      });

      const analysis = await generateStructuredMarketAnalysis({
        quant,
        suggestedDirection,
        riskCheck,
        language,
        userQuestion,
      });

      res.json({ analysis, quantSummary: quant });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Erro ao consultar Gemini AI Intelligence.',
      });
    }
  });

  app.post('/api/ai/ask', requireAuth, async (req, res) => {
    try {
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (!question) {
        res.status(400).json({ error: 'Informe uma pergunta para análise.' });
        return;
      }
      const symbol = typeof req.body?.symbol === 'string' ? req.body.symbol.toUpperCase() : 'BTCUSDT';
      const tfRaw = typeof req.body?.timeframe === 'string' ? (req.body.timeframe as Timeframe) : '15m';
      const timeframe: Timeframe = VALID_TIMEFRAMES.has(tfRaw) ? tfRaw : '15m';
      const language = req.body?.language === 'en-US' ? 'en-US' : 'pt-BR';

      const candleRes = await getMarketCandles(symbol, timeframe, 250);
      const quant = runQuantAnalysis({
        symbol,
        timeframe,
        candles: candleRes.candles,
        dataSource: `${candleRes.provider} Public API`,
        dataStatus: candleRes.dataStatus,
      });

      const reply = await answerMarketQuestion({ question, quant, language });
      res.json(reply);
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Erro ao consultar Gemini AI.',
      });
    }
  });

  // Protected Broker Connect Routes (Real trading disabled by default)
  app.get('/api/broker/status', requireAuth, async (_req, res) => {
    const connectors = await checkBrokerConnectors();
    res.json({ connectors, realTradingEnabled: false });
  });

  app.post('/api/broker/authorize-order', requireAuth, async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.uid;
    const body = req.body ?? {};
    if (!body.clientOrderId || !body.symbol || !body.side || !body.riskValidation) {
      res.status(400).json({ error: 'Dados obrigatórios ausentes para autorização da ordem.' });
      return;
    }

    const result = await authorizeSemiAutoOrder({
      userId: uid,
      provider: body.provider === 'MT5' || body.provider === 'IBKR' ? body.provider : 'BINANCE',
      clientOrderId: String(body.clientOrderId),
      symbol: String(body.symbol).toUpperCase(),
      side: body.side === 'SHORT' ? 'SHORT' : 'LONG',
      quantity: Number(body.quantity) || 0,
      entryPrice: Number(body.entryPrice) || 0,
      stopLoss: Number(body.stopLoss) || 0,
      takeProfit: body.takeProfit ? Number(body.takeProfit) : undefined,
      userConfirmed: Boolean(body.userConfirmed),
      riskValidation: body.riskValidation as RiskValidationResult,
    });

    res.status(result.accepted ? 200 : 400).json(result);
  });

  // Protected Admin Center Telemetry (Admin role verified strictly via Firebase ID Token)
  app.get('/api/admin/diagnostics', requireAuth, requireAdmin, async (_req: AuthenticatedRequest, res) => {
    const connectors = await checkBrokerConnectors();
    res.json({
      serviceStatus: 'HEALTHY',
      uptimeSeconds: Math.round(process.uptime()),
      nodeVersion: process.version,
      adapters: getAdaptersHealth(),
      binanceDetail: binanceAdapter.getStatus(),
      connectors,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      realTradingEnabled: false,
      checkedAt: Date.now(),
    });
  });

  // Vite dev middleware or production static assets
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ZK VYRON TRADER server listening on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start ZK VYRON TRADER server:', err);
  process.exit(1);
});
