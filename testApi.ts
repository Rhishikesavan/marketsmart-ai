
import { fetchMandiPrices } from './services/mandiService';

async function test() {
    try {
        const prices = await fetchMandiPrices('Rice');
        console.log('Rice prices count:', prices.length);
        if (prices.length > 0) {
            console.log('First price:', prices[0]);
        }
    } catch (e) {
        console.error('Test failed:', e);
    }
}

test();
