# MarketSmart AI

MarketSmart AI helps Indian farmers compare official mandi prices. Prices come from the Government of India's data.gov.in API; the app does not generate, estimate, or fill in missing prices.

## Price data and safeguards

- Current daily mandi prices use resource `9ef84268-d588-465a-a308-a864a43d0070`.
- Variety-wise historical prices use resource `35985678-0d79-46b4-9ed6-6f13308a1d24`.
- Current records use lowercase fields such as `state`, `commodity`, `variety`, `grade`, `arrival_date`, `min_price`, `modal_price`, and `max_price`.
- Historical records use capitalized fields such as `State`, `Commodity`, `Variety`, `Grade`, `Arrival_Date`, `Min_Price`, `Modal_Price`, and `Max_Price`. The history API requires State and District filters. The app enforces exact matching for market, variety, and grade after pagination because those fields are not all exposed as server filters.
- All listed prices are per quintal and are also shown per kg. Arrival dates come from the government record.
- Empty, zero, non-numeric modal prices are excluded. Invalid min/modal/max ranges are flagged and excluded from comparisons.
- Missing data stays missing. When an API request fails, a previously cached government record may be shown with its original arrival date and a stale-data notice.
- Comparisons require a selected variety and grade. Averages and market differences are calculated only from valid records matching the selected filters.
- Historical monthly averages use valid records grouped by year and month, and report distinct arrival dates.
- State and union-territory choices are available in the shared filters. District choices are loaded from current official mandi records for the selected state across commodities.
- The dashboard's all-goods view requires a selected state. The chat uses the same state and district options and can discuss up to 20 loaded official price records at a time.
- Tamil Nadu's 2026-27 paddy procurement reference is in `config/procurement.ts`; it is not applied to rice.

The data.gov.in API key is only used by the server-side Vercel function or the Vite development proxy. Never use a `VITE_` prefix for the key.

## Run locally

Prerequisite: Node.js 24.

1. Copy `.env.example` to `.env.local` and add a data.gov.in API key:
   ```env
   DATAGOV_API_KEY=your_data_gov_key
   GROQ_API_KEY=your_groq_key
   ```
2. Install dependencies and start Vite:
   ```bash
   npm install
   npm run dev
   ```
3. Run the price validation and calculation tests:
   ```bash
   npm test
   ```

The MarketSmart chat uses Groq through a server-side API route. Keep `GROQ_API_KEY` server-side; it is never embedded in the browser bundle. For Vercel, configure both `DATAGOV_API_KEY` and `GROQ_API_KEY` as server-side environment variables and redeploy after changing them.

`.env` and `.env.local` are ignored by Git. Do not commit API keys.

## Deploy to Vercel

Import the repository as a Vite project and set both `DATAGOV_API_KEY` and `GROQ_API_KEY` in Vercel's server-side Environment Variables for the environments you use. Redeploy after changing either key. Do not put either key in client-side `VITE_` variables.
