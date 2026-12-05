import { AuthViews } from './components/AuthViews';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TerminalShell } from './components/TerminalShell';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { TerminalProvider, useTerminal } from './contexts/TerminalContext';
import { AdminCenterPage } from './pages/AdminCenterPage';
import { AiIntelligencePage } from './pages/AiIntelligencePage';
import { BacktestingPage } from './pages/BacktestingPage';
import { BrokerConnectPage } from './pages/BrokerConnectPage';
import { ChartsPage } from './pages/ChartsPage';
import { DashboardPage } from './pages/DashboardPage';
import { HistoryPage } from './pages/HistoryPage';
import { MarketWatchPage } from './pages/MarketWatchPage';
import { PaperTradingPage } from './pages/PaperTradingPage';
import { PortfolioPage } from './pages/PortfolioPage';
import { QuantEnginePage } from './pages/QuantEnginePage';
import { ReportsPage } from './pages/ReportsPage';
import { RiskShieldPage } from './pages/RiskShieldPage';
import { ScannerPage } from './pages/ScannerPage';
import { SettingsPage } from './pages/SettingsPage';
import { SignalsPage } from './pages/SignalsPage';
import { StrategyLabPage } from './pages/StrategyLabPage';

function ActivePageRouter() {
  const { activePage } = useTerminal();

  switch (activePage) {
    case 'dashboard':
      return <DashboardPage />;
    case 'market-watch':
      return <MarketWatchPage />;
    case 'scanner':
      return <ScannerPage />;
    case 'charts':
      return <ChartsPage />;
    case 'signals':
      return <SignalsPage />;
    case 'ai-intelligence':
      return <AiIntelligencePage />;
    case 'quant-engine':
      return <QuantEnginePage />;
    case 'strategy-lab':
      return <StrategyLabPage />;
    case 'backtesting':
      return <BacktestingPage />;
    case 'paper-trading':
      return <PaperTradingPage />;
    case 'risk-shield':
      return <RiskShieldPage />;
    case 'portfolio':
      return <PortfolioPage />;
    case 'history':
      return <HistoryPage />;
    case 'reports':
      return <ReportsPage />;
    case 'broker-connect':
      return <BrokerConnectPage />;
    case 'settings':
      return <SettingsPage />;
    case 'admin-center':
      return <AdminCenterPage />;
    default:
      return <DashboardPage />;
  }
}

function RootGate() {
  const { user, authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#07080A] text-[#F5F7FA] flex flex-col items-center justify-center gap-3">
        <span className="text-sm font-bold tracking-[0.2em] text-[#C8A24A]">
          ZK VYRON TRADER
        </span>
        <span className="text-xs text-[#9CA3AF]">Inicializando sessão e verificando integridade...</span>
      </div>
    );
  }

  if (!user || !user.emailVerified) {
    return <AuthViews />;
  }

  return (
    <TerminalProvider>
      <TerminalShell>
        <ActivePageRouter />
      </TerminalShell>
    </TerminalProvider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <RootGate />
      </AuthProvider>
    </ErrorBoundary>
  );
}
