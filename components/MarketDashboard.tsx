import React, { useEffect, useMemo, useState } from 'react';
import { INDIAN_STATES_AND_UTS, PRODUCTS } from '../constants';
import { PROCUREMENT_REFERENCES } from '../config/procurement';
import {
  calculatePriceSummary,
  deviationFromAverage,
  GovernmentPrice,
  latestPerMarket,
  MarketFilters,
  pricePerKg,
} from '../services/marketData';
import { fetchLatestMandiPrices, MarketDataResult } from '../services/mandiService';

type SortKey = 'market' | 'district' | 'variety' | 'grade' | 'modalPrice' | 'arrivalDate';
type SortConfig = { key: SortKey; direction: 'asc' | 'desc' } | null;
const ALL_GOODS_ID = 'all-goods';

const pluralLabels = {
  State: 'states',
  District: 'districts',
  Market: 'markets',
  Variety: 'varieties',
  Grade: 'grades',
} as const;

const formatPrice = (price: number | null): string =>
  price === null ? '—' : `₹${price.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const formatPerKg = (price: number | null): string => {
  const perKg = pricePerKg(price);
  return perKg === null ? '—' : `₹${perKg.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
};

const optionsFor = (records: GovernmentPrice[], key: keyof MarketFilters): string[] =>
  [...new Set(records.map((record) => record[key] as string).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));

const matchesSearch = (record: GovernmentPrice, query: string): boolean =>
  [record.market, record.district, record.state, record.commodity, record.variety, record.grade]
    .some((value) => value.toLocaleLowerCase().includes(query.toLocaleLowerCase()));

const MarketDashboard: React.FC = () => {
  const [selectedProductId, setSelectedProductId] = useState(ALL_GOODS_ID);
  const [filterText, setFilterText] = useState('');
  const [filters, setFilters] = useState<MarketFilters>({});
  const [sortConfig, setSortConfig] = useState<SortConfig>(null);
  const [marketPrices, setMarketPrices] = useState<GovernmentPrice[]>([]);
  const [availableCommodities, setAvailableCommodities] = useState<string[]>([]);
  const [dataStatus, setDataStatus] = useState<MarketDataResult['cache'] | null>(null);
  const [dataSource, setDataSource] = useState<MarketDataResult['source'] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [availableDistricts, setAvailableDistricts] = useState<string[]>([]);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [districtError, setDistrictError] = useState<string | null>(null);

  const allGoodsSelected = selectedProductId === ALL_GOODS_ID;
  const currentProduct = PRODUCTS.find((product) => product.id === selectedProductId);
  const selectedCommodity = currentProduct?.name || (allGoodsSelected ? undefined : selectedProductId.slice('commodity:'.length));
  const commodityOptions = useMemo(
    () => [...new Set([...PRODUCTS.map((product) => product.name), ...availableCommodities])]
      .sort((a, b) => a.localeCompare(b)),
    [availableCommodities]
  );

  useEffect(() => {
    if (!allGoodsSelected && !selectedCommodity) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setMarketPrices([]);
    if (allGoodsSelected && filters.state && !filters.district) {
      setAvailableDistricts([]);
      setLoadingDistricts(true);
      setDistrictError(null);
    }

    fetchLatestMandiPrices(selectedCommodity, filters, controller.signal)
      .then((result) => {
        setMarketPrices(result.records);
        setAvailableCommodities((previous) => [
          ...new Set([...previous, ...result.records.map((record) => record.commodity).filter(Boolean)]),
        ]);
        setDataStatus(result.cache);
        setDataSource(result.source);
        setError(result.error || null);
        if (allGoodsSelected && !filters.district) {
          setAvailableDistricts(optionsFor(result.records, 'district'));
          setDistrictError(result.error || null);
        }
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        const message = cause instanceof Error ? cause.message : 'Unknown Data.gov.in error';
        setError(`Could not load government prices. ${message}`);
        setMarketPrices([]);
        setDataStatus(null);
        setDataSource(null);
        if (allGoodsSelected && !filters.district) {
          setAvailableDistricts([]);
          setDistrictError(`Could not load district options. ${message}`);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          if (allGoodsSelected && !filters.district) setLoadingDistricts(false);
        }
      });

    return () => controller.abort();
  }, [allGoodsSelected, selectedCommodity, filters]);

  useEffect(() => {
    if (!filters.state || allGoodsSelected) {
      if (allGoodsSelected) return;
      setAvailableDistricts([]);
      setLoadingDistricts(false);
      setDistrictError(null);
      return;
    }

    const controller = new AbortController();
    setLoadingDistricts(true);
    setDistrictError(null);
    fetchLatestMandiPrices(undefined, { state: filters.state }, controller.signal)
      .then((result) => {
        setAvailableDistricts(optionsFor(result.records, 'district'));
        setDistrictError(result.error || null);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        const message = cause instanceof Error ? cause.message : 'Unknown Data.gov.in error';
        setAvailableDistricts([]);
        setDistrictError(`Could not load district options. ${message}`);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDistricts(false);
      });

    return () => controller.abort();
  }, [allGoodsSelected, filters.state]);

  const currentRecords = useMemo(() => latestPerMarket(marketPrices), [marketPrices]);

  const comparableRecords = useMemo(() => {
    if (allGoodsSelected || !filters.variety || !filters.grade) return [];
    return currentRecords.filter((record) => !record.invalidRange && matchesSearch(record, filterText));
  }, [allGoodsSelected, currentRecords, filterText, filters.variety, filters.grade]);

  const summaryRecords = useMemo(() => {
    if (allGoodsSelected) return [];
    return currentRecords.filter((record) => matchesSearch(record, filterText));
  }, [allGoodsSelected, currentRecords, filterText]);

  const summary = useMemo(
    () => calculatePriceSummary(summaryRecords),
    [summaryRecords]
  );

  const comparisonSummary = useMemo(
    () => calculatePriceSummary(comparableRecords),
    [comparableRecords]
  );

  const visibleRecords = useMemo(() => {
    let rows = currentRecords.filter((record) => matchesSearch(record, filterText));

    if (sortConfig) {
      rows = [...rows].sort((a, b) => {
        const left = a[sortConfig.key];
        const right = b[sortConfig.key];
        const comparison = typeof left === 'number' && typeof right === 'number'
          ? left - right
          : String(left ?? '').localeCompare(String(right ?? ''));
        return sortConfig.direction === 'asc' ? comparison : -comparison;
      });
    }
    return rows;
  }, [currentRecords, filterText, sortConfig]);

  const stateOptions = [...new Set([...INDIAN_STATES_AND_UTS, ...optionsFor(marketPrices, 'state')])]
    .sort((a, b) => a.localeCompare(b));
  const districtOptions = filters.state
    ? availableDistricts
    : optionsFor(marketPrices, 'district');

  const updateFilter = (key: keyof MarketFilters, value: string) => {
    setFilters((previous) => {
      const next = { ...previous, [key]: value || undefined };
      if (key === 'state') {
        next.district = undefined;
        next.market = undefined;
      }
      if (key === 'district') next.market = undefined;
      return next;
    });
  };

  const handleSort = (key: SortKey) => {
    setSortConfig((previous) => ({
      key,
      direction: previous?.key === key && previous.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  const procurement = PROCUREMENT_REFERENCES.filter((reference) =>
    currentProduct?.name === reference.commodity && filters.state === reference.state
  );

  const FilterSelect = ({
    label,
    value,
    options,
    onChange,
    disabled = false,
  }: {
    label: keyof typeof pluralLabels;
    value?: string;
    options: string[];
    onChange: (value: string) => void;
    disabled?: boolean;
  }) => (
    <label className="flex min-w-0 flex-col gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
      {label}
      <select
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
        className="w-full min-w-0 rounded-xl border border-white/10 bg-slate-900 px-3 py-3 text-xs font-bold normal-case tracking-normal text-white outline-none focus:border-blue-500/50"
      >
        <option value="">All {pluralLabels[label]}</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <div className="rounded-full border border-blue-500/20 bg-blue-500/10 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-blue-400">
              Government Mandi Prices
            </div>
            <div className={`h-1.5 w-1.5 rounded-full ${loading ? 'animate-pulse bg-amber-400' : 'bg-emerald-500'}`}></div>
          </div>
          <h2 className="text-3xl font-extrabold leading-none tracking-tight text-white sm:text-4xl">
            {allGoodsSelected ? 'Mandi Rates · All Goods' : 'Mandi Rates Across India'}
          </h2>
          <p className="text-sm font-medium text-slate-400 sm:text-base">
            {allGoodsSelected
              ? `Available official commodity reports${filters.state ? ` for ${filters.state}` : ' across India'}, with arrival dates shown.`
              : `Official ${selectedCommodity} wholesale prices, with reported arrival dates shown.`}
          </p>
        </div>

        <div className="flex w-full flex-col gap-4 sm:w-auto sm:flex-row">
          <select
            aria-label="Select commodity"
            value={selectedProductId}
            onChange={(event) => {
              setSelectedProductId(event.target.value);
              setFilters({});
              setFilterText('');
              setSortConfig(null);
            }}
            className="w-full cursor-pointer appearance-none rounded-xl border border-white/10 bg-slate-900 px-5 py-3.5 font-bold text-white shadow-lg outline-none sm:w-60"
          >
            <option value={ALL_GOODS_ID}>All goods (all states)</option>
            {PRODUCTS.map((product) => <option key={product.id} value={product.id}>{product.name}</option>)}
            {commodityOptions
              .filter((commodity) => !PRODUCTS.some((product) => product.name === commodity))
              .map((commodity) => <option key={commodity} value={`commodity:${commodity}`}>{commodity}</option>)}
          </select>
          <input
            type="search"
            aria-label="Search displayed government records"
            placeholder="Search mandi or location..."
            value={filterText}
            onChange={(event) => setFilterText(event.target.value)}
            className="w-full rounded-xl border border-white/10 bg-slate-900 px-5 py-3.5 font-medium text-white shadow-lg outline-none focus:border-blue-500/50 sm:w-80"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <FilterSelect
          label="State"
          value={filters.state}
          options={stateOptions}
          onChange={(value) => updateFilter('state', value)}
        />
        <FilterSelect
          label="District"
          value={filters.district}
          options={districtOptions}
          onChange={(value) => updateFilter('district', value)}
          disabled={loadingDistricts}
        />
        <FilterSelect label="Market" value={filters.market} options={optionsFor(marketPrices, 'market')} onChange={(value) => updateFilter('market', value)} />
        <FilterSelect label="Variety" value={filters.variety} options={optionsFor(marketPrices, 'variety')} onChange={(value) => updateFilter('variety', value)} />
        <FilterSelect label="Grade" value={filters.grade} options={optionsFor(marketPrices, 'grade')} onChange={(value) => updateFilter('grade', value)} />
      </div>

      {allGoodsSelected && !filters.state && (
        <p role="status" className="text-sm text-slate-400">Choose a state to load its official mandi prices for all available goods.</p>
      )}
      {districtError && <p role="status" className="text-sm text-amber-300">{districtError}</p>}

      {error && (
        <div role="status" className="rounded-2xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm font-bold text-amber-300">
          {dataStatus === 'stale' ? 'Showing older government records; ' : ''}{error}
        </div>
      )}

      {procurement.length > 0 && (
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-slate-200">
          <strong className="text-emerald-300">Tamil Nadu paddy procurement reference · 2026-27:</strong>
          {procurement.map((reference) => (
            <span key={reference.grade} className="ml-3 inline-block">
              {reference.grade}: {formatPrice(reference.pricePerQuintal)} per quintal
            </span>
          ))}
          <span className="ml-2 text-xs text-slate-400">Reference only; not a mandi price.</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Average Modal Price" value={formatPrice(summary.average)} unit="per quintal" icon="📊" accent="blue" />
        <StatCard label="Highest Modal Price" value={formatPrice(summary.highest)} unit="per quintal" icon="🎯" accent="green" />
        <StatCard label="Lowest Modal Price" value={formatPrice(summary.lowest)} unit="per quintal" icon="📉" accent="orange" />
        <StatCard label="Market Difference" value={summary.differencePercent === null ? '—' : `${summary.differencePercent.toFixed(1)}%`} icon="🌊" accent="purple" />
      </div>

      <div className="text-xs font-medium text-slate-400">
        {allGoodsSelected
          ? 'All returned goods are listed; price summaries are omitted across different commodities. Choose one crop to compare prices.'
          : filters.variety && filters.grade
          ? `Like-for-like comparison uses ${comparisonSummary.marketCount} markets and ${comparisonSummary.validRecordCount} valid records. Arrival dates: ${comparisonSummary.dates.length > 0 ? comparisonSummary.dates.join(', ') : 'No valid dated records'}.`
          : `Summary uses ${summary.marketCount} markets and ${summary.validRecordCount} valid records across reported varieties and grades. Select both for like-for-like comparisons.`}
        {dataStatus && <span className="ml-2 text-slate-500">
          Source: data.gov.in · {dataStatus === 'live' ? 'API response' : dataStatus === 'cached' ? 'cached response' : 'stale cached response'}
          {dataSource === 'history'
            ? ', latest available history reports (not a same-day live quote)'
            : dataSource === 'combined'
              ? ', daily reports plus historical fallback; check arrival dates'
              : ', daily reports'}.
        </span>}
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/5 shadow-2xl sm:rounded-[2.5rem]">
        <div className="max-h-[650px] overflow-auto">
          <table className="hidden w-full min-w-[980px] text-left md:table">
            <thead className="sticky top-0 z-20 bg-[#0f172a]">
              <tr className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400">
                <SortHeader label="Market" onClick={() => handleSort('market')} />
                <SortHeader label="District / State" onClick={() => handleSort('district')} />
                <SortHeader label="Commodity / Variety / Grade" onClick={() => handleSort('variety')} />
                <th className="px-5 py-5">Min · ₹/quintal</th>
                <SortHeader label="Modal · ₹/quintal" onClick={() => handleSort('modalPrice')} />
                <th className="px-5 py-5">Max · ₹/quintal</th>
                <SortHeader label="Arrival date" onClick={() => handleSort('arrivalDate')} />
                <th className="px-5 py-5">Seller note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {visibleRecords.map((record, index) => (
                <tr key={`${record.market}-${record.variety}-${record.grade}-${record.arrivalDate}-${index}`} className="bg-slate-950/30 hover:bg-white/5">
                  <td className="px-5 py-5 font-bold text-white">{record.market}</td>
                  <td className="px-5 py-5 text-slate-300">{record.district}, {record.state}</td>
                  <td className="px-5 py-5 text-slate-300">{record.commodity}<div className="text-xs">{record.variety || '—'}</div><div className="text-xs text-slate-500">{record.grade || '—'}</div></td>
                  <td className="px-5 py-5 text-slate-300">{formatPrice(record.minPrice)}<div className="text-xs text-slate-500">{formatPerKg(record.minPrice)}/kg</div></td>
                  <td className="px-5 py-5 font-black text-white">{formatPrice(record.modalPrice)}<div className="text-xs font-medium text-slate-500">{formatPerKg(record.modalPrice)}/kg</div></td>
                  <td className="px-5 py-5 text-slate-300">{formatPrice(record.maxPrice)}<div className="text-xs text-slate-500">{formatPerKg(record.maxPrice)}/kg</div></td>
                  <td className="px-5 py-5 text-slate-300">{record.arrivalDate || 'Date not supplied'}</td>
                  <td className="px-5 py-5 text-xs text-slate-400">{sellerNote(record, comparisonSummary)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="divide-y divide-white/5 md:hidden">
            {visibleRecords.map((record, index) => (
              <article key={`${record.market}-${record.variety}-${record.grade}-${record.arrivalDate}-${index}`} className="space-y-4 bg-slate-950/30 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-white">{record.market}</h3>
                    <p className="text-xs text-slate-400">{record.district}, {record.state}</p>
                  </div>
                  <span className="rounded-lg bg-blue-500/10 px-2 py-1 text-[10px] font-bold text-blue-300">{record.arrivalDate || 'No date'}</span>
                </div>
                <p className="text-xs text-slate-300">Commodity: {record.commodity} · Variety: {record.variety || '—'} · Grade: {record.grade || '—'}</p>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <PriceCell label="Min" value={record.minPrice} />
                  <PriceCell label="Modal" value={record.modalPrice} />
                  <PriceCell label="Max" value={record.maxPrice} />
                </div>
                <p className="text-xs text-slate-400">{sellerNote(record, comparisonSummary)}</p>
                {record.invalidRange && <p className="text-xs font-bold text-amber-300">Government values fail min ≤ modal ≤ max; excluded from comparisons.</p>}
              </article>
            ))}
          </div>

          {!loading && visibleRecords.length === 0 && (
            <div className="p-10 text-center text-sm font-bold text-slate-400 sm:p-20">
              {marketPrices.length === 0 ? 'No government data for these exact filters.' : 'No records match this search.'}
            </div>
          )}
          {loading && visibleRecords.length === 0 && (
            <div className="p-10 text-center text-sm font-bold text-slate-400">Loading official government records…</div>
          )}
        </div>
        <div className="border-t border-white/5 bg-white/5 px-5 py-4 text-xs text-slate-400 sm:px-8">
          Mandi wholesale prices from data.gov.in. Dates are the government arrival dates, not the fetch time. Invalid ranges are flagged and excluded from comparisons.
        </div>
      </div>
    </div>
  );
};

const sellerNote = (record: GovernmentPrice, summary: ReturnType<typeof calculatePriceSummary>): string => {
  if (record.invalidRange) return 'Range check failed; verify source record.';
  if (summary.validRecordCount === 0) return 'Select variety and grade for like-for-like advice.';
  const deviation = deviationFromAverage(record.modalPrice, summary);
  if (deviation === null) return 'Not enough comparable data for advice.';
  if (deviation < 0) return 'Below average: compare other markets before selling.';
  if (deviation > 0) return 'Above comparison average; check current offers before selling.';
  return 'At comparison average; check current offers before selling.';
};

const SortHeader: React.FC<{ label: string; onClick: () => void }> = ({ label, onClick }) => (
  <th className="cursor-pointer px-5 py-5 hover:text-white" onClick={onClick}>{label}</th>
);

const PriceCell: React.FC<{ label: string; value: number | null }> = ({ label, value }) => (
  <div className="rounded-xl bg-white/5 p-3">
    <p className="text-[9px] font-black uppercase text-slate-500">{label}</p>
    <p className="mt-1 font-bold text-white">{formatPrice(value)}</p>
    <p className="text-[10px] text-slate-400">{formatPerKg(value)}/kg</p>
  </div>
);

const StatCard: React.FC<{ label: string; value: string; unit?: string; icon: string; accent: 'blue' | 'green' | 'orange' | 'purple' }> = ({ label, value, unit, icon, accent }) => {
  const accentClasses = {
    blue: 'text-blue-400 bg-blue-500/20',
    green: 'text-emerald-400 bg-emerald-500/20',
    orange: 'text-orange-400 bg-orange-500/20',
    purple: 'text-purple-400 bg-purple-500/20',
  };
  return (
    <div className="relative overflow-hidden rounded-2xl border border-white/5 bg-gradient-to-br from-slate-800/80 to-slate-950/80 p-5 shadow-2xl sm:rounded-[2rem] sm:p-7">
      <div className="flex items-center gap-3">
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${accentClasses[accent]}`}>{icon}</div>
        <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{label}</span>
      </div>
      <div className="mt-4 text-2xl font-black tracking-tight text-white sm:text-3xl">{value}</div>
      {unit && <div className="mt-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">{unit}</div>}
    </div>
  );
};

export default MarketDashboard;
