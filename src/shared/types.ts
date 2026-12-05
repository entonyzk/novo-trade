export type MarketCategory = 'CRYPTO' | 'FOREX' | 'STOCKS' | 'ETFS' | 'INDICES' | 'FUTURES';
export type Timeframe = '1m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1d' | '1w';
export type DataStatus = 'REAL_LIVE' | 'REAL_HISTORICAL' | 'SIMULATED' | 'UNAVAILABLE';
export type SignalDirection = 'LONG' | 'SHORT' | 'WAIT';
export type ProviderName = 'BINANCE' | 'MT5' | 'IBKR';

export interface Candle {
  time: number; // Unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  isClosed: boolean;
}

export interface Ticker24h {
  symbol: string;
  market: MarketCategory;
  provider: ProviderName;
  lastPrice: number;
  priceChangePct: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  quoteVolume24h: number;
  bidPrice: number;
  askPrice: number;
  spreadBps: number;
  updatedAt: number;
  dataStatus: DataStatus;
}

export interface PublicTrade {
  id: string;
  price: number;
  qty: number;
  time: number;
  isBuyerMaker: boolean;
}

export interface DataQualityReport {
  isFresh: boolean;
  hasFormingCandle: boolean;
  gapCount: number;
  duplicateCount: number;
  staleAgeMs: number;
  connectionOk: boolean;
  warnings: string[];
}

export interface MarketCandlesResponse {
  symbol: string;
  market: MarketCategory;
  provider: ProviderName;
  timeframe: Timeframe;
  dataStatus: DataStatus;
  candles: Candle[];
  quality: DataQualityReport;
  fetchedAt: number;
  error?: string;
}

export interface AssetDefinition {
  symbol: string;
  name: string;
  market: MarketCategory;
  provider: ProviderName;
  baseAsset: string;
  quoteAsset: string;
  minQty: number;
  tickSize: number;
  supported: boolean;
}

export interface StatisticalMetrics {
  sampleSize: number;
  meanReturn: number;
  medianReturn: number;
  variance: number;
  stdDev: number;
  annualizedVolatility: number;
  parkinsonVolatility: number;
  skewness: number;
  kurtosis: number;
  regressionSlope: number;
  regressionR2: number;
  latestZScore: number;
  anomalyDetected: boolean;
  correlationWithBenchmark: number | null;
  covarianceWithBenchmark: number | null;
}

export interface TechnicalIndicatorsSnapshot {
  sma20: number | null;
  sma50: number | null;
  ema9: number | null;
  ema21: number | null;
  ema50: number | null;
  ema200: number | null;
  rsi14: number | null;
  macdLine: number | null;
  macdSignal: number | null;
  macdHistogram: number | null;
  atr14: number | null;
  adx14: number | null;
  plusDI: number | null;
  minusDI: number | null;
  bbUpper: number | null;
  bbMiddle: number | null;
  bbLower: number | null;
  bbBandwidth: number | null;
  vwap: number | null;
  momentum10: number | null;
  relativeVolume: number | null;
}

export type MarketRegime =
  | 'UPTREND'
  | 'DOWNTREND'
  | 'CONSOLIDATION'
  | 'HIGH_VOLATILITY'
  | 'LOW_VOLATILITY'
  | 'BREAKOUT'
  | 'FALSE_BREAKOUT_RISK'
  | 'REGIME_SHIFT';

export interface RegimeAssessment {
  primaryRegime: MarketRegime;
  secondaryFlags: MarketRegime[];
  trendStrength: number;
  volatilityState: 'ELEVATED' | 'NORMAL' | 'COMPRESSED';
  regimeShiftDetected: boolean;
  rationale: string;
}

export interface ExpectancyBreakdown {
  historicalWinRate: number;
  estimatedProbability: number;
  modelConfidence: number;
  statisticalUncertainty: number;
  avgWinPct: number;
  avgLossPct: number;
  estimatedCostsPct: number;
  netExpectancyPct: number;
  sampleTrades: number;
}

export interface QuantAnalysisResult {
  engineVersion: string;
  symbol: string;
  timeframe: Timeframe;
  analyzedAt: number;
  dataSource: string;
  dataStatus: DataStatus;
  insufficientData: boolean;
  insufficientReason?: string;
  closedCandleCount: number;
  referencePrice: number;
  indicators: TechnicalIndicatorsSnapshot;
  indicatorSeries: {
    time: number[];
    ema9: (number | null)[];
    ema21: (number | null)[];
    sma20: (number | null)[];
    bbUpper: (number | null)[];
    bbMiddle: (number | null)[];
    bbLower: (number | null)[];
    vwap: (number | null)[];
    rsi14: (number | null)[];
    macdLine: (number | null)[];
    macdSignal: (number | null)[];
    macdHistogram: (number | null)[];
    atr14: (number | null)[];
    adx14: (number | null)[];
  };
  statistics: StatisticalMetrics;
  regime: RegimeAssessment;
  expectancy: ExpectancyBreakdown;
  parameters: Record<string, number>;
}

export type StrategyType =
  | 'EMA_CROSS'
  | 'RSI_TREND'
  | 'MACD_VOL'
  | 'BREAKOUT'
  | 'VWAP_VOLUME'
  | 'MOMENTUM'
  | 'MEAN_REVERSION'
  | 'TREND_FOLLOWING';

export interface ScannerOpportunity {
  id: string;
  symbol: string;
  market: MarketCategory;
  provider: ProviderName;
  timestamp: number;
  timeframe: Timeframe;
  direction: SignalDirection;
  referencePrice: number;
  estimatedEntry: number;
  stopLoss: number;
  takeProfit: number;
  riskRewardRatio: number;
  mathematicalExpectancy: number;
  qualityScore: number; // Quantitative setup alignment score (0-100), NOT profit probability
  responsibleModel: string;
  strategyType: StrategyType;
  regime: MarketRegime;
  rationale: string;
  dataSource: string;
  dataStatus: DataStatus;
  isClosedCandleBased: boolean;
}

export interface BacktestConfig {
  symbol: string;
  timeframe: Timeframe;
  strategyType: StrategyType;
  initialCapital: number;
  commissionBps: number;
  slippageBps: number;
  spreadBps: number;
  stopLossPct: number;
  takeProfitPct: number;
  fastPeriod?: number;
  slowPeriod?: number;
  rsiPeriod?: number;
  latencyBars?: number;
}

export interface BacktestTrade {
  entryTime: number;
  exitTime: number;
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  exitPrice: number;
  qty: number;
  grossPnl: number;
  costs: number;
  netPnl: number;
  returnPct: number;
  exitReason: 'STOP_LOSS' | 'TAKE_PROFIT' | 'SIGNAL_REVERSE' | 'END_OF_SERIES';
}

export interface BacktestMetrics {
  netProfit: number;
  netProfitPct: number;
  grossProfit: number;
  grossLoss: number;
  winRate: number;
  profitFactor: number;
  expectancy: number;
  sharpeRatio: number;
  sortinoRatio: number;
  maxDrawdown: number;
  maxDrawdownPct: number;
  avgWin: number;
  avgLoss: number;
  totalTrades: number;
}

export interface BacktestResult {
  config: BacktestConfig;
  dataSource: string;
  dataStatus: DataStatus;
  totalCandles: number;
  inSampleMetrics: BacktestMetrics;
  outOfSampleMetrics: BacktestMetrics;
  walkForwardWindows: {
    windowIndex: number;
    trainNetProfitPct: number;
    testNetProfitPct: number;
    testTrades: number;
    testWinRate: number;
  }[];
  equityCurve: { time: number; equity: number; drawdownPct: number; segment: 'IS' | 'OOS' }[];
  trades: BacktestTrade[];
  isValidated: boolean;
  validationNotes: string[];
}

export interface RiskConfig {
  riskPerTradePct: number;
  maxDailyLossPct: number;
  maxWeeklyLossPct: number;
  maxDrawdownPct: number;
  maxDailyTrades: number;
  maxConsecutiveLosses: number;
  maxMarketExposurePct: number;
  maxOpenPositions: number;
  maxLeverage: number;
  killSwitchActive: boolean;
}

export interface RiskValidationRequest {
  capital: number;
  symbol: string;
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  stopLoss?: number;
  takeProfit?: number;
  currentDailyLossPct: number;
  currentWeeklyLossPct: number;
  currentDrawdownPct: number;
  dailyTradesCount: number;
  consecutiveLosses: number;
  openPositionsCount: number;
  currentExposurePct: number;
  spreadBps: number;
  dataIsFresh: boolean;
  connectionHealthy: boolean;
  pointValue?: number;
  feesBps?: number;
  slippageBps?: number;
  riskConfig: RiskConfig;
}

export interface RiskValidationResult {
  approved: boolean;
  reasons: string[];
  recommendedQty: number;
  positionNotional: number;
  maxLossAmount: number;
  riskDistancePct: number;
  effectiveLeverage: number;
  estimatedCosts: number;
}

export interface GeminiStructuredAnalysis {
  asset: string;
  direction: SignalDirection;
  summary: string;
  evidences: string[];
  contraryFactors: string[];
  risks: string[];
  invalidationConditions: string[];
  recommendation: 'ANALYZE_ENTRY' | 'WAIT';
  modelUsed: string;
  generatedAt: number;
}

export interface BrokerConnectorStatus {
  provider: ProviderName;
  name: string;
  environment: 'SANDBOX' | 'PAPER';
  realTradingEnabled: boolean;
  status: 'CONNECTED' | 'DISCONNECTED' | 'NOT_CONFIGURED';
  configuredInServer: boolean;
  message: string;
  supportedMarkets: MarketCategory[];
  lastCheckedAt: number;
}
