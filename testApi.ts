
import { fetchMandiPrices } from './services/mandiService';

async function test() {
    try {
        const result = await fetchMandiPrices('Rice');
        console.log('Rice government records:', result.records.length);
        if (result.records.length > 0) {
            console.log('First government record:', result.records[0]);
        }
    } catch (e) {
        console.error('Test failed:', e);
    }
}

test();
