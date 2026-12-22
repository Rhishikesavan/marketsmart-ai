
import React, { useState } from 'react';
import MarketDashboard from './components/MarketDashboard';
import PriceCalculator from './components/PriceCalculator';
import TrendsDashboard from './components/TrendsDashboard';
import Chatbot from './components/Chatbot';

type Tab = 'dashboard' | 'ai-insights' | 'analytics' | 'chatbot';

const Logo = () => (
  <div className="relative w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center group-hover:scale-110 transition-transform duration-500">
    <div className="absolute inset-0 bg-gradient-to-tr from-blue-600/30 to-emerald-500/30 blur-lg rounded-full animate-pulse"></div>
    <svg viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full relative z-10 drop-shadow-2xl">
      <rect x="2" y="2" width="40" height="40" rx="12" fill="url(#paint0_linear_logo)" fillOpacity="0.15" stroke="url(#paint1_linear_logo)" strokeWidth="1.5" />
      <path d="M22 10C22 10 32 18 32 26C32 31.5228 27.5228 36 22 36C16.4772 36 12 31.5228 12 26C12 18 22 10 22 10Z" fill="url(#paint2_linear_logo)" />
      <path d="M22 16V30" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity="0.4" />
      <rect x="24" y="22" width="3" height="8" rx="1" fill="white" fillOpacity="0.9" />
      <rect x="28" y="25" width="3" height="5" rx="1" fill="white" fillOpacity="0.6" />
      <rect x="17" y="26" width="3" height="4" rx="1" fill="white" fillOpacity="0.5" />
      <defs>
        <linearGradient id="paint0_linear_logo" x1="2" y1="2" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3B82F6" />
          <stop offset="1" stopColor="#10B981" />
        </linearGradient>
        <linearGradient id="paint1_linear_logo" x1="2" y1="2" x2="42" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor="white" stopOpacity="0.4" />
          <stop offset="1" stopColor="white" stopOpacity="0.1" />
        </linearGradient>
        <linearGradient id="paint2_linear_logo" x1="12" y1="10" x2="32" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60A5FA" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
    </svg>
  </div>
);

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard');

  return (
    <div className="min-h-screen flex flex-col bg-[#020617] text-slate-100 selection:bg-blue-500/30 overflow-x-hidden">
      {/* Complex Background Layers */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
        <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] bg-blue-600/10 blur-[150px] rounded-full opacity-50"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-emerald-600/10 blur-[150px] rounded-full opacity-40"></div>
        <div className="absolute top-[30%] left-[40%] w-[30%] h-[30%] bg-purple-600/5 blur-[120px] rounded-full opacity-30"></div>
        <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-[0.03] contrast-150 brightness-150"></div>
      </div>

      {/* Modern Navigation Header */}
      <header className="sticky top-0 z-50 border-b border-white/5 bg-[#020617]/70 backdrop-blur-2xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 sm:h-20 flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-4 group cursor-pointer shrink-0">
            <Logo />
            <div className="hidden xsm:block">
              <h1 className="text-lg sm:text-xl font-black tracking-tight text-white leading-none">
                Market<span className="text-blue-500">Smart</span>
              </h1>
              <p className="text-[8px] sm:text-[9px] text-slate-500 font-bold uppercase tracking-[0.2em] sm:tracking-[0.3em] mt-0.5 sm:mt-1 text-nowrap">India Mandi Price App</p>
            </div>
          </div>

          <nav className="flex items-center bg-white/5 p-1 rounded-full border border-white/10 mx-2 overflow-x-auto no-scrollbar">
            <NavButton
              active={activeTab === 'dashboard'}
              onClick={() => setActiveTab('dashboard')}
              label="Rates"
              fullLabel="Live Rates"
              icon="🏢"
            />
            <NavButton
              active={activeTab === 'ai-insights'}
              onClick={() => setActiveTab('ai-insights')}
              label="Check"
              fullLabel="Check Price"
              icon="⚖️"
            />
            <NavButton
              active={activeTab === 'analytics'}
              onClick={() => setActiveTab('analytics')}
              label="Trends"
              fullLabel="Price Trends"
              icon="📊"
            />
            <NavButton
              active={activeTab === 'chatbot'}
              onClick={() => setActiveTab('chatbot')}
              label="Ask"
              fullLabel="Ask MarketSmart"
              icon="💬"
            />
          </nav>

          <div className="flex items-center shrink-0">
            <div className="relative w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl bg-slate-800/50 border border-white/10 flex items-center justify-center cursor-default group shadow-inner overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
              <span className="text-sm sm:text-lg relative z-10">🇮🇳</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 relative z-10 px-4 sm:px-6 py-6 sm:py-8 animate-in fade-in slide-in-from-top-4 duration-700">
        <div className="max-w-7xl mx-auto">
          {activeTab === 'dashboard' && <MarketDashboard />}
          {activeTab === 'ai-insights' && <PriceCalculator />}
          {activeTab === 'analytics' && <TrendsDashboard />}
          {activeTab === 'chatbot' && <Chatbot />}
        </div>
      </main>

      {/* Refined Footer */}
      <footer className="border-t border-white/5 bg-[#020617]/50 py-12 sm:py-16 px-6 backdrop-blur-md">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8 md:gap-12">
          <div className="space-y-4 text-center md:text-left">
            <div className="flex items-center justify-center md:justify-start gap-3 opacity-60">
              <div className="w-8 h-8 bg-slate-800 rounded-lg flex items-center justify-center text-xs font-bold border border-white/10">M</div>
              <span className="text-base font-bold tracking-tight">MarketSmart App</span>
            </div>
            <p className="text-slate-500 text-sm max-w-sm leading-relaxed">
              Helping Indian sellers find the best rates for their crops across all major Mandis. Updated daily.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-x-6 sm:gap-x-10 gap-y-4 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
            <a href="#" className="hover:text-blue-500 transition-all hover:tracking-[0.3em]">Help Guide</a>
            <a href="#" className="hover:text-blue-500 transition-all hover:tracking-[0.3em]">Privacy</a>
            <a href="#" className="hover:text-blue-500 transition-all hover:tracking-[0.3em]">Contact Us</a>
          </div>
        </div>
      </footer>
    </div>
  );
};

interface NavButtonProps {
  active: boolean;
  onClick: () => void;
  label: string;
  fullLabel: string;
  icon: string;
}

const NavButton: React.FC<NavButtonProps> = ({ active, onClick, label, fullLabel, icon }) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-2 px-5 py-2.5 rounded-full text-[11px] font-extrabold uppercase tracking-widest transition-all duration-300 whitespace-nowrap ${active
        ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/40 scale-[1.02]'
        : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
      }`}
  >
    <span className="text-base leading-none">{icon}</span>
    <span>{fullLabel}</span>
  </button>
);

export default App;
