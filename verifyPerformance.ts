
import { fetchMandiPrices } from './services/mandiService';
import { analyzeFairValue } from './services/geminiService';
import { QualityGrade, Product, Category } from './types';

async function verify() {
    console.log("--- Verifying Mandi Caching ---");
    const start1 = Date.now();
    await fetchMandiPrices("Rice");
    console.log(`First fetch (Rice): ${Date.now() - start1}ms`);

    const start2 = Date.now();
    await fetchMandiPrices("Rice");
    const diff2 = Date.now() - start2;
    console.log(`Second fetch (Rice - Cached): ${diff2}ms`);

    if (diff2 < 50) {
        console.log("✅ Caching is working!");
    } else {
        console.warn("❌ Caching might not be working as expected.");
    }

    console.log("\n--- Verifying AI Analysis (Gemini 1.5 Flash) ---");
    const product: Product = { id: '1', name: 'Rice', category: Category.CEREALS, unit: '100kg Quintal', basePrice: 2800 };
    const startAI = Date.now();
    try {
        const analysis = await analyzeFairValue(product, QualityGrade.STANDARD, 1, []);
        console.log(`AI Analysis took: ${Date.now() - startAI}ms`);
        console.log(`Result: ${JSON.stringify(analysis).substring(0, 100)}...`);
        console.log("✅ AI Analysis is working!");
    } catch (e) {
        console.error("❌ AI Analysis failed:", e);
    }
}

// Note: This script needs environment variables to run properly
// verify();
