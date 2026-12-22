# MarketSmart AI

**MarketSmart AI** is a modern, high-performance web application designed to empower Indian farmers and agricultural sellers with real-time market data and actionable AI-driven insights. 

By aggregating live commodity prices from mandis (agricultural markets) across India via the official government API (`data.gov.in`), the platform ensures sellers are never in the dark about current market trends. It goes a step further by integrating blazing-fast AI analysis (powered by Groq) to calculate fair market values and generate personalized negotiation strategies.

## ✨ Key Features
- **Live Mandi Rates:** Real-time tracking and comparison of agricultural commodity prices across various states and districts in India.
- **AI Fair Value Calculator:** Uses advanced LLMs to determine the fair market value of crops based on real-time rates, quality grades (Premium, Standard, Economy), and quantities.
- **Smart Negotiation Assistant:** Provides simple, practical, and localized advice to help farmers negotiate confidently with buyers and secure the best possible prices.
- **Lightning Fast & Resilient:** Built with a React + Vite frontend, featuring persistent local data caching and a secure Vercel Edge proxy to bypass CORS restrictions and deliver instant load times.

## 🛠️ Tech Stack
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, Framer Motion
- **Backend/API:** Vercel Edge Functions (Serverless Proxy)
- **Data Source:** India `data.gov.in` API
- **AI Integration:** Groq API (`llama-3.1-8b-instant`)

## 🚀 Run Locally

**Prerequisites:**  Node.js

1. Copy the example environment file and add your API keys:
   ```bash
   copy .env.example .env.local
   ```
   Set the following values in `.env.local` (these are server-side secrets; do not use `VITE_` prefixes):
   ```env
   DATAGOV_API_KEY=your_data_gov_key
   GROQ_API_KEY=your_groq_api_key
   ```
2. Install dependencies and run the development server:
   ```bash
   npm install
   npm run dev
   ```

## 🌐 Deployment
1. Create a new, empty repository under your GitHub account.
2. In this folder, initialize Git and push the source to that repository:
   ```bash
   git init
   git add .
   git commit -m "Initial MarketSmart AI setup"
   git branch -M main
   git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
   git push -u origin main
   ```
3. In Vercel, choose **Add New → Project**, import your GitHub repository, and keep the detected Vite settings.
4. In the Vercel project settings, add `DATAGOV_API_KEY` and `GROQ_API_KEY` under **Environment Variables** for the environments you want to use, then redeploy.

Do not commit `.env.local` or put secrets in `VITE_` variables; Vite exposes `VITE_` values in the browser bundle. The Vercel API routes use the server-side keys and keep them out of client code.

To deploy from the command line after linking the project:
```bash
npx vercel --prod
```
