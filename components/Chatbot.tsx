import React, { FormEvent, useRef, useState } from 'react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const Chatbot: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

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
        body: JSON.stringify({ messages: nextMessages.slice(-20) }),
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
          Ask naturally about a crop and location. I’ll check current official mandi records when you ask for prices.
        </p>
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto" aria-live="polite">
        {messages.length === 0 && (
          <p className="rounded-xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
            Try “What is the onion price in Tamil Nadu?” or “Compare tomato prices in Salem and Madurai, Tamil Nadu.”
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
