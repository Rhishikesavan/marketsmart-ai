import React, { useState } from 'react';
import { Product, QualityGrade, AIAnalysisResult, ChatMessage, CalculationUnit } from '../types';
import { PRODUCTS, MOCK_PRICE_DATA } from '../constants';
import { analyzeFairValue, streamNegotiationAdvice } from '../services/groqService';
import { fetchMandiPrices, getHybridMandiPrices } from '../services/mandiService';

const PriceCalculator: React.FC = () => {
  const [selectedProductId, setSelectedProductId] = useState(PRODUCTS[0].id);
  const [grade, setGrade] = useState<QualityGrade>(QualityGrade.STANDARD);
  const [quantity, setQuantity] = useState(1);
  const [unit, setUnit] = useState<CalculationUnit>(CalculationUnit.QUINTAL);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AIAnalysisResult | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const product = PRODUCTS.find(p => p.id === selectedProductId)!;

  const handleCalculate = async () => {
    setLoading(true);
    try {
      const markets = await getHybridMandiPrices(selectedProductId, product.name);

      // If unit is KG, we need to adjust the quantity for analysis (API data is in Quintal = 100kg)
      const adjustedQuantity = unit === CalculationUnit.KG ? quantity / 100 : quantity;

      const analysis = await analyzeFairValue(product, grade, adjustedQuantity, markets);

      // If user selected KG, convert the result ranges to per KG for display
      if (unit === CalculationUnit.KG) {
        analysis.fairValueRange = [analysis.fairValueRange[0] / 100, analysis.fairValueRange[1] / 100];
        analysis.negotiationStartingPoint = analysis.negotiationStartingPoint / 100;
      }

      setResult(analysis);
      const totalMin = analysis.fairValueRange[0] * quantity;
      const totalMax = analysis.fairValueRange[1] * quantity;

      setMessages([{
        role: 'assistant',
        content: `Mandi Price Update for ${product.name}: Based on today's data, your ${quantity} ${unit} of stock is worth between ₹${totalMin.toLocaleString()} and ₹${totalMax.toLocaleString()}. That's about ₹${analysis.fairValueRange[0].toLocaleString()} - ₹${analysis.fairValueRange[1].toLocaleString()} per ${unit}. Since your crop is ${grade} grade, I recommend starting your negotiation at ₹${analysis.negotiationStartingPoint.toLocaleString()} per ${unit}. How can I help you talk to the buyer?`
      }]);
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || chatLoading) return;

    const userMsg: { role: 'user' | 'assistant', content: string } = { role: 'user', content: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setChatLoading(true);

    // Initial assistant message for streaming
    const assistantMsg: { role: 'assistant', content: string } = { role: 'assistant', content: '' };
    setMessages(prev => [...prev, assistantMsg]);

    try {
      const stream = streamNegotiationAdvice([...messages, userMsg], {
        product: product.name,
        grade: grade,
        currentOffer: result?.fairValueRange[1] || product.basePrice
      });

      for await (const chunk of stream) {
        setMessages(prev => {
          const newMessages = [...prev];
          const lastIndex = newMessages.length - 1;
          newMessages[lastIndex] = {
            ...newMessages[lastIndex],
            content: newMessages[lastIndex].content + chunk
          };
          return newMessages;
        });
      }
    } catch (error) {
      console.error("Streaming error:", error);
      // Fallback response for resilience
      setMessages(prev => {
        const newMessages = [...prev];
        const lastIndex = newMessages.length - 1;
        newMessages[lastIndex] = {
          role: 'assistant',
          content: "I'm having a bit of trouble connecting to my AI brain right now. However, based on the current market data, I still recommend starting your negotiation around the fair price we calculated above. Try asking me about specific tips like quality or transport!"
        };
        return newMessages;
      });
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 sm:gap-10 items-start">
      {/* Configuration & Analysis Panel */}
      <div className="xl:col-span-5 space-y-6 sm:space-y-8">
        <div className="glass-card p-6 sm:p-10 rounded-2xl sm:rounded-[2.5rem] space-y-6 sm:space-y-8 relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-blue-500 via-indigo-500 to-transparent opacity-50"></div>

          <div className="space-y-3">
            <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight flex items-center gap-4">
              <span className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-2xl bg-blue-600/20 border border-blue-500/20 flex items-center justify-center text-xl sm:text-2xl text-blue-500">✦</span>
              Price Helper
            </h2>
            <p className="text-slate-400 text-sm font-medium leading-relaxed">Fill in your crop details to find the best selling price for your stock.</p>
          </div>

          <div className="space-y-6">
            <div className="space-y-3">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-[0.25em]">Select Your Crop</label>
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full bg-slate-900 border border-white/10 rounded-xl sm:rounded-2xl p-4 sm:p-5 text-white outline-none focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500/50 font-bold transition-all shadow-xl appearance-none text-sm sm:text-base"
              >
                {PRODUCTS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
              <div className="space-y-3">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-[0.25em]">Quality Grade</label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value as QualityGrade)}
                  className="w-full bg-slate-900 border border-white/10 rounded-xl sm:rounded-2xl p-4 sm:p-5 text-white outline-none focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500/50 font-bold transition-all shadow-xl appearance-none text-sm sm:text-base"
                >
                  {Object.values(QualityGrade).map(g => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
              <div className="space-y-3">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-[0.25em]">Total Amount ({unit})</label>
                <div className="relative">
                  <input
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-white/10 rounded-xl sm:rounded-2xl p-4 sm:p-5 pr-32 text-white outline-none focus:ring-4 focus:ring-blue-500/20 focus:border-blue-500/50 font-bold transition-all shadow-xl text-sm sm:text-base"
                  />
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as CalculationUnit)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 bg-slate-800 border-l border-white/10 text-blue-400 font-black text-[10px] uppercase p-2 focus:outline-none cursor-pointer rounded-lg"
                  >
                    {Object.values(CalculationUnit).map(u => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          <button
            onClick={handleCalculate}
            disabled={loading}
            className="relative w-full overflow-hidden rounded-xl sm:rounded-2xl p-[1px] group transition-all duration-300 disabled:opacity-50"
          >
            <div className="absolute inset-[-1000%] animate-[spin_4s_linear_infinite] bg-[conic-gradient(from_90deg_at_50%_50%,#3b82f6_0%,#8b5cf6_50%,#3b82f6_100%)] opacity-0 group-hover:opacity-100 transition-opacity"></div>
            <div className="relative w-full bg-blue-600 hover:bg-blue-500 text-white font-black py-4 sm:py-5 rounded-xl sm:rounded-2xl transition-all flex items-center justify-center gap-3">
              {loading ? (
                <>
                  <div className="w-5 h-5 border-4 border-white/30 border-t-white rounded-full animate-spin"></div>
                  <span>Calculating...</span>
                </>
              ) : (
                <>
                  <span className="text-sm sm:text-base">Find My Fair Price</span>
                  <span className="text-lg sm:text-xl group-hover:translate-x-1 transition-transform">→</span>
                </>
              )}
            </div>
          </button>
        </div>

        {result && (
          <div className="glass-card p-6 sm:p-10 rounded-2xl sm:rounded-[2.5rem] bg-blue-600/[0.03] border-blue-500/20 space-y-6 sm:space-y-8 animate-in fade-in zoom-in duration-700 shadow-2xl relative">
            <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
              <div>
                <p className="text-blue-400 text-[10px] font-black uppercase tracking-[0.3em] mb-2 flex items-center gap-2">
                  Total Value for {quantity} {unit} stock <span className="w-1 h-1 rounded-full bg-blue-400"></span> Confidence {result.confidenceScore}%
                </p>
                <div className="text-3xl sm:text-5xl font-black text-white tracking-tighter flex items-center gap-2">
                  <span className="text-xl sm:text-2xl text-slate-500">₹</span>
                  {(result.fairValueRange[0] * quantity).toLocaleString()} - {(result.fairValueRange[1] * quantity).toLocaleString()}
                </div>
                <div className="mt-2 text-[10px] font-black text-slate-500 uppercase tracking-widest">
                  (Rate: ₹{result.fairValueRange[0].toLocaleString()} - ₹{result.fairValueRange[1].toLocaleString()} per {unit})
                </div>
              </div>
              <div className="px-3 py-1 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-[10px] font-black text-emerald-400 uppercase tracking-widest whitespace-nowrap">Market is Good</div>
            </div>

            <div className="space-y-3">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-[0.25em]">Why this price?</label>
              <div className="p-4 sm:p-5 bg-slate-950/40 rounded-xl sm:rounded-2xl border border-white/5 shadow-inner">
                <p className="text-slate-300 text-xs sm:text-sm leading-relaxed font-medium">{result.reasoning}</p>
              </div>
            </div>

            <div className="space-y-4">
              <label className="text-[10px] font-black text-slate-500 uppercase tracking-[0.25em]">Tips to get more</label>
              <div className="flex flex-wrap gap-2">
                {result.negotiationTips.map((tip, i) => (
                  <div key={i} className="px-3 sm:px-4 py-2 sm:py-2.5 bg-white/5 hover:bg-white/10 rounded-lg sm:rounded-xl text-[10px] sm:text-xs text-slate-300 border border-white/5 transition-colors">
                    {tip}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modern Assistant Chat */}
      <div className="xl:col-span-7 flex flex-col h-[600px] sm:h-[780px] glass-card rounded-2xl sm:rounded-[2.5rem] overflow-hidden shadow-2xl border-white/5 relative bg-slate-900/40">
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-blue-600 via-indigo-400 to-purple-600 opacity-60"></div>

        <div className="p-6 sm:p-8 border-b border-white/5 bg-white/[0.02] flex items-center justify-between">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="relative">
              <div className="absolute inset-0 bg-emerald-500 blur-md opacity-20"></div>
              <div className="relative w-10 h-10 sm:w-12 sm:h-12 rounded-lg sm:rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center text-white text-lg sm:text-xl font-black shadow-lg">AI</div>
            </div>
            <div>
              <h3 className="font-black text-white text-base sm:text-lg tracking-tight">Price Advisor</h3>
              <div className="flex items-center gap-2 mt-0.5">
                <div className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-emerald-500"></div>
                <p className="text-[8px] sm:text-[10px] text-slate-500 font-black uppercase tracking-widest">Expert Help</p>
              </div>
            </div>
          </div>
          <button
            onClick={() => setMessages([])}
            className="text-slate-500 hover:text-slate-300 transition-colors text-[10px] font-black uppercase tracking-widest"
          >
            Clear
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 sm:p-10 space-y-6 sm:space-y-8 no-scrollbar">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-6 opacity-40 px-8 sm:px-16 max-w-lg mx-auto">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-slate-800 flex items-center justify-center text-4xl sm:text-5xl border border-white/5 shadow-inner">🤝</div>
              <div className="space-y-2">
                <p className="text-white font-black text-xl sm:text-2xl tracking-tight">Need help selling?</p>
                <p className="text-xs sm:text-sm font-medium leading-relaxed">Use the 'Check Price' tool first, then I'll help you get the best deal.</p>
              </div>
            </div>
          ) : (
            messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-3 duration-500`}>
                <div className={`max-w-[90%] sm:max-w-[85%] rounded-2xl sm:rounded-3xl px-5 sm:px-7 py-4 sm:py-5 text-xs sm:text-sm leading-relaxed shadow-xl ${m.role === 'user'
                  ? 'bg-blue-600 text-white font-bold rounded-tr-none glow-blue'
                  : 'bg-slate-800/60 text-slate-200 rounded-tl-none border border-white/5'
                  }`}>
                  {m.content}
                </div>
              </div>
            ))
          )}
          {chatLoading && (
            <div className="flex justify-start">
              <div className="bg-slate-800/60 border border-white/5 rounded-2xl sm:rounded-3xl px-6 sm:px-8 py-4 sm:py-5 flex gap-1.5 items-center">
                <span className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce"></span>
                <span className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                <span className="w-1.5 h-1.5 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
              </div>
            </div>
          )}
        </div>

        <div className="p-6 sm:p-8 bg-black/20 border-t border-white/5 backdrop-blur-xl">
          <form onSubmit={handleSendMessage} className="relative group">
            <div className="absolute inset-0 bg-blue-500/5 blur-xl group-focus-within:bg-blue-500/10 transition-colors"></div>
            <input
              type="text"
              placeholder="Ask for advice..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="relative w-full bg-slate-950/80 border border-white/10 rounded-2xl sm:rounded-3xl pl-5 sm:pl-8 pr-20 sm:pr-28 py-4 sm:py-6 text-white outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500/30 font-semibold shadow-inner transition-all placeholder:text-slate-600 text-sm"
            />
            <button
              type="submit"
              disabled={!input.trim() || chatLoading}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 bg-blue-600 hover:bg-blue-500 text-white px-5 sm:px-8 py-2 sm:py-3.5 rounded-xl sm:rounded-2xl font-black text-[10px] sm:text-xs transition-all disabled:opacity-50 shadow-lg shadow-blue-500/20"
            >
              SEND
            </button>
          </form>
          <p className="text-center text-[8px] sm:text-[10px] text-slate-600 font-bold uppercase tracking-[0.2em] mt-4 sm:mt-5">Always check local rates.</p>
        </div>
      </div>
    </div>
  );
};

export default PriceCalculator;
