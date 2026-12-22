import React, { useState, useMemo, useEffect } from 'react';
import { Product, MarketPrice } from '../types';
import { PRODUCTS, MOCK_PRICE_DATA } from '../constants';
import { fetchMandiPrices, getHybridMandiPrices } from '../services/mandiService';

const MarketDashboard: React.FC = () => {
  const [selectedProductId, setSelectedProductId] = useState<string>(PRODUCTS[0].id);
  const [filterText, setFilterText] = useState('');
  const [sortConfig, setSortConfig] = useState<{ key: keyof MarketPrice, direction: 'asc' | 'desc' } | null>(null);
  const [marketPrices, setMarketPrices] = useState<MarketPrice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentProduct = PRODUCTS.find(p => p.id === selectedProductId);

  useEffect(() => {
    const loadPrices = async () => {
      if (!currentProduct) return;
      setLoading(true);
      setError(null);
      try {
        const data = await getHybridMandiPrices(selectedProductId, currentProduct.name);
        setMarketPrices(data);
      } catch (err: any) {
        if (err.message === 'API_KEY_MISSING') {
          setError('Please update your API key in the .env.local file to see live data.');
        } else {
          setError('Switching to estimated rates due to connection issue.');
        }
        setMarketPrices(MOCK_PRICE_DATA(selectedProductId));
      } finally {
        // Minor delay to prevent flicker if data is cached
        setTimeout(() => setLoading(false), 100);
      }
    };
    loadPrices();
  }, [selectedProductId, currentProduct]);

  const stats = useMemo(() => {
    if (!marketPrices || marketPrices.length === 0) {
      return { highest: 0, lowest: 0, avg: 0, volatility: "0.0" };
    }
    const prices = marketPrices.map(m => m.price);
    const avg = prices.reduce((a, b) => a + b, 0) / prices.length;
    return {
      highest: Math.max(...prices),
      lowest: Math.min(...prices),
      avg: Math.round(avg),
      volatility: avg > 0 ? (((Math.max(...prices) - Math.min(...prices)) / avg) * 100).toFixed(1) : "0.0"
    };
  }, [marketPrices]);

  const sortedAndFiltered = useMemo(() => {
    let items = marketPrices.filter(m =>
      m.marketName.toLowerCase().includes(filterText.toLowerCase()) ||
      m.location.toLowerCase().includes(filterText.toLowerCase())
    );

    if (sortConfig) {
      items.sort((a, b) => {
        if (a[sortConfig.key] < b[sortConfig.key]) return sortConfig.direction === 'asc' ? -1 : 1;
        if (a[sortConfig.key] > b[sortConfig.key]) return sortConfig.direction === 'asc' ? 1 : -1;
        return 0;
      });
    }
    return items;
  }, [marketPrices, filterText, sortConfig]);

  const handleSort = (key: keyof MarketPrice) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 sm:gap-8">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="px-3 py-1 bg-blue-500/10 border border-blue-500/20 rounded-full text-[10px] font-black uppercase text-blue-500 tracking-widest">Live Mandi Data</div>
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-none">Mandi Rates Across India</h2>
          <p className="text-slate-400 text-sm sm:text-base font-medium">Comparing prices for <span className="text-white font-bold">{currentProduct?.name}</span> in all States and Districts.</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-4 sm:w-auto w-full">
          <div className="relative group sm:w-60">
            <select
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              className="appearance-none bg-slate-900 border border-white/10 text-white rounded-xl sm:rounded-2xl px-5 py-3.5 sm:py-4 pr-12 focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500/50 outline-none transition-all cursor-pointer font-bold w-full shadow-lg text-sm sm:text-base"
            >
              {PRODUCTS.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500 font-bold group-hover:text-blue-400 transition-colors">↓</div>
          </div>
          <div className="relative flex-1 sm:w-80">
            <div className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">🔍</div>
            <input
              type="text"
              placeholder="Search by Mandi, State, or District..."
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              className="bg-slate-900 border border-white/10 text-white rounded-xl sm:rounded-2xl pl-12 pr-6 py-3.5 sm:py-4 focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500/50 outline-none w-full transition-all shadow-lg font-medium text-sm sm:text-base"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-2xl text-amber-500 text-sm font-bold flex items-center gap-3">
          <span>⚠️</span> {error}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-6">
        <StatCard label="Average Rate" value={stats.avg} unit={currentProduct?.unit} icon="📊" gradient="from-blue-600/30 via-blue-900/40 to-slate-900/60" accent="blue" />
        <StatCard label="Highest Rate" value={stats.highest} unit={currentProduct?.unit} icon="🎯" gradient="from-emerald-600/30 via-emerald-900/40 to-slate-900/60" accent="green" />
        <StatCard label="Lowest Rate" value={stats.lowest} unit={currentProduct?.unit} icon="📉" gradient="from-rose-600/30 via-rose-900/40 to-slate-900/60" accent="orange" />
        <StatCard label="Difference" value={`${stats.volatility}%`} icon="🌊" gradient="from-purple-600/30 via-purple-900/40 to-slate-900/60" accent="purple" />
      </div>

      <div className="glass-card rounded-2xl sm:rounded-[2.5rem] overflow-hidden shadow-2xl border border-white/5">
        <div className="overflow-x-auto no-scrollbar max-h-[600px] overflow-y-auto">
          <table className="w-full text-left min-w-[800px]">
            <thead className="sticky top-0 z-20 bg-[#0f172a]">
              <tr className="text-slate-400 text-[10px] uppercase font-black tracking-[0.25em]">
                <th className="px-6 sm:px-10 py-5 sm:py-7 cursor-pointer hover:text-white transition-colors" onClick={() => handleSort('marketName')}>Mandi Name</th>
                <th className="px-6 sm:px-10 py-5 sm:py-7 cursor-pointer hover:text-white transition-colors" onClick={() => handleSort('location')}>District / State</th>
                <th className="px-6 sm:px-10 py-5 sm:py-7 cursor-pointer hover:text-white transition-colors" onClick={() => handleSort('price')}>Price Today</th>
                <th className="px-6 sm:px-10 py-5 sm:py-7 cursor-pointer hover:text-white transition-colors" onClick={() => handleSort('changePercent')}>vs average</th>
                <th className="px-6 sm:px-10 py-5 sm:py-7 text-center">Market Pulse</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 relative">
              {loading && sortedAndFiltered.length === 0 ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={`skeleton-${idx}`} className="animate-pulse border-b border-white/5">
                    <td className="px-6 sm:px-10 py-5 sm:py-6">
                      <div className="h-5 bg-white/10 rounded-md w-32 mb-2"></div>
                      <div className="h-3 bg-white/5 rounded-md w-24"></div>
                    </td>
                    <td className="px-6 sm:px-10 py-5 sm:py-6">
                      <div className="h-4 bg-white/10 rounded-md w-28"></div>
                    </td>
                    <td className="px-6 sm:px-10 py-5 sm:py-6">
                      <div className="h-6 bg-white/10 rounded-md w-24 mb-1"></div>
                      <div className="h-3 bg-white/5 rounded-md w-16"></div>
                    </td>
                    <td className="px-6 sm:px-10 py-5 sm:py-6">
                      <div className="h-6 bg-white/10 rounded-xl w-24"></div>
                    </td>
                    <td className="px-6 sm:px-10 py-5 sm:py-6 text-center">
                      <div className="h-8 bg-white/10 rounded-2xl w-28 mx-auto"></div>
                    </td>
                  </tr>
                ))
              ) : (
                sortedAndFiltered.map((m, idx) => (
                <tr key={idx} className="group hover:bg-white/10 transition-all duration-300">
                  <td className="px-6 sm:px-10 py-5 sm:py-6">
                    <div className="flex items-center gap-2">
                      <div className="font-bold text-white text-base group-hover:translate-x-1 transition-transform">{m.marketName}</div>
                      {m.isEstimated && (
                        <span className="px-1.5 py-0.5 bg-amber-500/10 border border-amber-500/30 text-[8px] font-black text-amber-500 rounded uppercase tracking-tighter">Estimated</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 font-bold uppercase mt-1 tracking-wider opacity-60 group-hover:opacity-100 transition-opacity">Updated: {m.lastUpdate}</div>
                  </td>
                  <td className="px-6 sm:px-10 py-5 sm:py-6">
                    <div className="text-slate-300 font-semibold">{m.location}</div>
                  </td>
                  <td className="px-6 sm:px-10 py-5 sm:py-6">
                    <div className="text-white font-black text-lg sm:text-xl tracking-tight">₹{m.price.toLocaleString()}</div>
                    <div className="text-[9px] text-slate-500 font-bold uppercase tracking-tighter">PER {currentProduct?.unit}</div>
                  </td>
                  <td className="px-6 sm:px-10 py-5 sm:py-6">
                    <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl font-black text-sm ${m.changePercent >= 0 ? 'bg-rose-500/10 text-rose-400' : 'bg-emerald-500/10 text-emerald-400'}`}>
                      {m.changePercent >= 0 ? '▲ High' : '▼ Low'} {Math.abs(m.changePercent)}%
                    </div>
                  </td>
                  <td className="px-6 sm:px-10 py-5 sm:py-6 text-center">
                    <div className={`px-4 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest border transition-all ${m.changePercent <= 0
                      ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400 group-hover:bg-emerald-500/20'
                      : 'bg-rose-500/10 border-rose-500/20 text-rose-400 group-hover:bg-rose-500/20'
                      }`}>
                      {m.changePercent <= 0 ? 'Good to Buy' : 'High Sale'}
                    </div>
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
        {sortedAndFiltered.length === 0 && (
          <div className="p-20 text-center text-slate-500 font-bold">
            No mandis found in that location. Try searching for a State like "Punjab" or "Maharashtra".
          </div>
        )}
        <div className="px-6 sm:px-10 py-4 bg-white/5 border-t border-white/5 text-[10px] text-slate-500 font-medium">
          Note: This list only shows Mandis that have reported sales to the Government (Agmarknet) in the last 24-48 hours. If your State is missing, it may be outside the current harvest or trading window.
        </div>
      </div>
    </div>
  );
};

const StatCard: React.FC<{ label: string, value: string | number, unit?: string, icon: string, gradient: string, accent: 'blue' | 'green' | 'orange' | 'purple' }> = ({ label, value, unit, icon, gradient, accent }) => {
  const accentColors = {
    blue: 'text-blue-400 bg-blue-500/20',
    green: 'text-emerald-400 bg-emerald-500/20',
    orange: 'text-orange-400 bg-orange-500/20',
    purple: 'text-purple-400 bg-purple-500/20'
  };

  return (
    <div className={`group relative p-6 sm:p-8 rounded-2xl sm:rounded-[2rem] bg-gradient-to-br ${gradient} border border-white/5 hover:border-white/15 transition-all duration-500 hover:-translate-y-1 sm:hover:-translate-y-2 overflow-hidden shadow-2xl`}>
      <div className="absolute top-0 right-0 p-4 opacity-[0.03] group-hover:opacity-[0.08] transition-opacity duration-500 pointer-events-none">
        <div className="text-7xl sm:text-9xl rotate-12">{icon}</div>
      </div>
      <div className="relative z-10 space-y-3 sm:space-y-4">
        <div className="flex items-center gap-3">
          <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center text-lg sm:text-xl shadow-lg border border-white/5 ${accentColors[accent]}`}>
            {icon}
          </div>
          <span className="text-slate-400 text-[10px] sm:text-xs font-bold uppercase tracking-[0.15em]">{label}</span>
        </div>
        <div className="space-y-1">
          <div className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            {typeof value === 'number' ? `₹${value.toLocaleString()}` : value}
          </div>
          {unit && (
            <div className="text-[10px] sm:text-[12px] font-black text-slate-500 uppercase tracking-[0.1em] opacity-80">
              PER {unit}
            </div>
          )}
        </div>
      </div>
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-transparent via-white/10 to-transparent"></div>
    </div>
  );
};

export default MarketDashboard;
