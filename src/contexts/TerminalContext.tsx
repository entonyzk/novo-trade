import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  AssetDefinition,
  MarketCategory,
  RiskConfig,
  RiskValidationResult,
  Ticker24h,
  Timeframe,
} from '../shared/types';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { TRANSLATIONS, type Language, type PageId } from '../i18n/translations';
import { useAuth } from './AuthContext';

export interface PaperAccountDoc {
  id: string;
  userId: string;
  currency: 'USDT' | 'USD' | 'BRL';
  initialCapital: number;
  balance: number;
  equity: number;
  simulated: boolean;
}

export interface PaperPositionDoc {
  id: string;
  userId: string;
  accountId: string;
  symbol: string;
  side: 'LONG' | 'SHORT';
  quantity: number;
  entryPrice: number;
  stopLoss: number;
  takeProfit?: number;
  status: 'OPEN' | 'CLOSED';
  strategy?: string;
  signalId?: string;
  createdAt?: unknown;
}

export interface PaperTradeDoc {
  id: string;
  userId: string;
  accountId: string;
  symbol: string;
  side: 'LONG' | 'SHORT';
  quantity: number;
  entryPrice: number;
  exitPrice: number;
  costs: number;
  netPnl: number;
  strategy?: string;
  signalId?: string;
  closedAt?: { seconds: number };
}

export interface RiskEventDoc {
  id: string;
  eventType: string;
  reason: string;
  symbol?: string;
  createdAt?: { seconds: number };
}

export interface NotificationDoc {
  id: string;
  title: string;
  message: string;
  category: 'RISK' | 'SIGNAL' | 'SYSTEM' | 'EXECUTION';
  read: boolean;
  createdAt?: { seconds: number };
}

export interface SignalDoc {
  id: string;
  symbol: string;
  market?: string;
  timeframe?: string;
  direction: 'LONG' | 'SHORT' | 'WAIT';
  referencePrice: number;
  estimatedEntry?: number;
  stopLoss?: number;
  takeProfit?: number;
  riskReward?: number;
  expectancy?: number;
  qualityScore?: number;
  modelName?: string;
  rationale?: string;
  status: 'ACTIVE' | 'EXECUTED' | 'INVALIDATED' | 'EXPIRED';
  dataSource?: string;
  createdAt?: { seconds: number };
}

export interface StrategyDoc {
  id: string;
  name: string;
  type: string;
  description?: string;
  active: boolean;
  createdAt?: { seconds: number };
}

export interface BacktestRunDoc {
  id: string;
  symbol: string;
  timeframe: string;
  strategyType: string;
  netProfit: number;
  winRate?: number;
  profitFactor?: number;
  sharpeRatio?: number;
  maxDrawdownPct?: number;
  totalTrades: number;
  isValidated: boolean;
  dataSource?: string;
  createdAt?: { seconds: number };
}

export interface AuditLogDoc {
  id: string;
  userId: string;
  action: string;
  module: string;
  details: string;
  createdAt?: { seconds: number };
}

const DEFAULT_RISK_CONFIG: RiskConfig = {
  riskPerTradePct: 1,
  maxDailyLossPct: 3,
  maxWeeklyLossPct: 7,
  maxDrawdownPct: 12,
  maxDailyTrades: 10,
  maxConsecutiveLosses: 3,
  maxMarketExposurePct: 40,
  maxOpenPositions: 4,
  maxLeverage: 2,
  killSwitchActive: false,
};

interface TerminalContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (typeof TRANSLATIONS)['pt-BR'];
  activePage: PageId;
  setActivePage: (page: PageId) => void;
  selectedSymbol: string;
  setSelectedSymbol: (sym: string) => void;
  selectedTimeframe: Timeframe;
  setSelectedTimeframe: (tf: Timeframe) => void;
  catalog: AssetDefinition[];
  tickers: Record<string, Ticker24h>;
  marketError: string | null;
  streamConnected: boolean;
  refreshTickers: () => Promise<void>;
  paperAccount: PaperAccountDoc | null;
  paperPositions: PaperPositionDoc[];
  paperTrades: PaperTradeDoc[];
  riskConfig: RiskConfig;
  riskEvents: RiskEventDoc[];
  notifications: NotificationDoc[];
  signals: SignalDoc[];
  strategies: StrategyDoc[];
  backtestRuns: BacktestRunDoc[];
  auditLogs: AuditLogDoc[];
  watchlistSymbols: string[];
  toggleWatchlistSymbol: (symbol: string) => Promise<void>;
  updateRiskConfig: (next: RiskConfig) => Promise<void>;
  toggleKillSwitch: (active: boolean, reason?: string) => Promise<void>;
  executePaperOrder: (params: {
    symbol: string;
    side: 'LONG' | 'SHORT';
    stopLoss: number;
    takeProfit?: number;
    strategy?: string;
    signalId?: string;
  }) => Promise<{ ok: boolean; message: string; validation?: RiskValidationResult }>;
  closePaperPosition: (pos: PaperPositionDoc) => Promise<{ ok: boolean; message: string }>;
  resetPaperAccount: (initialCapital: number, currency: 'USDT' | 'USD' | 'BRL') => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  recordAuditLog: (action: string, module: string, details: string) => Promise<void>;
  pushNotification: (title: string, message: string, category: NotificationDoc['category']) => Promise<void>;
}

const TerminalContext = createContext<TerminalContextValue | null>(null);

export function TerminalProvider({ children }: { children: React.ReactNode }) {
  const { user, authReady } = useAuth();
  const [language, setLanguageState] = useState<Language>('pt-BR');
  const [activePage, setActivePage] = useState<PageId>('dashboard');
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTCUSDT');
  const [selectedTimeframe, setSelectedTimeframe] = useState<Timeframe>('15m');

  const [catalog, setCatalog] = useState<AssetDefinition[]>([]);
  const [tickers, setTickers] = useState<Record<string, Ticker24h>>({});
  const [marketError, setMarketError] = useState<string | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);

  const [paperAccount, setPaperAccount] = useState<PaperAccountDoc | null>(null);
  const [paperPositions, setPaperPositions] = useState<PaperPositionDoc[]>([]);
  const [paperTrades, setPaperTrades] = useState<PaperTradeDoc[]>([]);
  const [riskConfig, setRiskConfig] = useState<RiskConfig>(DEFAULT_RISK_CONFIG);
  const [riskEvents, setRiskEvents] = useState<RiskEventDoc[]>([]);
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [signals, setSignals] = useState<SignalDoc[]>([]);
  const [strategies, setStrategies] = useState<StrategyDoc[]>([]);
  const [backtestRuns, setBacktestRuns] = useState<BacktestRunDoc[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogDoc[]>([]);
  const [watchlistSymbols, setWatchlistSymbols] = useState<string[]>(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT']);

  const refreshTickers = useCallback(async (market?: MarketCategory) => {
    try {
      const qs = market ? `?market=${encodeURIComponent(market)}` : '';
      const res = await fetch(`/api/market/tickers${qs}`);
      const data = await res.json();
      if (Array.isArray(data.tickers)) {
        setTickers((prev) => {
          const next = { ...prev };
          for (const tk of data.tickers as Ticker24h[]) {
            next[tk.symbol] = tk;
          }
          return next;
        });
      }
      setMarketError(data.error ?? null);
    } catch (err) {
      setMarketError(err instanceof Error ? err.message : 'Erro ao consultar cotações.');
    }
  }, []);

  // Load market catalog & SSE real-time stream
  useEffect(() => {
    fetch('/api/market/catalog')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data.assets)) setCatalog(data.assets);
      })
      .catch(() => {});

    refreshTickers();
    const interval = setInterval(() => refreshTickers(), 30_000);

    const es = new EventSource('/api/market/stream');
    es.onopen = () => setStreamConnected(true);
    es.onmessage = (ev) => {
      try {
        const ticker = JSON.parse(ev.data) as Ticker24h;
        if (ticker?.symbol) {
          setStreamConnected(true);
          setTickers((prev) => ({ ...prev, [ticker.symbol]: ticker }));
        }
      } catch {
        // Ignore keepalive or malformed frame
      }
    };
    es.onerror = () => setStreamConnected(false);

    return () => {
      clearInterval(interval);
      es.close();
    };
  }, [refreshTickers]);

  // Attach Firestore listeners only when user is authenticated & verified
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const uid = user.uid;
    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'user_preferences', uid),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            if (d.language === 'pt-BR' || d.language === 'en-US') setLanguageState(d.language);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `user_preferences/${uid}`),
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'paper_accounts', `paper_${uid}`),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            setPaperAccount({
              id: snap.id,
              userId: d.userId,
              currency: d.currency,
              initialCapital: d.initialCapital,
              balance: d.balance,
              equity: d.equity,
              simulated: d.simulated,
            });
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `paper_accounts/paper_${uid}`),
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'risk_settings', uid),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            setRiskConfig({
              riskPerTradePct: d.riskPerTradePct ?? 1,
              maxDailyLossPct: d.maxDailyLossPct ?? 3,
              maxWeeklyLossPct: d.maxWeeklyLossPct ?? 7,
              maxDrawdownPct: d.maxDrawdownPct ?? 12,
              maxDailyTrades: d.maxDailyTrades ?? 10,
              maxConsecutiveLosses: d.maxConsecutiveLosses ?? 3,
              maxMarketExposurePct: d.maxMarketExposurePct ?? 40,
              maxOpenPositions: d.maxOpenPositions ?? 4,
              maxLeverage: d.maxLeverage ?? 2,
              killSwitchActive: Boolean(d.killSwitchActive),
            });
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `risk_settings/${uid}`),
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'watchlists', `wl_${uid}`),
        (snap) => {
          if (snap.exists() && Array.isArray(snap.data().symbols)) {
            setWatchlistSymbols(snap.data().symbols);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, `watchlists/wl_${uid}`),
      ),
    );

    const watchCollection = <T,>(
      colName: string,
      orderField: string,
      maxDocs: number,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
    ) => {
      const q = query(
        collection(db, colName),
        where('userId', '==', uid),
        orderBy(orderField, 'desc'),
        limit(maxDocs),
      );
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            setter(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }) as T));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, colName),
        ),
      );
    };

    watchCollection<PaperPositionDoc>('paper_positions', 'createdAt', 40, setPaperPositions);
    watchCollection<PaperTradeDoc>('paper_trades', 'closedAt', 80, setPaperTrades);
    watchCollection<RiskEventDoc>('risk_events', 'createdAt', 40, setRiskEvents);
    watchCollection<NotificationDoc>('notifications', 'createdAt', 30, setNotifications);
    watchCollection<SignalDoc>('trading_signals', 'createdAt', 50, setSignals);
    watchCollection<StrategyDoc>('strategies', 'createdAt', 30, setStrategies);
    watchCollection<BacktestRunDoc>('backtest_runs', 'createdAt', 30, setBacktestRuns);
    watchCollection<AuditLogDoc>('audit_logs', 'createdAt', 60, setAuditLogs);

    return () => {
      for (const unsub of unsubs) unsub();
    };
  }, [authReady, user]);

  const recordAuditLog = useCallback(
    async (action: string, module: string, details: string) => {
      if (!user || !user.emailVerified) return;
      try {
        await addDoc(collection(db, 'audit_logs'), {
          userId: user.uid,
          action: action.slice(0, 80),
          module: module.slice(0, 64),
          details: details.slice(0, 600),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'audit_logs');
      }
    },
    [user],
  );

  const pushNotification = useCallback(
    async (title: string, message: string, category: NotificationDoc['category']) => {
      if (!user || !user.emailVerified) return;
      try {
        await addDoc(collection(db, 'notifications'), {
          userId: user.uid,
          title: title.slice(0, 120),
          message: message.slice(0, 500),
          category,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'notifications');
      }
    },
    [user],
  );

  const setLanguage = async (lang: Language) => {
    setLanguageState(lang);
    if (user && user.emailVerified) {
      try {
        await updateDoc(doc(db, 'user_preferences', user.uid), {
          language: lang,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `user_preferences/${user.uid}`);
      }
    }
  };

  const toggleWatchlistSymbol = async (symbol: string) => {
    const clean = symbol.toUpperCase();
    const next = watchlistSymbols.includes(clean)
      ? watchlistSymbols.filter((s) => s !== clean)
      : [...watchlistSymbols, clean].slice(0, 30);
    setWatchlistSymbols(next);

    if (user && user.emailVerified) {
      try {
        const ref = doc(db, 'watchlists', `wl_${user.uid}`);
        await setDoc(
          ref,
          {
            userId: user.uid,
            name: 'Favoritos Principais',
            symbols: next,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true },
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `watchlists/wl_${user.uid}`);
      }
    }
  };

  const updateRiskConfig = async (next: RiskConfig) => {
    if (!user || !user.emailVerified) return;
    try {
      await updateDoc(doc(db, 'risk_settings', user.uid), {
        ...next,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog('UPDATE_RISK_SETTINGS', 'RiskShield', `Risco/op=${next.riskPerTradePct}%, DD max=${next.maxDrawdownPct}%`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `risk_settings/${user.uid}`);
    }
  };

  const toggleKillSwitch = async (active: boolean, reason?: string) => {
    if (!user || !user.emailVerified) return;
    try {
      await updateDoc(doc(db, 'risk_settings', user.uid), {
        killSwitchActive: active,
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'risk_events'), {
        userId: user.uid,
        eventType: active ? 'KILL_SWITCH_ON' : 'KILL_SWITCH_OFF',
        reason: (reason || (active ? 'Acionamento manual de emergência pelo operador.' : 'Desativação manual após revisão.')).slice(0, 500),
        createdAt: serverTimestamp(),
      });
      await recordAuditLog(active ? 'KILL_SWITCH_ACTIVATED' : 'KILL_SWITCH_DEACTIVATED', 'RiskShield', reason || 'Manual toggle');
      await pushNotification(
        active ? 'Kill Switch Ativado' : 'Kill Switch Desativado',
        active ? 'Novas entradas bloqueadas imediatamente pelo Risk Shield.' : 'Proteção armada em modo padrão.',
        'RISK',
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'risk_settings');
    }
  };

  const executePaperOrder: TerminalContextValue['executePaperOrder'] = async (params) => {
    if (!user || !user.emailVerified || !paperAccount) {
      return { ok: false, message: 'Conta simulada indisponível ou e-mail não verificado.' };
    }

    const ticker = tickers[params.symbol];
    if (!ticker || ticker.dataStatus === 'UNAVAILABLE' || ticker.lastPrice <= 0) {
      return { ok: false, message: `Cotação real indisponível para ${params.symbol}. Ordem simulada não executada.` };
    }

    const openPos = paperPositions.filter((p) => p.status === 'OPEN');
    const currentExposureNotional = openPos.reduce((acc, p) => acc + p.quantity * p.entryPrice, 0);
    const currentExposurePct = paperAccount.equity > 0 ? (currentExposureNotional / paperAccount.equity) * 100 : 0;

    const nowSec = Math.floor(Date.now() / 1000);
    const dayAgo = nowSec - 86400;
    const weekAgo = nowSec - 7 * 86400;

    const dailyPnl = paperTrades
      .filter((tr) => (tr.closedAt?.seconds ?? 0) >= dayAgo)
      .reduce((acc, tr) => acc + tr.netPnl, 0);
    const weeklyPnl = paperTrades
      .filter((tr) => (tr.closedAt?.seconds ?? 0) >= weekAgo)
      .reduce((acc, tr) => acc + tr.netPnl, 0);

    const currentDailyLossPct = dailyPnl < 0 && paperAccount.initialCapital > 0
      ? (Math.abs(dailyPnl) / paperAccount.initialCapital) * 100
      : 0;
    const currentWeeklyLossPct = weeklyPnl < 0 && paperAccount.initialCapital > 0
      ? (Math.abs(weeklyPnl) / paperAccount.initialCapital) * 100
      : 0;
    const currentDrawdownPct =
      paperAccount.equity < paperAccount.initialCapital
        ? ((paperAccount.initialCapital - paperAccount.equity) / paperAccount.initialCapital) * 100
        : 0;

    let consecutiveLosses = 0;
    for (const tr of paperTrades) {
      if (tr.netPnl < 0) consecutiveLosses++;
      else break;
    }

    const dailyTradesCount = paperTrades.filter((tr) => (tr.closedAt?.seconds ?? 0) >= dayAgo).length;

    const entryPrice = params.side === 'LONG' ? ticker.askPrice || ticker.lastPrice : ticker.bidPrice || ticker.lastPrice;
    const dataIsFresh = Date.now() - ticker.updatedAt < 120_000;

    const validation = await apiFetch<RiskValidationResult>('/api/risk/validate', {
      method: 'POST',
      body: JSON.stringify({
        capital: paperAccount.balance,
        symbol: params.symbol,
        side: params.side,
        entryPrice,
        stopLoss: params.stopLoss,
        takeProfit: params.takeProfit,
        currentDailyLossPct,
        currentWeeklyLossPct,
        currentDrawdownPct,
        dailyTradesCount,
        consecutiveLosses,
        openPositionsCount: openPos.length,
        currentExposurePct,
        spreadBps: ticker.spreadBps || 2,
        dataIsFresh,
        connectionHealthy: true,
        feesBps: 10,
        slippageBps: 5,
        riskConfig,
      }),
    });

    if (!validation.approved) {
      await addDoc(collection(db, 'risk_events'), {
        userId: user.uid,
        eventType: 'BLOCKED_ORDER',
        reason: validation.reasons.join(' ').slice(0, 500),
        symbol: params.symbol,
        createdAt: serverTimestamp(),
      });
      return { ok: false, message: validation.reasons.join(' '), validation };
    }

    const slippageMult = params.side === 'LONG' ? 1.0005 : 0.9995;
    const fillPrice = Number((entryPrice * slippageMult).toFixed(4));
    const entryFee = Number((validation.recommendedQty * fillPrice * 0.001).toFixed(4));
    const slippageCost = Number((validation.recommendedQty * Math.abs(fillPrice - entryPrice)).toFixed(4));

    try {
      await addDoc(collection(db, 'paper_orders'), {
        userId: user.uid,
        accountId: paperAccount.id,
        symbol: params.symbol,
        side: params.side,
        quantity: validation.recommendedQty,
        executedPrice: fillPrice,
        fees: entryFee,
        slippageCost,
        status: 'FILLED',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'paper_positions'), {
        userId: user.uid,
        accountId: paperAccount.id,
        symbol: params.symbol,
        side: params.side,
        quantity: validation.recommendedQty,
        entryPrice: fillPrice,
        stopLoss: params.stopLoss,
        ...(params.takeProfit ? { takeProfit: params.takeProfit } : {}),
        status: 'OPEN',
        strategy: (params.strategy || 'MANUAL_SIMULATED').slice(0, 64),
        ...(params.signalId ? { signalId: params.signalId } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const nextBalance = Math.max(0, Number((paperAccount.balance - entryFee).toFixed(2)));
      await updateDoc(doc(db, 'paper_accounts', paperAccount.id), {
        balance: nextBalance,
        equity: nextBalance,
        updatedAt: serverTimestamp(),
      });

      await recordAuditLog(
        'PAPER_ORDER_EXECUTED',
        'PaperTrading',
        `${params.side} ${validation.recommendedQty} ${params.symbol} @ ${fillPrice} (Simulado)`,
      );

      return {
        ok: true,
        message: `Posição simulada ${params.side} aberta em ${params.symbol} (${validation.recommendedQty} @ ${fillPrice}).`,
        validation,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'paper_positions');
    }
  };

  const closePaperPosition = async (pos: PaperPositionDoc) => {
    if (!user || !user.emailVerified || !paperAccount) {
      return { ok: false, message: 'Conta simulada indisponível.' };
    }
    const ticker = tickers[pos.symbol];
    if (!ticker || ticker.lastPrice <= 0) {
      return { ok: false, message: `Cotação indisponível para encerrar ${pos.symbol}.` };
    }

    const baseExit = pos.side === 'LONG' ? ticker.bidPrice || ticker.lastPrice : ticker.askPrice || ticker.lastPrice;
    const exitPrice = Number((pos.side === 'LONG' ? baseExit * 0.9995 : baseExit * 1.0005).toFixed(4));
    const exitFee = Number((pos.quantity * exitPrice * 0.001).toFixed(4));
    const grossPnl =
      pos.side === 'LONG'
        ? (exitPrice - pos.entryPrice) * pos.quantity
        : (pos.entryPrice - exitPrice) * pos.quantity;
    const netPnl = Number((grossPnl - exitFee).toFixed(2));

    try {
      await updateDoc(doc(db, 'paper_positions', pos.id), {
        status: 'CLOSED',
        updatedAt: serverTimestamp(),
      });

      await addDoc(collection(db, 'paper_trades'), {
        userId: user.uid,
        accountId: paperAccount.id,
        symbol: pos.symbol,
        side: pos.side,
        quantity: pos.quantity,
        entryPrice: pos.entryPrice,
        exitPrice,
        costs: exitFee,
        netPnl,
        strategy: pos.strategy || 'MANUAL_SIMULATED',
        ...(pos.signalId ? { signalId: pos.signalId } : {}),
        closedAt: serverTimestamp(),
      });

      const nextBalance = Math.max(0, Number((paperAccount.balance + netPnl).toFixed(2)));
      await updateDoc(doc(db, 'paper_accounts', paperAccount.id), {
        balance: nextBalance,
        equity: nextBalance,
        updatedAt: serverTimestamp(),
      });

      await recordAuditLog(
        'PAPER_POSITION_CLOSED',
        'PaperTrading',
        `Encerrada ${pos.side} ${pos.symbol} @ ${exitPrice} | PnL líquido: ${netPnl}`,
      );

      return { ok: true, message: `Posição encerrada @ ${exitPrice}. Resultado líquido simulado: ${netPnl.toFixed(2)} ${paperAccount.currency}.` };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `paper_positions/${pos.id}`);
    }
  };

  const resetPaperAccount = async (initialCapital: number, currency: 'USDT' | 'USD' | 'BRL') => {
    if (!user || !user.emailVerified || !paperAccount) return;
    const cap = Math.max(100, Math.min(10_000_000, initialCapital));
    try {
      for (const pos of paperPositions.filter((p) => p.status === 'OPEN')) {
        await updateDoc(doc(db, 'paper_positions', pos.id), {
          status: 'CLOSED',
          updatedAt: serverTimestamp(),
        });
      }
      await updateDoc(doc(db, 'paper_accounts', paperAccount.id), {
        currency,
        initialCapital: cap,
        balance: cap,
        equity: cap,
        updatedAt: serverTimestamp(),
      });
      await recordAuditLog('PAPER_ACCOUNT_RESET', 'PaperTrading', `Capital reiniciado para ${cap} ${currency}`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `paper_accounts/${paperAccount.id}`);
    }
  };

  const markNotificationRead = async (id: string) => {
    try {
      await updateDoc(doc(db, 'notifications', id), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${id}`);
    }
  };

  return (
    <TerminalContext.Provider
      value={{
        language,
        setLanguage,
        t: TRANSLATIONS[language],
        activePage,
        setActivePage,
        selectedSymbol,
        setSelectedSymbol,
        selectedTimeframe,
        setSelectedTimeframe,
        catalog,
        tickers,
        marketError,
        streamConnected,
        refreshTickers,
        paperAccount,
        paperPositions,
        paperTrades,
        riskConfig,
        riskEvents,
        notifications,
        signals,
        strategies,
        backtestRuns,
        auditLogs,
        watchlistSymbols,
        toggleWatchlistSymbol,
        updateRiskConfig,
        toggleKillSwitch,
        executePaperOrder,
        closePaperPosition,
        resetPaperAccount,
        markNotificationRead,
        recordAuditLog,
        pushNotification,
      }}
    >
      {children}
    </TerminalContext.Provider>
  );
}

export function useTerminal(): TerminalContextValue {
  const ctx = useContext(TerminalContext);
  if (!ctx) throw new Error('useTerminal must be used inside TerminalProvider');
  return ctx;
}
