import React, { useEffect, useMemo, useState } from 'react';
import { INDIAN_STATES_AND_UTS, PRODUCTS } from '../constants';
import {
  calculateStockValue,
  GovernmentPrice,
  latestPerMarket,
  MarketFilters,
  pricePerKg,
} from '../services/marketData';
import { fetchLatestMandiPrices, MarketDataResult } from '../services/mandiService';

type QuantityUnit = 'Quintal' | 'Kg';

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
  return perKg === null ? '—' : formatPrice(perKg);
};

const optionsFor = (records: GovernmentPrice[], key: keyof MarketFilters): string[] =>
  [...new Set(records.map((record) => record[key] as string).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));

const PriceCalculator: React.FC = () => {
  const [selectedCommodity, setSelectedCommodity] = useState(PRODUCTS[0].name);
  const [additionalCommodities, setAdditionalCommodities] = useState<string[]>([]);
  const [filters, setFilters] = useState<MarketFilters>({});
  const [records, setRecords] = useState<GovernmentPrice[]>([]);
  const [selectedRecordIndex, setSelectedRecordIndex] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState<QuantityUnit>('Quintal');
  const [dataStatus, setDataStatus] = useState<MarketDataResult['cache'] | null>(null);
  const [dataSource, setDataSource] = useState<MarketDataResult['source'] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const commodityOptions = useMemo(
    () => [...new Set([...PRODUCTS.map((item) => item.name), ...additionalCommodities])].sort((a, b) => a.localeCompare(b)),
    [additionalCommodities]
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchLatestMandiPrices(undefined, {}, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) {
          setAdditionalCommodities([...new Set(result.records.map((record) => record.commodity).filter(Boolean))]);
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          console.error('Could not load additional official commodities:', cause);
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setSelectedRecordIndex('');
    fetchLatestMandiPrices(selectedCommodity, filters, controller.signal)
      .then((result) => {
        const latestRecords = latestPerMarket(result.records);
        setRecords(latestRecords);
        setSelectedRecordIndex(latestRecords.length > 0 ? '0' : '');
        setDataStatus(result.cache);
        setDataSource(result.source);
        setError(result.error || null);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        const message = cause instanceof Error ? cause.message : 'Unknown Data.gov.in error';
        setError(`Could not load government prices. ${message}`);
        setRecords([]);
        setDataStatus(null);
        setDataSource(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [selectedCommodity, filters]);

  const selectedRecord = selectedRecordIndex === '' ? null : records[Number(selectedRecordIndex)] || null;
  const calculation = useMemo(() => {
    if (!selectedRecord || selectedRecord.invalidRange || !Number.isFinite(quantity) || quantity <= 0) return null;
    return {
      min: selectedRecord.minPrice === null ? null : calculateStockValue(selectedRecord.minPrice, quantity, unit),
      modal: calculateStockValue(selectedRecord.modalPrice, quantity, unit),
      max: selectedRecord.maxPrice === null ? null : calculateStockValue(selectedRecord.maxPrice, quantity, unit),
    };
  }, [quantity, selectedRecord, unit]);

  const updateFilter = (key: keyof MarketFilters, value: string) => {
    setFilters((previous) => {
      const next = { ...previous, [key]: value || undefined };
      if (key === 'state') next.district = undefined;
      return next;
    });
  };

  const FilterSelect = ({
    label,
    value,
    options,
    onChange,
  }: {
    label: keyof typeof pluralLabels;
    value?: string;
    options: string[];
    onChange: (value: string) => void;
  }) => (
    <label className="flex min-w-0 flex-col gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
      {label}
      <select
        value={value || ''}
        onChange={(event) => onChange(event.target.value)}
        className="w-full min-w-0 rounded-xl border border-white/10 bg-slate-900 px-3 py-3 text-xs font-bold normal-case tracking-normal text-white outline-none"
      >
        <option value="">All {pluralLabels[label]}</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );

  return (
    <div className="grid grid-cols-1 items-start gap-6 sm:gap-10 xl:grid-cols-12">
      <div className="space-y-6 sm:space-y-8 xl:col-span-7">
        <div className="glass-card relative space-y-6 overflow-hidden rounded-2xl p-6 sm:space-y-8 sm:rounded-[2.5rem] sm:p-10">
          <div className="absolute left-0 top-0 h-1 w-full bg-gradient-to-r from-blue-500 via-indigo-500 to-transparent opacity-50"></div>
          <div>
            <h2 className="text-2xl font-black tracking-tight text-white sm:text-3xl">Government Price Calculator</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              Calculate stock value from one selected official mandi record. No AI price estimates or quality premiums are added.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
              Commodity
              <select
                value={selectedCommodity}
                onChange={(event) => {
                  setSelectedCommodity(event.target.value);
                  setFilters({});
                }}
                className="w-full rounded-xl border border-white/10 bg-slate-900 p-4 font-bold text-white"
              >
                {commodityOptions.map((commodity) => <option key={commodity} value={commodity}>{commodity}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
              Government record
              <select
                value={selectedRecordIndex}
                onChange={(event) => setSelectedRecordIndex(event.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-900 p-4 font-bold text-white"
              >
                <option value="">Select a market record</option>
                {records.map((record, index) => (
                  <option key={`${record.market}-${record.variety}-${record.grade}-${record.arrivalDate}-${index}`} value={String(index)}>
                    {record.market} · {record.district}, {record.state} · {record.variety || 'No variety'} · {record.grade || 'No grade'} · {record.arrivalDate || 'No date'}
                  </option>
                ))}
              </select>
            </label>
            <FilterSelect label="State" value={filters.state} options={[...INDIAN_STATES_AND_UTS]} onChange={(value) => updateFilter('state', value)} />
            <FilterSelect label="District" value={filters.district} options={optionsFor(records, 'district')} onChange={(value) => updateFilter('district', value)} />
            <label className="flex flex-col gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
              Quantity
              <div className="flex rounded-xl border border-white/10 bg-slate-900">
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={quantity}
                  onChange={(event) => setQuantity(Number(event.target.value))}
                  className="min-w-0 flex-1 bg-transparent p-4 font-bold text-white outline-none"
                />
                <select value={unit} onChange={(event) => setUnit(event.target.value as QuantityUnit)} className="rounded-r-xl bg-slate-800 px-3 font-bold text-blue-300">
                  <option value="Quintal">Quintal</option>
                  <option value="Kg">Kg</option>
                </select>
              </div>
            </label>
          </div>

          {loading && <p className="text-sm font-bold text-slate-400">Loading official records…</p>}
          {error && <p role="status" className="rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-300">{error}</p>}
          {!loading && !error && records.length === 0 && <p className="text-sm font-bold text-slate-400">No government data for these exact filters.</p>}

          {selectedRecord && (
            <div className="space-y-5 rounded-2xl border border-white/10 bg-slate-950/40 p-5 sm:p-7">
              <div className="flex flex-col justify-between gap-2 sm:flex-row">
                <div>
                  <p className="text-lg font-black text-white">{selectedRecord.market}</p>
                  <p className="text-sm text-slate-400">{selectedRecord.district}, {selectedRecord.state}</p>
                </div>
                <p className="text-xs font-bold text-slate-400">Arrival date: {selectedRecord.arrivalDate || 'Not supplied'}</p>
              </div>
              <p className="text-xs text-slate-300">Commodity: {selectedRecord.commodity} · Variety: {selectedRecord.variety || 'Not supplied'} · Grade: {selectedRecord.grade || 'Not supplied'}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <RateCard label="Minimum" price={selectedRecord.minPrice} />
                <RateCard label="Modal" price={selectedRecord.modalPrice} />
                <RateCard label="Maximum" price={selectedRecord.maxPrice} />
              </div>
              {selectedRecord.invalidRange && (
                <p className="text-sm font-bold text-amber-300">The government record fails min ≤ modal ≤ max. It is shown with a warning and cannot be used for this calculation.</p>
              )}
              {calculation && (
                <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-5">
                  <p className="text-[10px] font-black uppercase tracking-widest text-blue-300">
                    Value using this government modal rate · {quantity} {unit}
                  </p>
                  <p className="mt-2 text-2xl font-black text-white">{formatPrice(calculation.modal)}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Observed min–max value: {formatPrice(calculation.min)} – {formatPrice(calculation.max)}
                  </p>
                </div>
              )}
              {!calculation && !selectedRecord.invalidRange && <p className="text-sm font-bold text-amber-300">Enter a positive quantity to calculate from this record.</p>}
            </div>
          )}
          {dataStatus && <p className="text-xs text-slate-500">
            Source: data.gov.in · {dataStatus === 'live' ? 'API response' : dataStatus === 'cached' ? 'cached response' : 'stale cached response'}
            {dataSource === 'history'
              ? ', latest available history reports (not a same-day live quote)'
              : dataSource === 'combined'
                ? ', daily reports plus historical fallback; check arrival dates'
                : ', daily reports'}.
            The displayed arrival date is from the record.
          </p>}
        </div>
      </div>

      <aside className="glass-card space-y-6 rounded-2xl p-6 sm:rounded-[2.5rem] sm:p-8 xl:col-span-5">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-lg font-black text-white">₹</div>
          <div>
            <h3 className="text-lg font-black text-white">Seller checklist</h3>
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-500">Use real records, not guesses</p>
          </div>
        </div>
        <ul className="space-y-4 text-sm leading-relaxed text-slate-300">
          <li>Compare the same commodity, variety and government grade at another mandi.</li>
          <li>Check the arrival date; an older record is not a current offer.</li>
          <li>Use modal as the reported modal rate, and min/max as the reported range—not as a guaranteed offer.</li>
          <li>Confirm weighing, quality, transport and deductions with the buyer before agreeing.</li>
        </ul>
        <p className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs leading-relaxed text-amber-200">
          The calculated amount is only quantity × the selected official modal price. It is not a forecast or a promise of what a buyer will pay.
        </p>
      </aside>
    </div>
  );
};

const RateCard: React.FC<{ label: string; price: number | null }> = ({ label, price }) => (
  <div className="rounded-xl bg-white/5 p-4">
    <p className="text-[9px] font-black uppercase tracking-widest text-slate-500">{label} · per quintal</p>
    <p className="mt-1 font-black text-white">{formatPrice(price)}</p>
    <p className="text-xs text-slate-400">{formatPerKg(price)} per kg</p>
  </div>
);

export default PriceCalculator;
