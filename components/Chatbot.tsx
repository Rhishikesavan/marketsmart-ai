import React, { FormEvent, useEffect, useRef, useState } from 'react';
import { INDIAN_STATES_AND_UTS, PRODUCTS } from '../constants';
import { fetchMandiPrices } from '../services/mandiService';
import { GovernmentPrice, latestPerMarket, MarketFilters } from '../services/marketData';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

type ChatMarketRecord = Pick<
  GovernmentPrice,
  'state' | 'district' | 'market' | 'commodity' | 'variety' | 'grade' |
  'arrivalDate' | 'minPrice' | 'modalPrice' | 'maxPrice'
>;

const Chatbot: React.FC = () => {
  const [selectedCommodity, setSelectedCommodity] = useState(PRODUCTS[0].name);
  const [filters, setFilters] = useState<MarketFilters>({});
  const [availableDistricts, setAvailableDistricts] = useState<string[]>([]);
  const [availableCommodities, setAvailableCommodities] = useState<string[]>([]);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [districtError, setDistrictError] = useState<string | null>(null);
  const [marketRecords, setMarketRecords] = useState<ChatMarketRecord[]>([]);
  const [marketDataStatus, setMarketDataStatus] = useState<'live' | 'cached' | 'stale' | null>(null);
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [priceError, setPriceError] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const priceControllerRef = useRef<AbortController | null>(null);
  const commodityOptions = [...new Set([...PRODUCTS.map((item) => item.name), ...availableCommodities])]
    .sort((a, b) => a.localeCompare(b));

  useEffect(() => {
    if (!filters.state) {
      setAvailableDistricts([]);
      setAvailableCommodities([]);
      setLoadingDistricts(false);
      setDistrictError(null);
      return;
    }

    const controller = new AbortController();
    setAvailableDistricts([]);
    setLoadingDistricts(true);
    setDistrictError(null);
    fetchMandiPrices(undefined, { state: filters.state }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        const districts = [...new Set(result.records.map((record) => record.district).filter(Boolean))]
          .sort((a, b) => a.localeCompare(b));
        const commodities = [...new Set(result.records.map((record) => record.commodity).filter(Boolean))]
          .sort((a, b) => a.localeCompare(b));
        setAvailableDistricts(districts);
        setAvailableCommodities(commodities);
        setDistrictError(result.error || (districts.length === 0 ? `No districts with current records were found for ${filters.state}.` : null));
      })
      .catch((cause) => {
        if (controller.signal.aborted) return;
        const message = cause instanceof Error ? cause.message : 'Unknown Data.gov.in error';
        setDistrictError(`Could not load district options. ${message}`);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingDistricts(false);
      });

    return () => controller.abort();
  }, [filters.state]);

  const loadOfficialPrices = async () => {
    if (!selectedCommodity || loadingPrices) return;
    if (!filters.state) {
      setPriceError('Choose a state before loading official prices.');
      return;
    }
    const controller = new AbortController();
    priceControllerRef.current = controller;
    setLoadingPrices(true);
    setPriceError(null);
    setMarketRecords([]);
    setMarketDataStatus(null);

    try {
      const result = await fetchMandiPrices(
        selectedCommodity,
        {
          state: filters.state?.trim() || undefined,
          district: filters.district?.trim() || undefined,
        },
        controller.signal
      );
      const records = latestPerMarket(result.records).slice(0, 20);
      setMarketRecords(records.map((record) => ({
        state: record.state,
        district: record.district,
        market: record.market,
        commodity: record.commodity,
        variety: record.variety,
        grade: record.grade,
        arrivalDate: record.arrivalDate,
        minPrice: record.minPrice,
        modalPrice: record.modalPrice,
        maxPrice: record.maxPrice,
      })));
      setMarketDataStatus(result.cache);
      setPriceError(result.error || (records.length === 0 ? 'No official price records match these filters.' : null));
    } catch (cause) {
      if (controller.signal.aborted) return;
      setPriceError(cause instanceof Error ? cause.message : 'Could not load official prices.');
    } finally {
      if (!controller.signal.aborted) setLoadingPrices(false);
      if (priceControllerRef.current === controller) priceControllerRef.current = null;
    }
  };

  const sendMessage = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = input.trim();
    if (!content || loading) return;

    const nextMessages: Message[] = [...messages, { role: 'user', content }];
    setMessages(nextMessages);
    setInput('');
    setError(null);
    setLoading(true);
    const controller = new AbortController();
    controllerRef.current = controller;

    try {
      const response = await fetch('/api/groq/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: nextMessages.slice(-20), marketRecords }),
        signal: controller.signal,
      });
      const result = await response.json() as { reply?: unknown; error?: unknown };
      if (!response.ok) {
        throw new Error(typeof result.error === 'string' ? result.error : `Chat request failed (${response.status})`);
      }
      if (typeof result.reply !== 'string' || !result.reply.trim()) {
        throw new Error('The chat service returned an empty response.');
      }
      setMessages([...nextMessages, { role: 'assistant', content: result.reply.trim() }]);
    } catch (cause) {
      if (controller.signal.aborted) return;
      setError(cause instanceof Error ? cause.message : 'Could not send your message. Please try again.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  };

  return (
    <section className="glass-card mx-auto flex min-h-[65vh] max-w-4xl flex-col rounded-2xl p-5 sm:rounded-[2.5rem] sm:p-8">
      <header className="mb-6 border-b border-white/10 pb-5">
        <h2 className="text-2xl font-black text-white sm:text-3xl">Discuss mandi prices</h2>
        <p className="mt-2 text-sm text-slate-400">
          Load current government prices to discuss real market records. The assistant won’t guess prices.
        </p>
      </header>

      <div className="mb-6 grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2">
        <label className="flex flex-col gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
          Commodity
          <select
            value={selectedCommodity}
            onChange={(event) => {
              setSelectedCommodity(event.target.value);
              setMarketRecords([]);
              setMarketDataStatus(null);
              setPriceError(null);
            }}
            disabled={loadingPrices}
            className="rounded-xl border border-white/10 bg-slate-900 p-3 text-xs font-bold normal-case tracking-normal text-white"
          >
            {commodityOptions.map((commodity) => <option key={commodity} value={commodity}>{commodity}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
          State
          <select
            value={filters.state || ''}
            onChange={(event) => {
              setFilters({ state: event.target.value || undefined });
              setAvailableCommodities([]);
              setMarketRecords([]);
              setMarketDataStatus(null);
              setPriceError(null);
            }}
            disabled={loadingPrices}
            className="rounded-xl border border-white/10 bg-slate-900 p-3 text-xs font-bold normal-case tracking-normal text-white"
          >
            <option value="">Choose a state / UT</option>
            {INDIAN_STATES_AND_UTS.map((state) => <option key={state} value={state}>{state}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
          District · optional
          <select
            value={filters.district || ''}
            onChange={(event) => {
              setFilters((previous) => ({ ...previous, district: event.target.value || undefined }));
              setMarketRecords([]);
              setMarketDataStatus(null);
              setPriceError(null);
            }}
            disabled={!filters.state || loadingDistricts || loadingPrices}
            className="rounded-xl border border-white/10 bg-slate-900 p-3 text-xs font-bold normal-case tracking-normal text-white disabled:opacity-50"
          >
            <option value="">{loadingDistricts ? 'Loading districts…' : 'All districts'}</option>
            {availableDistricts.map((district) => <option key={district} value={district}>{district}</option>)}
          </select>
        </label>
        {districtError && <p role="status" className="text-xs text-amber-300 sm:col-span-2">{districtError}</p>}
        <div className="flex items-end">
          <button
            type="button"
            onClick={loadOfficialPrices}
            disabled={loadingPrices || loadingDistricts || !selectedCommodity || !filters.state}
            className="w-full rounded-xl bg-emerald-700 px-4 py-3 text-xs font-black text-white transition-colors hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loadingPrices ? 'Loading official prices…' : 'Load official prices'}
          </button>
        </div>
        {marketDataStatus && (
          <p className="self-center text-xs text-slate-400">
            {marketRecords.length} matching records loaded · {marketDataStatus} data · only up to 20 are shared with chat.
          </p>
        )}
        {priceError && <p role="status" className="text-xs text-amber-300 sm:col-span-2">{priceError}</p>}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto" aria-live="polite">
        {messages.length === 0 && (
          <p className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
            Load official prices above, then ask about comparing mandis, negotiating an offer, or planning your sale.
          </p>
        )}
        {messages.map((message, index) => (
          <div
            key={`${message.role}-${index}`}
            className={`max-w-[90%] whitespace-pre-wrap rounded-2xl p-4 text-sm leading-relaxed ${
              message.role === 'user'
                ? 'ml-auto bg-blue-600 text-white'
                : 'mr-auto border border-white/10 bg-slate-900 text-slate-200'
            }`}
          >
            {message.content}
          </div>
        ))}
        {loading && <p className="text-sm font-bold text-slate-400">MarketSmart is thinking…</p>}
      </div>

      {error && (
        <p role="alert" className="my-4 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4 text-sm text-amber-300">
          {error}
        </p>
      )}

      <form onSubmit={sendMessage} className="mt-6 flex gap-3 border-t border-white/10 pt-5">
        <label className="sr-only" htmlFor="chat-message">Your question</label>
        <input
          id="chat-message"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          maxLength={4000}
          placeholder="Ask a farming or selling question…"
          disabled={loading}
          className="min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-900 px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  );
};

export default Chatbot;
