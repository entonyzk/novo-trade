export type Language = 'pt-BR' | 'en-US';

export type PageId =
  | 'dashboard'
  | 'market-watch'
  | 'scanner'
  | 'charts'
  | 'signals'
  | 'ai-intelligence'
  | 'quant-engine'
  | 'strategy-lab'
  | 'backtesting'
  | 'paper-trading'
  | 'risk-shield'
  | 'portfolio'
  | 'history'
  | 'reports'
  | 'broker-connect'
  | 'settings'
  | 'admin-center';

export const TRANSLATIONS: Record<
  Language,
  {
    brand: string;
    navGroups: {
      overview: string;
      markets: string;
      intelligence: string;
      execution: string;
      governance: string;
    };
    pages: Record<PageId, string>;
    envIndicators: {
      REAL_LIVE: string;
      REAL_HISTORICAL: string;
      SIMULATED: string;
      UNAVAILABLE: string;
    };
    common: {
      logout: string;
      killSwitch: string;
      killSwitchActive: string;
      killSwitchStandby: string;
      notifications: string;
      refresh: string;
      save: string;
      cancel: string;
      loading: string;
      noData: string;
      disclaimer: string;
    };
  }
> = {
  'pt-BR': {
    brand: 'ZK VYRON TRADER',
    navGroups: {
      overview: 'Terminal',
      markets: 'Mercado e Análise',
      intelligence: 'Motores e Estratégias',
      execution: 'Simulação e Risco',
      governance: 'Conectores e Sistema',
    },
    pages: {
      dashboard: 'Dashboard',
      'market-watch': 'Market Watch',
      scanner: 'Scanner',
      charts: 'Gráficos',
      signals: 'Sinais',
      'ai-intelligence': 'AI Intelligence',
      'quant-engine': 'Quant Engine',
      'strategy-lab': 'Strategy Lab',
      backtesting: 'Backtesting',
      'paper-trading': 'Paper Trading',
      'risk-shield': 'Risk Shield',
      portfolio: 'Portfolio',
      history: 'Histórico',
      reports: 'Relatórios',
      'broker-connect': 'Broker Connect',
      settings: 'Configurações',
      'admin-center': 'Admin Center',
    },
    envIndicators: {
      REAL_LIVE: 'Dados Reais · Tempo Real',
      REAL_HISTORICAL: 'Dados Históricos Reais',
      SIMULATED: 'Ambiente Simulado',
      UNAVAILABLE: 'Dados Indisponíveis',
    },
    common: {
      logout: 'Sair',
      killSwitch: 'Kill Switch',
      killSwitchActive: 'Kill Switch Ativo',
      killSwitchStandby: 'Proteção Armada',
      notifications: 'Notificações',
      refresh: 'Atualizar',
      save: 'Salvar',
      cancel: 'Cancelar',
      loading: 'Carregando',
      noData: 'Sem registros',
      disclaimer:
        'Análises quantitativas e inteligência artificial não garantem rentabilidade. Execução real desabilitada por padrão.',
    },
  },
  'en-US': {
    brand: 'ZK VYRON TRADER',
    navGroups: {
      overview: 'Terminal',
      markets: 'Markets & Charts',
      intelligence: 'Quant & AI Engines',
      execution: 'Simulation & Risk',
      governance: 'Brokers & System',
    },
    pages: {
      dashboard: 'Dashboard',
      'market-watch': 'Market Watch',
      scanner: 'Scanner',
      charts: 'Charts',
      signals: 'Signals',
      'ai-intelligence': 'AI Intelligence',
      'quant-engine': 'Quant Engine',
      'strategy-lab': 'Strategy Lab',
      backtesting: 'Backtesting',
      'paper-trading': 'Paper Trading',
      'risk-shield': 'Risk Shield',
      portfolio: 'Portfolio',
      history: 'History',
      reports: 'Reports',
      'broker-connect': 'Broker Connect',
      settings: 'Settings',
      'admin-center': 'Admin Center',
    },
    envIndicators: {
      REAL_LIVE: 'Real Data · Live Feed',
      REAL_HISTORICAL: 'Real Historical Data',
      SIMULATED: 'Simulated Environment',
      UNAVAILABLE: 'Data Unavailable',
    },
    common: {
      logout: 'Sign Out',
      killSwitch: 'Kill Switch',
      killSwitchActive: 'Kill Switch Active',
      killSwitchStandby: 'Shield Armed',
      notifications: 'Notifications',
      refresh: 'Refresh',
      save: 'Save',
      cancel: 'Cancel',
      loading: 'Loading',
      noData: 'No records',
      disclaimer:
        'Quantitative models and AI analysis do not guarantee profit. Live real-money execution disabled by default.',
    },
  },
};
