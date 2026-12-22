
const RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
const BASE_URL = 'https://api.data.gov.in/resource';

async function testFetch() {
    const apiKey = process.env.DATAGOV_API_KEY;
    if (!apiKey) {
        throw new Error('DATAGOV_API_KEY is not set');
    }

    const commodity = 'Rice';
    const url = new URL(`${BASE_URL}/${RESOURCE_ID}`);
    url.searchParams.set('api-key', apiKey);
    url.searchParams.set('format', 'json');
    url.searchParams.set('filters[commodity]', commodity);
    url.searchParams.set('limit', '10');

    console.log('Fetching from data.gov.in...');

    try {
        const response = await fetch(url);
        console.log('Response status:', response.status);
        if (!response.ok) {
            const text = await response.text();
            console.error('Response error body:', text);
            return;
        }
        const data = await response.json();
        console.log('Records count:', data.records ? data.records.length : 0);
        if (data.records && data.records.length > 0) {
            console.log('First record:', JSON.stringify(data.records[0], null, 2));
        } else {
            console.log('No records found for commodity:', commodity);
        }
    } catch (e) {
        console.error('Fetch failed:', e);
    }
}

testFetch();
