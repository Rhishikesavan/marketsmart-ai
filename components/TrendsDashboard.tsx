
import React, { useState, useMemo, useEffect } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { PRODUCTS, MOCK_HISTORY, MOCK_PRICE_DATA } from '../constants';
import { fetchMandiPrices, getHybridMandiPrices } from '../services/mandiService';

const TrendsDashboard: React.FC = () => {
  const [selectedProductId, setSelectedProductId] = useState(PRODUCTS[0].id);
  const [currentPrice, setCurrentPrice] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const data = useMemo(() => MOCK_HISTORY(selectedProductId), [selectedProductId]);
  const product = PRODUCTS.find(p => p.id === selectedProductId)!;

  useEffect(() => {
    const loadCurrentPrice = async () => {
      setLoading(true);
      try {
        const prices = await getHybridMandiPrices(selectedProductId, product.name);
        if (prices.length > 0) {
          const avg = prices.reduce((a, b) => a + b.price, 0) / prices.length;
          setCurrentPrice(Math.round(avg));
        }
      } finally {
        setLoading(false);
      }
    };
    loadCurrentPrice();
  }, [selectedProductId, product.name]);

  const summary = useMemo(() => {
    const prices = data.map(d => d.price);
    const start = prices[0];
    const end = currentPrice || prices[prices.length - 1];
    const trend = ((end - start) / start * 100).toFixed(1);
    return {
      current: end,
      percent: trend,
      isUp: end >= start,
      forecast: Math.round(end * (end >= start ? 1.04 : 0.98))
    };
  }, [data]);

  return (
    <div className="space-y-8 sm:space-y-10">
      <div className="flex flex-col lg:flex-row justify-between lg:items-end gap-6 sm:gap-8">
        <div className="space-y-2">
          <div className="px-3 py-1 bg-purple-500/10 border border-purple-500/20 rounded-full text-[10px] font-black uppercase text-purple-500 tracking-widest inline-block mb-1">Price over time</div>
          <h2 className="text-3xl sm:text-4xl font-black text-white tracking-tight leading-none">Price Analysis</h2>
          <p className="text-slate-400 text-sm sm:text-base font-medium">See how prices have changed and what to expect next.</p>
        </div>
        <div className="relative group lg:w-72 w-full">
          <select
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
            className="appearance-none bg-slate-900 border border-white/10 text-white rounded-xl sm:rounded-2xl px-5 py-3.5 sm:py-4 pr-12 focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500/50 outline-none transition-all cursor-pointer font-bold w-full shadow-lg text-sm sm:text-base"
          >
            {PRODUCTS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500 font-bold group-hover:text-blue-400 transition-colors">↓</div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
        {/* Predictive Market Pulse Card */}
        <div className="lg:col-span-4 space-y-6">
          <div className="glass-card p-6 sm:p-10 rounded-2xl sm:rounded-[2.5rem] bg-indigo-600/5 border-indigo-500/20 shadow-2xl relative overflow-hidden group h-full flex flex-col justify-between">
            <div className="absolute -top-10 -right-10 opacity-[0.05] group-hover:scale-125 transition-transform duration-1000 hidden sm:block">
              <div className="text-[12rem] font-black">📈</div>
            </div>

            <div className="space-y-8 sm:space-y-10 relative z-10">
              <div className="space-y-3 sm:space-y-4">
                <div className="flex items-center gap-3">
                  <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-indigo-500"></div>
                  <p className="text-indigo-400 text-[9px] sm:text-[10px] font-black uppercase tracking-[0.2em] sm:tracking-[0.25em]">Average Market Price</p>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex items-end gap-3 sm:gap-4">
                    <p className="text-4xl sm:text-6xl font-black text-white tracking-tighter">₹{summary.current.toLocaleString()}</p>
                    <div className={`px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-black mb-1.5 shadow-lg whitespace-nowrap ${summary.isUp ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'}`}>
                      {summary.isUp ? '▲ Up' : '▼ Down'} {Math.abs(Number(summary.percent))}%
                    </div>
                  </div>
                  <div className="text-slate-500 font-black uppercase text-[12px] tracking-widest pl-1">
                    PER {product.unit}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:gap-6">
                <div className="bg-slate-900/60 p-5 sm:p-6 rounded-xl sm:rounded-[2rem] border border-white/5 relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-1 h-full bg-blue-500/40"></div>
                  <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-2">Next Week Guess</p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-xl sm:text-2xl text-blue-400 font-black">₹{summary.forecast.toLocaleString()}</span>
                    <span className="text-[9px] sm:text-[10px] text-slate-500 font-bold uppercase tracking-tighter">ESTIMATED / {product.unit}</span>
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-2 sm:mt-3 font-medium leading-relaxed">Our AI thinks prices might <span className="text-blue-400 font-bold">{summary.isUp ? 'go up' : 'fall a bit'}</span> soon.</p>
                </div>

                <div className="p-5 sm:p-6 rounded-xl sm:rounded-[2rem] bg-emerald-500/5 border border-emerald-500/10">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center text-base sm:text-lg">💡</div>
                    <p className="text-emerald-400 text-[10px] font-black uppercase tracking-widest">Advice</p>
                  </div>
                  <p className="text-slate-300 text-[11px] sm:text-xs leading-relaxed font-medium">
                    Markets are changing. It might be better to <span className="text-white font-bold">{summary.isUp ? 'wait' : 'sell soon'}</span> to get the best deal.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* High-End Visual Analytics */}
        <div className="lg:col-span-8 glass-card p-6 sm:p-10 rounded-2xl sm:rounded-[2.5rem] shadow-2xl border-white/5 bg-slate-900/40 min-h-[400px]">
          <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-6 mb-8 sm:mb-12">
            <h3 className="text-sm sm:text-lg font-black text-white uppercase tracking-[0.2em]">Price History (Last 30 Days)</h3>
            <div className="flex flex-wrap gap-4 sm:gap-6 text-[9px] sm:text-[10px] font-black uppercase text-slate-500">
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.5)]"></div>
                <span>Mandi Rate</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2.5 h-0.5 sm:w-3 sm:h-0.5 bg-slate-600 rounded-full"></div>
                <span>Country Avg</span>
              </div>
            </div>
          </div>

          <div className="h-[300px] sm:h-[420px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data}>
                <defs>
                  <linearGradient id="colorPrice" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                    <stop offset="50%" stopColor="#3b82f6" stopOpacity={0.1} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.03)" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(val) => new Date(val).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                  stroke="#475569"
                  fontSize={9}
                  fontWeight={800}
                  dy={10}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  stroke="#475569"
                  fontSize={9}
                  fontWeight={800}
                  tickFormatter={(val) => `₹${val / 1000}k`}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: '#020617', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', fontSize: '11px', boxShadow: '0 10px 30px rgba(0,0,0,0.5)' }}
                  itemStyle={{ fontWeight: '900', color: '#3b82f6' }}
                  cursor={{ stroke: 'rgba(59,130,246,0.2)', strokeWidth: 2 }}
                />
                <Area
                  type="monotone"
                  dataKey="price"
                  stroke="#3b82f6"
                  fillOpacity={1}
                  fill="url(#colorPrice)"
                  strokeWidth={3}
                  animationDuration={1500}
                />
                <Area
                  type="monotone"
                  dataKey="marketAvg"
                  stroke="#334155"
                  fill="transparent"
                  strokeDasharray="6 6"
                  strokeWidth={2}
                  animationDuration={1500}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TrendsDashboard;
