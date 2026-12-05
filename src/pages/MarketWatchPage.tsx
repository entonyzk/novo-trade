import { useState } from 'react';
import { RefreshCw, Search, Star } from 'lucide-react';
import { useTerminal } from '../contexts/TerminalContext';
import type { MarketCategory } from '../shared/types';
import { EnvironmentIndicator } from '../components/EnvironmentBadge';

const MARKETS: { id: 'ALL' | MarketCategory; label: string }[] = [
  { id: 'ALL', label: 'Todos' },
  { id: 'CRYPTO', label: 'Criptomoedas' },
  { id: 'FOREX', label: 'Forex' },
  { id: 'STOCKS', label: 'Ações' },
  { id: 'ETFS', label: 'ETFs' },
  { id: 'INDICES', label: 'Índices' },
  { id: 'FUTURES', label: 'Futuros' },
];

export function MarketWatchPage() {
  const {
    catalog,
    tickers,
    marketError,
    refreshTickers,
    watchlistSymbols,
    toggleWatchlistSymbol,
    setSelectedSymbol,
    setActivePage,
  } = useTerminal();

  const [marketFilter, setMarketFilter] = useState<'ALL' | MarketCategory>('ALL');
  const [search, setSearch] = useState('');
  const [onlyFavs, setOnlyFavs] = useState(false);

  const filtered = catalog.filter((asset) => {
    if (marketFilter !== 'ALL' && asset.market !== marketFilter) return false;
    if (onlyFavs && !watchlistSymbols.includes(asset.symbol)) return false;
    if (
      search.trim() &&
      !asset.symbol.toLowerCase().includes(search.toLowerCase()) &&
      !asset.name.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#F5F7FA]">Market Watch Multimercado</h1>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Monitoramento transparente: ativos Binance operam com dados reais; mercados sem bridge configurada exibem indisponibilidade real.
          </p>
        </div>
        <button
          type="button"
          onClick={() => refreshTickers()}
          className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#11141A] border border-white/[0.1] text-xs font-medium text-[#F5F7FA] rounded-md hover:border-white/25 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#C8A24A]" />
          <span>Atualizar Cotações</span>
        </button>
      </div>

      {marketError && (
        <div className="p-3.5 rounded-md bg-[#D97706]/10 border border-[#D97706]/30 text-xs text-[#FCD34D]">
          {marketError}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#11141A] border border-white/[0.08] rounded-lg">
          {MARKETS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMarketFilter(m.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                marketFilter === m.id
                  ? 'bg-[#C8A24A] text-[#07080A]'
                  : 'text-[#9CA3AF] hover:text-[#F5F7FA]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyFavs((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border transition-colors ${
              onlyFavs
                ? 'bg-[#C8A24A]/15 border-[#C8A24A]/40 text-[#DFBE68]'
                : 'bg-[#11141A] border-white/[0.08] text-[#9CA3AF] hover:text-[#F5F7FA]'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            <span>Favoritos</span>
          </button>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar ativo..."
              className="pl-8 pr-3 py-2 bg-[#11141A] border border-white/[0.08] rounded-md text-xs text-[#F5F7FA] placeholder-[#6B7280] focus:outline-none focus:border-[#C8A24A]"
            />
          </div>
        </div>
      </div>

      {/* Data Grid */}
      <div className="bg-[#11141A] border border-white/[0.08] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-[11px] text-[#9CA3AF]">
                <th className="py-3 px-4 font-medium">Fav</th>
                <th className="py-3 px-4 font-medium">Ativo</th>
                <th className="py-3 px-4 font-medium">Mercado · Provedor</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium text-right">Preço</th>
                <th className="py-3 px-4 font-medium text-right">Var. 24h</th>
                <th className="py-3 px-4 font-medium text-right">Volume Quote 24h</th>
                <th className="py-3 px-4 font-medium text-right">Spread</th>
                <th className="py-3 px-5 font-medium text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.04] text-xs font-mono-tabular">
              {filtered.map((asset) => {
                const tk = tickers[asset.symbol];
                const isFav = watchlistSymbols.includes(asset.symbol);
                const status = tk ? tk.dataStatus : 'UNAVAILABLE';
                return (
                  <tr key={asset.symbol} className="hover:bg-white/[0.02] transition-colors">
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => toggleWatchlistSymbol(asset.symbol)}
                        className="p-1 text-[#9CA3AF] hover:text-[#C8A24A]"
                        aria-label={`Favoritar ${asset.symbol}`}
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${isFav ? 'fill-[#C8A24A] text-[#C8A24A]' : ''}`}
                        />
                      </button>
                    </td>
                    <td className="py-3 px-4 font-sans">
                      <div className="font-semibold text-[#F5F7FA]">{asset.symbol}</div>
                      <div className="text-[11px] text-[#6B7280]">{asset.name}</div>
                    </td>
                    <td className="py-3 px-4 font-sans text-[#9CA3AF]">
                      {asset.market} · {asset.provider}
                    </td>
                    <td className="py-3 px-4 font-sans">
                      <EnvironmentIndicator status={status} />
                    </td>
                    <td className="py-3 px-4 text-right text-[#F5F7FA]">
                      {tk ? `$${tk.lastPrice.toLocaleString('en-US', { maximumFractionDigits: 4 })}` : '--'}
                    </td>
                    <td
                      className={`py-3 px-4 text-right ${
                        !tk ? 'text-[#6B7280]' : tk.priceChangePct >= 0 ? 'text-[#22C55E]' : 'text-[#EF4444]'
                      }`}
                    >
                      {tk ? `${tk.priceChangePct >= 0 ? '+' : ''}${tk.priceChangePct.toFixed(2)}%` : '--'}
                    </td>
                    <td className="py-3 px-4 text-right text-[#9CA3AF]">
                      {tk ? `$${(tk.quoteVolume24h / 1_000_000).toFixed(2)}M` : '--'}
                    </td>
                    <td className="py-3 px-4 text-right text-[#9CA3AF]">
                      {tk ? `${tk.spreadBps.toFixed(2)} bps` : '--'}
                    </td>
                    <td className="py-3 px-5 text-right font-sans space-x-3 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={!asset.supported}
                        onClick={() => {
                          setSelectedSymbol(asset.symbol);
                          setActivePage('charts');
                        }}
                        className="text-xs text-[#C8A24A] hover:underline disabled:opacity-40 disabled:no-underline"
                      >
                        Gráfico
                      </button>
                      <button
                        type="button"
                        disabled={!asset.supported}
                        onClick={() => {
                          setSelectedSymbol(asset.symbol);
                          setActivePage('quant-engine');
                        }}
                        className="text-xs text-[#D1D5DB] hover:underline disabled:opacity-40 disabled:no-underline"
                      >
                        Quant
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
