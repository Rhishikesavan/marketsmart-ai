
import { fetchMandiPrices } from './services/mandiService';

async function verify() {
    const start = Date.now();
    const result = await fetchMandiPrices('Rice');
    console.log(`Loaded ${result.records.length} government Rice records in ${Date.now() - start}ms.`);
    console.log(`Response source: ${result.cache}`);
}

// Note: This script needs environment variables to run properly
// verify();
