import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateMonthlyAverages,
  calculatePriceSummary,
  calculateStockValue,
  deviationFromAverage,
  fetchAllPages,
  filterExactRecords,
  latestPerMarket,
  parseDailyRecord,
  parseHistoryRecord,
  pricePerKg,
} from '../services/marketData.ts';
import { fetchLatestMandiPrices, fetchMandiHistory, fetchMandiPrices } from '../services/mandiService.ts';

const record = (overrides: Record<string, unknown> = {}) => ({
  state: 'Tamil Nadu',
  district: 'Chennai',
  market: 'Koyambedu',
  commodity: 'Rice',
  variety: 'B P T',
  grade: 'FAQ',
  arrival_date: '22/12/2026',
  min_price: '2,500',
  modal_price: '2,700',
  max_price: '2,900',
  ...overrides,
});

test('missing and zero modal prices are excluded', () => {
  assert.equal(parseDailyRecord(record({ modal_price: '' })), null);
  assert.equal(parseDailyRecord(record({ modal_price: 0 })), null);
  assert.equal(parseDailyRecord(record({ modal_price: 'not a price' })), null);
});

test('empty data does not produce price statistics', () => {
  const summary = calculatePriceSummary([]);
  assert.equal(summary.average, null);
  assert.equal(summary.highest, null);
  assert.equal(summary.lowest, null);
  assert.equal(summary.differencePercent, null);
  assert.equal(summary.marketCount, 0);
});

test('history fields with official capitalization are normalized', () => {
  const parsed = parseHistoryRecord({
    State: 'Tamil Nadu',
    District: 'Chennai',
    Market: 'Chennai',
    Commodity: 'Rice',
    Variety: 'B P T',
    Grade: 'FAQ',
    Arrival_Date: '16/09/2010',
    Min_Price: '2200',
    Modal_Price: '2280',
    Max_Price: '2350',
  });
  assert.equal(parsed?.modalPrice, 2280);
  assert.equal(parsed?.arrivalDate, '16/09/2010');
});

test('five current API Rice rows preserve their official prices and dates', () => {
  const rawRows = [
    { state: 'Maharashtra', district: 'Mumbai', market: 'APMC Mumbai ', commodity: 'Rice', variety: 'Other', grade: 'Local', arrival_date: '22/12/2026', min_price: 3300, modal_price: 6650, max_price: 10000 },
    { state: 'Karnataka', district: 'Koppal', market: 'Gangavathi APMC', commodity: 'Rice', variety: 'Broken Rice', grade: 'Local', arrival_date: '22/12/2026', min_price: 2110, modal_price: 2115, max_price: 2120 },
    { state: 'Maharashtra', district: 'Palghar', market: 'APMC Palghar ', commodity: 'Rice', variety: '1009 Kar', grade: 'Local', arrival_date: '22/12/2026', min_price: 8550, modal_price: 8550, max_price: 8550 },
    { state: 'West Bengal', district: 'Purba Bardhaman', market: 'Kalna APMC', commodity: 'Rice', variety: 'Other', grade: 'FAQ', arrival_date: '22/12/2026', min_price: 3550, modal_price: 3600, max_price: 3650 },
    { state: 'West Bengal', district: 'Hooghly', market: 'Champadanga APMC', commodity: 'Rice', variety: 'Other', grade: 'FAQ', arrival_date: '22/12/2026', min_price: 3660, modal_price: 3660, max_price: 3680 },
  ];

  const displayedRows = rawRows.map((raw) => {
    const parsed = parseDailyRecord(raw);
    assert.ok(parsed);
    return {
      market: parsed.market,
      variety: parsed.variety,
      grade: parsed.grade,
      min: parsed.minPrice,
      modal: parsed.modalPrice,
      max: parsed.maxPrice,
      perKg: pricePerKg(parsed.modalPrice),
      arrivalDate: parsed.arrivalDate,
    };
  });

  assert.deepEqual(displayedRows, [
    { market: 'APMC Mumbai', variety: 'Other', grade: 'Local', min: 3300, modal: 6650, max: 10000, perKg: 66.5, arrivalDate: '22/12/2026' },
    { market: 'Gangavathi APMC', variety: 'Broken Rice', grade: 'Local', min: 2110, modal: 2115, max: 2120, perKg: 21.15, arrivalDate: '22/12/2026' },
    { market: 'APMC Palghar', variety: '1009 Kar', grade: 'Local', min: 8550, modal: 8550, max: 8550, perKg: 85.5, arrivalDate: '22/12/2026' },
    { market: 'Kalna APMC', variety: 'Other', grade: 'FAQ', min: 3550, modal: 3600, max: 3650, perKg: 36, arrivalDate: '22/12/2026' },
    { market: 'Champadanga APMC', variety: 'Other', grade: 'FAQ', min: 3660, modal: 3660, max: 3680, perKg: 36.6, arrivalDate: '22/12/2026' },
  ]);
});

test('invalid min, modal, max ordering is retained and flagged', () => {
  const parsed = parseDailyRecord(record({ min_price: '2800' }));
  assert.equal(parsed?.invalidRange, true);
  assert.equal(calculatePriceSummary(parsed ? [parsed] : []).average, null);
});

test('one valid record has no misleading comparison', () => {
  const parsed = parseDailyRecord(record())!;
  const summary = calculatePriceSummary([parsed]);
  assert.equal(summary.average, 2700);
  assert.equal(summary.marketCount, 1);
  assert.equal(summary.differencePercent, null);
  assert.equal(deviationFromAverage(parsed.modalPrice, summary), null);
});

test('summary uses valid records and the requested comparison formulas', () => {
  const first = parseDailyRecord(record({ modal_price: '2600', arrival_date: '21/12/2026' }))!;
  const second = parseDailyRecord(record({
    market: 'Other Market',
    modal_price: '2800',
    arrival_date: '22/12/2026',
  }))!;
  const summary = calculatePriceSummary([first, second]);
  assert.equal(summary.average, 2700);
  assert.equal(summary.highest, 2800);
  assert.equal(summary.lowest, 2600);
  assert.equal(summary.marketCount, 2);
  assert.equal(summary.differencePercent, (200 / 2700) * 100);
  assert.equal(deviationFromAverage(first.modalPrice, summary), (2600 - 2700) / 2700 * 100);
});

test('exact filters and latest-per-market comparisons retain the matching record', () => {
  const older = parseDailyRecord(record({ arrival_date: '20/12/2026' }))!;
  const newer = parseDailyRecord(record({ arrival_date: '22/12/2026' }))!;
  const differentVariety = parseDailyRecord(record({ variety: 'Other' }))!;
  const selected = filterExactRecords([older, newer, differentVariety], 'Rice', {
    state: 'Tamil Nadu',
    district: 'Chennai',
    market: 'Koyambedu',
    variety: 'B P T',
    grade: 'FAQ',
  });
  assert.deepEqual(latestPerMarket(selected), [newer]);
  assert.equal(filterExactRecords([newer], 'Paddy').length, 0);
});

test('monthly averages group by calendar month and count unique dates', () => {
  const a = parseDailyRecord(record({ arrival_date: '01/01/2026', modal_price: '2600' }))!;
  const b = parseDailyRecord(record({ market: 'Other Market', arrival_date: '01/01/2026', modal_price: '2800' }))!;
  const c = parseDailyRecord(record({
    arrival_date: '02/01/2026',
    modal_price: '3000',
    max_price: '3200',
  }))!;
  assert.deepEqual(calculateMonthlyAverages([a, b, c]), [
    { month: '2026-01', average: 2800, daysOfData: 2 },
  ]);
});

test('quintal-to-kg and quantity calculations use 100 kg per quintal', () => {
  assert.equal(pricePerKg(2600), 26);
  assert.equal(pricePerKg(null), null);
  assert.equal(calculateStockValue(2600, 1, 'Quintal'), 2600);
  assert.equal(calculateStockValue(2600, 100, 'Kg'), 2600);
  assert.throws(() => calculateStockValue(2600, 0, 'Kg'), /positive number/);
});

test('pagination requests every offset and stops at the reported total', async () => {
  const offsets: number[] = [];
  const all = await fetchAllPages(async (offset, limit) => {
    offsets.push(offset);
    const records = offset === 0 ? ['a', 'b'] : offset === 2 ? ['c'] : [];
    return { records, total: 3 };
  }, 2);
  assert.deepEqual(offsets, [0, 2]);
  assert.deepEqual(all, ['a', 'b', 'c']);
  await assert.rejects(
    fetchAllPages(async () => ({ records: [], total: 1 })),
    /empty page before its declared total/
  );
});

test('Tamil Nadu all-goods query omits commodity filtering and retries rate limits', async () => {
  const previousFetch = globalThis.fetch;
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const urls: URL[] = [];
  let calls = 0;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => null, setItem: () => undefined },
  });
  globalThis.fetch = async (input) => {
    calls += 1;
    urls.push(new URL(String(input), 'http://localhost'));
    if (calls === 1) {
      return new Response('Rate limited', { status: 429, headers: { 'Retry-After': '0' } });
    }
    return Response.json({
      total: 2,
      records: [
        { state: 'Tamil Nadu', district: 'Villupuram', market: 'Villupuram RM', commodity: 'Paddy(Common)', arrival_date: '22/12/2026', min_price: 2000, modal_price: 2200, max_price: 2400 },
        { state: 'Tamil Nadu', district: 'Madurai', market: 'Madurai', commodity: 'Rice', arrival_date: '22/12/2026', min_price: 2500, modal_price: 2700, max_price: 2900 },
      ],
    });
  };

  try {
    const result = await fetchMandiPrices(undefined, { state: 'Tamil Nadu' });
    assert.deepEqual(result.records.map((record) => record.commodity), ['Paddy(Common)', 'Rice']);
    assert.deepEqual([...urls[0].searchParams.keys()], ['limit', 'offset', 'format', 'filters[state]']);
    assert.equal(urls[0].searchParams.get('filters[state]'), 'Tamil Nadu');
    assert.equal(urls[0].searchParams.has('filters[commodity]'), false);
    assert.equal(calls, 2);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('latest price lookup supplements the sparse daily feed with dated historical reports', async () => {
  const previousFetch = globalThis.fetch;
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const cache = new Map<string, string>();
  const urls: URL[] = [];
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => cache.get(key) || null,
      setItem: (key: string, value: string) => { cache.set(key, value); },
    },
  });
  globalThis.fetch = async (input) => {
    const url = new URL(String(input), 'http://localhost');
    urls.push(url);
    if (url.pathname.endsWith('9ef84268-d588-465a-a308-a864a43d0070')) {
      return Response.json(url.searchParams.get('filters[state]') === 'Andhra Pradesh'
        ? {
          total: 1,
          records: [{
            ...record({ state: 'Andhra Pradesh', district: 'Prakasam', arrival_date: '23/12/2026', modal_price: '2800' }),
          }],
        }
        : { total: 0, records: [] });
    }

    const state = url.searchParams.get('filters[State]');
    if (state === 'Andhra Pradesh') {
      return Response.json({
        total: 2,
        records: [
          {
            State: 'Andhra Pradesh',
            District: 'Prakasam',
            Market: 'Koyambedu',
            Commodity: 'Rice',
            Variety: 'B P T',
            Grade: 'FAQ',
            Arrival_Date: '22/12/2026',
            Min_Price: '2500',
            Modal_Price: '2600',
            Max_Price: '2700',
          },
          {
            State: 'Andhra Pradesh',
            District: 'Guntur',
            Market: 'Guntur APMC',
            Commodity: 'Rice',
            Variety: 'B P T',
            Grade: 'FAQ',
            Arrival_Date: '22/12/2026',
            Min_Price: '2400',
            Modal_Price: '2500',
            Max_Price: '2600',
          },
        ],
      });
    }
    return Response.json({
      total: 1,
      records: [{
        State: 'Tamil Nadu',
        District: 'Madurai',
        Market: 'Madurai RM',
        Commodity: 'Rice',
        Variety: 'B P T',
        Grade: 'FAQ',
        Arrival_Date: '22/12/2026',
        Min_Price: '2500',
        Modal_Price: '2600',
        Max_Price: '2700',
      }],
    });
  };

  try {
    const andhra = await fetchLatestMandiPrices('Rice', { state: 'Andhra Pradesh' });
    assert.equal(andhra.source, 'combined');
    assert.deepEqual(andhra.records.map((item) => [item.district, item.arrivalDate, item.modalPrice]), [
      ['Prakasam', '23/12/2026', 2800],
      ['Guntur', '22/12/2026', 2500],
    ]);

    const tamilNadu = await fetchLatestMandiPrices('Rice', { state: 'Tamil Nadu' });
    assert.equal(tamilNadu.source, 'history');
    assert.deepEqual(tamilNadu.records.map((item) => [item.district, item.arrivalDate, item.modalPrice]), [
      ['Madurai', '22/12/2026', 2600],
    ]);
    const historyQueries = urls.filter((url) => url.pathname.endsWith('35985678-0d79-46b4-9ed6-6f13308a1d24'));
    assert.equal(historyQueries.every((url) => url.searchParams.get('limit') === '500'), true);
    assert.equal(historyQueries.every((url) => url.searchParams.get('sort[Arrival_Date]') === 'desc'), true);
    assert.equal(historyQueries[1].searchParams.get('filters[State]'), 'Tamil Nadu');
    assert.equal(historyQueries[1].searchParams.get('filters[Commodity]'), 'Rice');
  } finally {
    globalThis.fetch = previousFetch;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('history lookup maps the cucumber spelling and retries transient gateway errors', async () => {
  const previousFetch = globalThis.fetch;
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const urls: URL[] = [];
  let calls = 0;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => null, setItem: () => undefined },
  });
  globalThis.fetch = async (input) => {
    urls.push(new URL(String(input), 'http://localhost'));
    calls += 1;
    if (calls === 1) return Response.json({ error: 'temporary gateway error' }, { status: 502 });
    return Response.json({
      total: 1,
      records: [{
        State: 'Tamil Nadu',
        District: 'Coimbatore',
        Market: 'Vadavalli(Uzhavar Sandhai )',
        Commodity: 'Cucumbar(Kheera)',
        Variety: 'Cucumbar',
        Grade: 'Local',
        Arrival_Date: '22/12/2026',
        Min_Price: '3000',
        Modal_Price: '3200',
        Max_Price: '3400',
      }],
    });
  };

  try {
    const result = await fetchMandiHistory('Cucumber(Kheera)', {
      state: 'Tamil Nadu',
      district: 'Coimbatore',
    });
    assert.equal(calls, 2);
    assert.equal(urls[0].searchParams.get('filters[Commodity]'), 'Cucumbar(Kheera)');
    assert.equal(result.records.length, 1);
    assert.equal(result.records[0].modalPrice, 3200);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('Data.gov.in no-query responses fail instead of caching an empty result', async () => {
  const previousFetch = globalThis.fetch;
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  let cacheWrites = 0;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => null, setItem: () => { cacheWrites += 1; } },
  });
  globalThis.fetch = async () => Response.json({
    message: 'No query was recieved.',
    total: 0,
    records: [],
  });

  try {
    await assert.rejects(fetchMandiPrices('Rice'), /Data.gov.in rejected the daily query/);
    assert.equal(cacheWrites, 0);
  } finally {
    globalThis.fetch = previousFetch;
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('API failures propagate instead of returning success-shaped fallback data', async () => {
  await assert.rejects(
    fetchAllPages(async () => {
      throw new Error('Data.gov.in unavailable');
    }),
    /Data.gov.in unavailable/
  );
});
