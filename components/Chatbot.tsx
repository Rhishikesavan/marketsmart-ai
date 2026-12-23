import React, { FormEvent, useEffect, useRef, useState } from 'react';
import { INDIAN_STATES_AND_UTS } from '../constants';
import { fetchLatestMandiPrices } from '../services/mandiService';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const Chatbot: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedState, setSelectedState] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [availableDistricts, setAvailableDistricts] = useState<string[]>([]);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [districtError, setDistrictError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!selectedState) {
      setAvailableDistricts([]);
      setLoadingDistricts(false);
      setDistrictError(null);
      return;
    }

    const controller = new AbortController();
    setAvailableDistricts([]);
    setLoadingDistricts(true);
    setDistrictError(null);
    fetchLatestMandiPrices(undefined, { state: selectedState }, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        const districts = [...new Set(result.records.map((record) => record.district).filter(Boolean))]
          .sort((a, b) => a.localeCompare(b));
        setAvailableDistricts(districts);
        setDistrictError(result.error || (districts.length === 0
          ? `No current or latest historical mandi reports were found for ${selectedState}.`
          : null));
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
  }, [selectedState]);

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
        body: JSON.stringify({
          messages: nextMessages.slice(-20),
          ...(selectedState ? {
            location: {
              state: selectedState,
              ...(selectedDistrict ? { district: selectedDistrict } : {}),
            },
          } : {}),
        }),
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
          Select an optional location or ask naturally about any crop and place. I’ll use current official records where available, or clearly dated historical reports when the daily feed has no entry.
        </p>
      </header>

      <div className="mb-6 grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2">
        <label className="flex flex-col gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
          State / UT
          <select
            value={selectedState}
            onChange={(event) => {
              setSelectedState(event.target.value);
              setSelectedDistrict('');
              setDistrictError(null);
            }}
            disabled={loading}
            className="rounded-xl border border-white/10 bg-slate-900 p-3 text-xs font-bold normal-case tracking-normal text-white"
          >
            <option value="">Choose a state / UT (optional)</option>
            {INDIAN_STATES_AND_UTS.map((state) => <option key={state} value={state}>{state}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-2 text-[10px] font-black uppercase tracking-widest text-slate-500">
          District
          <select
            value={selectedDistrict}
            onChange={(event) => setSelectedDistrict(event.target.value)}
            disabled={!selectedState || loadingDistricts || loading}
            className="rounded-xl border border-white/10 bg-slate-900 p-3 text-xs font-bold normal-case tracking-normal text-white disabled:opacity-50"
          >
            <option value="">{loadingDistricts ? 'Loading official districts…' : 'All districts'}</option>
            {availableDistricts.map((district) => <option key={district} value={district}>{district}</option>)}
          </select>
        </label>
        {selectedState && (
          <p className="text-xs text-slate-400 sm:col-span-2">
            Default chat location: {selectedDistrict ? `${selectedDistrict}, ` : ''}{selectedState}. A location in your question takes priority.
          </p>
        )}
        {districtError && <p role="status" className="text-xs text-amber-300 sm:col-span-2">{districtError}</p>}
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto" aria-live="polite">
        {messages.length === 0 && (
          <p className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
            Try “What is the onion price?” after selecting a location, or ask “What are tomato prices in Salem and Madurai, Tamil Nadu?”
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
          placeholder="Ask about a crop, mandi price, state, or district…"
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
