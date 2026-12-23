import React, { FormEvent, useEffect, useMemo, useState } from 'react';
import { Area, Bar, CartesianGrid, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { INDIAN_STATES_AND_UTS, PRODUCTS } from '../constants';
import {
  calculateMonthlyAverages,
  GovernmentPrice,
  latestPerMarket,
  MarketFilters,
  pricePerKg,
} from '../services/marketData';
import { fetchLatestMandiPrices, fetchMandiHistory, MarketDataResult } from '../services/mandiService';

const dateKey = (value: string): number => {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  return match ? Number(`${match[3]}${match[2].padStart(2, '0')}${match[1].padStart(2, '0')}`) : 0;
};

const formatPerKg = (pricePerQuintal: number): string => {
  const price = pricePerKg(pricePerQuintal);
  return price === null ? '—' : `₹${price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

type ChartMode = 'area' | 'bar';

const TrendsDashboard: React.FC = () => {
  const [selectedCommodity, setSelectedCommodity] = useState(PRODUCTS[0].name);
  const [availableCommodities, setAvailableCommodities] = useState<string[]>([]);
  const [availableDistricts, setAvailableDistricts] = useState<string[]>([]);
  const [loadingLocationOptions, setLoadingLocationOptions] = useState(false);
  const [locationOptionsError, setLocationOptionsError] = useState<string | null>(null);
  const [chartMode, setChartMode] = useState<ChartMode>('area');
  const [draftFilters, setDraftFilters] = useState<MarketFilters>({});
  const [filters, setFilters] = useState<MarketFilters>({});
  const [historyRecords, setHistoryRecords] = useState<GovernmentPrice[]>([]);
  const [currentRecords, setCurrentRecords] = useState<GovernmentPrice[]>([]);
  const [historyStatus, setHistoryStatus] = useState<MarketDataResult['cache'] | null>(null);
  const [currentStatus, setCurrentStatus] = useState<MarketDataResult['cache'] | null>(null);
  const [currentSource, setCurrentSource] = useState<MarketDataResult['source'] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const monthlyData = useMemo(() => calculateMonthlyAverages(historyRecords), [historyRecords]);
  const latestCurrent = useMemo(() =>
    latestPerMarket(currentRecords).sort((a, b) => dateKey(b.arrivalDate) - dateKey(a.arrivalDate)),
  [currentRecords]);

  const commodityOptions = useMemo(
    () => [...new Set([...PRODUCTS.map((item) => item.name), ...availableCommodities, selectedCommodity])].sort((a, b) => a.localeCompare(b)),
    [availableCommodities, selectedCommodity]
  );

  useEffect(() => {
    if (!draftFilters.state) {
      setAvailableCommodities([]);
      setAvailableDistricts([]);
      setLocationOptionsError(null);
      setLoadingLocationOptions(false);
      return;
    }

    const controller = new AbortController();
    setAvailableCommodities([]);
    setAvailableDistricts([]);
    setLoadingLocationOptions(true);
    setLocationOptionsError(null);
    fetchLatestMandiPrices(undefined, { state: draftFilters.state }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setAvailableCommodities([...new Set(result.records.map((record) => record.commodity).filter(Boolean))]);
        setAvailableDistricts([...new Set(result.records.map((record) => record.district).filter(Boolean))]
          .sort((a, b) => a.localeCompare(b)));
        setLocationOptionsError(result.error || null);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        const message = cause instanceof Error ? cause.message : 'Unknown Data.gov.in error';
        setLocationOptionsError(`Could not load recent commodity and district options. ${message}`);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingLocationOptions(false);
      });

    return () => controller.abort();
  }, [draftFilters.state]);

  useEffect(() => {
    if (!filters.state || !filters.district) {
      setHistoryRecords([]);
      setCurrentRecords([]);
      setHistoryStatus(null);
      setCurrentStatus(null);
      setCurrentSource(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    Promise.allSettled([
      fetchMandiHistory(selectedCommodity, filters, controller.signal),
      fetchLatestMandiPrices(selectedCommodity, filters, controller.signal),
    ]).then(([historyResult, currentResult]) => {
      if (controller.signal.aborted) return;
      const failures: string[] = [];
      if (historyResult.status === 'fulfilled') {
        setHistoryRecords(historyResult.value.records);
        setHistoryStatus(historyResult.value.cache);
        if (historyResult.value.error) failures.push(historyResult.value.error);
      } else {
        setHistoryRecords([]);
        setHistoryStatus(null);
        failures.push(historyResult.reason instanceof Error ? historyResult.reason.message : 'History request failed');
      }

      if (currentResult.status === 'fulfilled') {
        setCurrentRecords(currentResult.value.records);
        setCurrentStatus(currentResult.value.cache);
        setCurrentSource(currentResult.value.source);
        if (currentResult.value.error) failures.push(currentResult.value.error);
      } else {
        setCurrentRecords([]);
        setCurrentStatus(null);
        setCurrentSource(null);
        failures.push(currentResult.reason instanceof Error ? currentResult.reason.message : 'Current price request failed');
      }
      setError(failures.length ? `Some government data could not be refreshed: ${failures.join('; ')}` : null);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [selectedCommodity, filters]);

  const updateDraft = (key: keyof MarketFilters, value: string) => {
    setDraftFilters((previous) => {
      const next = { ...previous, [key]: value || undefined };
      if (key === 'state') next.district = undefined;
      return next;
    });
  };

  const applyFilters = (event: FormEvent) => {
    event.preventDefault();
    if (!draftFilters.state?.trim() || !draftFilters.district?.trim()) {
      setFormError('Choose a state and enter a district before loading historical prices.');
      return;
    }
    setFormError(null);
    setFilters({
      state: draftFilters.state.trim(),
      district: draftFilters.district.trim(),
    });
  };

  const mostRecentMonth = monthlyData[monthlyData.length - 1];
  const historyDates = historyRecords
    .map((record) => ({ date: record.arrivalDate, key: dateKey(record.arrivalDate) }))
    .filter((record) => record.key > 0)
    .sort((a, b) => a.key - b.key);
  const oldestHistoryDate = historyDates[0]?.date;
  const newestHistoryDate = historyDates[historyDates.length - 1]?.date;
  const newestDate = latestCurrent[0]?.arrivalDate;

  return (
    <div className="space-y-8 sm:space-y-10">
      <div className="space-y-2">
        <div className="inline-block rounded-full border border-purple-500/20 bg-purple-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-purple-400">Official price history</div>
        <h2 className="text-3xl font-black leading-none tracking-tight text-white sm:text-4xl">Monthly Market Prices</h2>
        <p className="text-sm font-medium text-slate-400 sm:text-base">Explore monthly averages from official records for a crop and district. Varieties and grades are included together; no forecasts are shown.</p>
      </div>

      <form onSubmit={applyFilters} className="glass-card grid grid-cols-1 gap-4 rounded-2xl p-5 sm:grid-cols-2 sm:rounded-[2rem] sm:p-7 xl:grid-cols-3">
        <label className="flex flex-col gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
          Commodity
          <select
            value={selectedCommodity}
            onChange={(event) => setSelectedCommodity(event.target.value)}
            className="rounded-xl border border-white/10 bg-slate-900 p-3 font-bold text-white"
          >
            {commodityOptions.map((commodity) => <option key={commodity} value={commodity}>{commodity}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
          State
          <select
            value={draftFilters.state || ''}
            onChange={(event) => updateDraft('state', event.target.value)}
            className="rounded-xl border border-white/10 bg-slate-900 p-3 font-bold text-white"
          >
            <option value="">Choose a state / UT</option>
            {INDIAN_STATES_AND_UTS.map((state) => <option key={state} value={state}>{state}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
          District
          <input
            list="trend-district-options"
            value={draftFilters.district || ''}
            onChange={(event) => updateDraft('district', event.target.value)}
            placeholder="Enter a district (e.g., Prakasam)"
            disabled={!draftFilters.state || loadingLocationOptions}
            className="rounded-xl border border-white/10 bg-slate-900 p-3 font-bold normal-case tracking-normal text-white placeholder:text-slate-600 disabled:opacity-50"
          />
          <datalist id="trend-district-options">
            {availableDistricts.map((district) => <option key={district} value={district} />)}
          </datalist>
        </label>
        <div className="flex flex-col justify-end">
          <button type="submit" disabled={loading || !draftFilters.state || !draftFilters.district?.trim()} className="rounded-xl bg-blue-600 px-5 py-3 font-black text-white transition-colors hover:bg-blue-500 disabled:opacity-50">
            {loading ? 'Loading government records…' : 'Show price trend'}
          </button>
        </div>
        {formError && <p role="alert" className="text-sm font-bold text-amber-300 sm:col-span-2 xl:col-span-3">{formError}</p>}
        {locationOptionsError && <p role="status" className="text-sm text-amber-300 sm:col-span-2 xl:col-span-3">{locationOptionsError}</p>}
      </form>

      {error && <p role="status" className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-200">{error}</p>}

      {!filters.state || !filters.district ? (
        <div className="glass-card rounded-2xl p-8 text-center text-sm text-slate-300 sm:rounded-[2rem]">
          Choose a commodity and state, enter a district, then select Show price trend to view monthly government prices.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <div className="glass-card rounded-2xl p-6 sm:rounded-[2rem] sm:p-8">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Latest monthly average</p>
              <p className="mt-3 text-3xl font-black text-white">{mostRecentMonth ? `₹${mostRecentMonth.average.toLocaleString('en-IN', { maximumFractionDigits: 2 })}` : '—'}</p>
              <p className="mt-1 text-xs text-slate-500">
                {mostRecentMonth
                  ? `${formatPerKg(mostRecentMonth.average)} per kg · ${mostRecentMonth.month}`
                  : 'No monthly data'}
              </p>
            </div>
            <div className="glass-card rounded-2xl p-6 sm:rounded-[2rem] sm:p-8">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Days with records</p>
              <p className="mt-3 text-3xl font-black text-white">{mostRecentMonth?.daysOfData ?? '—'}</p>
              <p className="mt-1 text-xs text-slate-500">{mostRecentMonth ? `distinct arrival dates in ${mostRecentMonth.month}` : 'No history returned'}</p>
            </div>
            <div className="glass-card rounded-2xl p-6 sm:rounded-[2rem] sm:p-8">
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Latest available records</p>
              <p className="mt-3 text-3xl font-black text-white">{latestCurrent.length || '—'}</p>
              <p className="mt-1 text-xs text-slate-500">
                {newestDate ? `latest arrival: ${newestDate}` : 'No government record for these filters'}
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-400">
            Exact query: {selectedCommodity}, {filters.state}, {filters.district}
            {historyStatus && <span className="ml-2">History source: data.gov.in · {historyStatus} response.</span>}
            {currentStatus && (
              <span className="ml-2">
                Latest records: {currentStatus} data.gov.in {currentSource === 'history'
                  ? 'history reports (not same-day live prices)'
                  : currentSource === 'combined'
                    ? 'daily reports plus historical fallback; check arrival dates'
                    : 'daily reports'}.
              </span>
            )}
            {oldestHistoryDate && newestHistoryDate && <span className="ml-2">History arrival dates: {oldestHistoryDate}–{newestHistoryDate}.</span>}
          </div>

          <div className="glass-card min-h-[380px] rounded-2xl border-white/5 bg-slate-900/40 p-5 shadow-2xl sm:rounded-[2.5rem] sm:p-10">
            <div className="mb-8 flex flex-col gap-4 sm:mb-10 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2">
                <h3 className="text-sm font-black uppercase tracking-[0.18em] text-white sm:text-lg">Monthly mean modal price · ₹ per quintal</h3>
                <p className="text-xs text-slate-400">
                  {monthlyData.length > 0
                    ? `Grouped from ${historyRecords.filter((record) => !record.invalidRange).length} valid records across reported varieties and grades. Each month also reports distinct arrival dates.`
                    : 'No valid government history is available for these exact filters.'}
                </p>
              </div>
              <div role="group" aria-label="Price chart style" className="flex shrink-0 gap-2">
                {([
                  ['area', 'Trend area'],
                  ['bar', 'Monthly bars'],
                ] as const).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={chartMode === mode}
                    onClick={() => setChartMode(mode)}
                    className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                      chartMode === mode ? 'bg-blue-600 text-white' : 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {monthlyData.length > 0 ? (
              <>
                <div className="h-[320px] w-full sm:h-[420px]">
                  <ResponsiveContainer
                    width="100%"
                    height="100%"
                    minWidth={0}
                    initialDimension={{ width: 800, height: 420 }}
                  >
                    <ComposedChart data={monthlyData}>
                      <defs>
                        <linearGradient id="officialMonthlyPrice" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                          <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(255,255,255,0.06)" />
                      <XAxis dataKey="month" stroke="#64748b" fontSize={10} />
                      <YAxis stroke="#64748b" fontSize={10} tickFormatter={(value) => `₹${Number(value).toLocaleString('en-IN')}`} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#020617', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', fontSize: '12px' }}
                        formatter={(value, name) => name === 'average' ? [`₹${Number(value).toLocaleString('en-IN')}`, 'Monthly mean'] : [value, name]}
                      />
                      {chartMode === 'area'
                        ? <Area type="monotone" dataKey="average" stroke="#3b82f6" fill="url(#officialMonthlyPrice)" strokeWidth={3} />
                        : <Bar dataKey="average" fill="#3b82f6" radius={[6, 6, 0, 0]} />}
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {monthlyData.map((item) => (
                    <div key={item.month} className="rounded-xl border border-white/5 bg-white/[0.03] p-4">
                      <p className="text-xs font-black text-white">{item.month}</p>
                      <p className="mt-1 text-sm font-bold text-blue-300">₹{item.average.toLocaleString('en-IN', { maximumFractionDigits: 2 })} / quintal</p>
                      <p className="text-xs text-slate-400">{formatPerKg(item.average)} / kg</p>
                      <p className="mt-1 text-xs text-slate-400">{item.daysOfData} days of data</p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="flex min-h-[250px] items-center justify-center text-sm font-bold text-slate-500">
                {loading ? 'Loading official records…' : 'No government history for this selection.'}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default TrendsDashboard;
