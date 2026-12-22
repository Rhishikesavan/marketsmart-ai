/// <reference types="vite/client" />
import { MarketPrice } from '../types';
import { MOCK_PRICE_DATA } from '../constants';

const RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';

export interface DataGovRecord {
    state: string;
    district: string;
    market: string;
    commodity: string;
    variety: string;
    arrival_date: string;
    min_price: string;
    max_price: string;
    modal_price: string;
}

const CACHE_TTL = 30 * 60 * 1000; // 30 minutes

export const fetchMandiPrices = async (commodity: string): Promise<MarketPrice[]> => {
    const cacheKey = `mandi_prices_${commodity}`;
    const cachedData = localStorage.getItem(cacheKey);
    if (cachedData) {
        try {
            const parsed = JSON.parse(cachedData);
            if (Date.now() - parsed.timestamp < CACHE_TTL) {
                return parsed.data;
            }
        } catch (e) {
            console.warn('Failed to parse cached mandi prices');
        }
    }

    try {
        // Map internal commodity names to common API names if needed
        const apiCommodity = mapCommodityToApi(commodity);

        // Use our own proxy route to avoid slow public CORS proxies
        const url = `/api/data-gov/${RESOURCE_ID}?format=json&filters[commodity]=${encodeURIComponent(apiCommodity)}&limit=500&sort[arrival_date]=desc`;

        const response = await fetch(url);
        if (!response.ok) throw new Error(`API returned ${response.status}`);

        const data = await response.json();
        const records: DataGovRecord[] = (data.records || []).filter((r: any) => r.modal_price && r.modal_price !== "0");

        // Helper to parse price reliably (handles strings with commas or already numbers)
        const parsePrice = (p: string | number) => {
            if (typeof p === 'number') return p;
            return parseInt(p.replace(/,/g, '')) || 0;
        };

        // Calculate average modal price to show deviation as "Change"
        const totalModal = records.reduce((sum, r) => sum + parsePrice(r.modal_price), 0);
        const avgModal = records.length > 0 ? totalModal / records.length : 0;

        const result = records.map((record, index) => {
            const modal = parsePrice(record.modal_price);
            const deviation = avgModal > 0 ? ((modal - avgModal) / avgModal) * 100 : 0;

            return {
                marketId: `api-${index}`,
                marketName: record.market,
                location: `${record.district}, ${record.state}`,
                price: modal,
                lastUpdate: record.arrival_date,
                trend: (deviation >= 0 ? 'up' : 'down') as 'up' | 'down' | 'stable',
                changePercent: parseFloat(deviation.toFixed(1))
            };
        });

        localStorage.setItem(cacheKey, JSON.stringify({ data: result, timestamp: Date.now() }));
        return result;
    } catch (error) {
        console.error('Error fetching mandi prices:', error);
        throw error;
    }
};

export const getHybridMandiPrices = async (productId: string, productName: string): Promise<MarketPrice[]> => {
    try {
        const liveData = await fetchMandiPrices(productName);

        // If we have enough live data (>= 15 records), just use it
        if (liveData.length >= 15) return liveData;

        // Otherwise, fill gaps with estimated data for a complete national view
        const estimates = MOCK_PRICE_DATA(productId);
        const combined = [...liveData];

        estimates.forEach(est => {
            // Only add estimate if the market isn't already in live data
            if (!combined.some(live => live.marketName.toLowerCase() === est.marketName.toLowerCase())) {
                combined.push(est);
            }
        });

        return combined;
    } catch (error) {
        console.warn('Returning full estimated dataset due to API error');
        return MOCK_PRICE_DATA(productId);
    }
};

const mapCommodityToApi = (name: string): string => {
    // Since we've updated PRODUCTS to use exact API names, we can just return the name.
    // We keep this function for any future specific overrides if needed.
    return name;
};
