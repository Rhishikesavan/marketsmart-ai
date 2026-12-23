import {
  filterExactRecords,
  fetchAllPages,
  historyCommodityName,
  latestPerMarket,
  parseDailyRecord,
  parseHistoryRecord,
} from './marketData.ts';
import type { ApiPage, GovernmentPrice, MarketFilters } from './marketData.ts';

const DAILY_RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
const HISTORY_RESOURCE_ID = '35985678-0d79-46b4-9ed6-6f13308a1d24';
const CACHE_TTL = 30 * 60 * 1000;
const PAGE_SIZE = 500;
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_RATE_LIMIT_RETRIES = 3;
const MAX_TRANSIENT_RETRIES = 2;

export interface MarketDataResult {
  records: GovernmentPrice[];
  cache: 'live' | 'cached' | 'stale';
  source: 'daily' | 'history' | 'combined';
  error?: string;
}

interface CachedResult {
  records: GovernmentPrice[];
  fetchedAt: number;
}

type Resource = 'daily' | 'history' | 'latest-history';

const cacheKey = (resource: Resource, commodity: string | undefined, filters: MarketFilters): string =>
  `government_prices_v2_${resource}_${JSON.stringify({ commodity, filters })}`;

const readCache = (key: string): CachedResult | null => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw) as CachedResult;
    if (!Array.isArray(value.records) || !Number.isFinite(value.fetchedAt)) return null;
    return value;
  } catch (error) {
    console.warn('Could not read cached government prices:', error);
    return null;
  }
};

const writeCache = (key: string, records: GovernmentPrice[]): void => {
  try {
    localStorage.setItem(key, JSON.stringify({ records, fetchedAt: Date.now() } satisfies CachedResult));
  } catch (error) {
    console.warn('Could not cache government prices:', error);
  }
};

const apiFilterNames: Record<keyof MarketFilters, string> = {
  state: 'state',
  district: 'district',
  market: 'market',
  variety: 'variety',
  grade: 'grade',
};

const historyApiFilterNames: Record<keyof MarketFilters, string> = {
  state: 'State',
  district: 'District',
  market: 'Market',
  variety: 'Variety',
  grade: 'Grade',
};

const loadAllRecords = async (
  resource: Resource,
  resourceId: string,
  commodity: string | undefined,
  filters: MarketFilters,
  signal?: AbortSignal,
  latestOnly = false
): Promise<GovernmentPrice[]> => {
  const dataResource = resource === 'latest-history' ? 'history' : resource;
  if (dataResource === 'history' && !latestOnly && (!filters.state || !filters.district)) {
    throw new Error('Choose a state and district to query variety-wise price history.');
  }

  const fieldNames = dataResource === 'history' ? historyApiFilterNames : apiFilterNames;
  const entries = Object.entries({ commodity, ...filters })
    .filter(([, value]) => typeof value === 'string' && value.trim())
    .map(([key, value]) => [
      `filters[${key === 'commodity' ? (dataResource === 'history' ? 'Commodity' : 'commodity') : fieldNames[key as keyof MarketFilters]}]`,
      key === 'commodity' && dataResource === 'history'
        ? historyCommodityName(value as string)
        : value as string,
    ] as const);

  const loadPage = async (offset: number, limit: number): Promise<ApiPage<Record<string, unknown>>> => {
    const query = new URLSearchParams();
    query.set('limit', String(limit));
    query.set('offset', String(offset));
    query.set('format', 'json');
    if (dataResource === 'history') query.set('sort[Arrival_Date]', 'desc');
    for (const [key, value] of entries) query.set(key, value);

    let response: Response | undefined;
    let attempt = 0;
    while (true) {
      const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
      const requestSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
      try {
        response = await fetch(`/api/data-gov/${resourceId}?${query.toString()}`, { signal: requestSignal });
      } catch (error) {
        if (signal?.aborted || attempt >= MAX_TRANSIENT_RETRIES) throw error;
        await new Promise((resolve) => setTimeout(resolve, 500 * (2 ** attempt)));
        attempt += 1;
        continue;
      }

      const rateLimited = response.status === 429;
      const transientFailure = response.status >= 500 && response.status <= 599;
      if ((!rateLimited && !transientFailure) ||
        (rateLimited && attempt >= MAX_RATE_LIMIT_RETRIES) ||
        (transientFailure && attempt >= MAX_TRANSIENT_RETRIES)) break;

      const retryAfter = response.headers.get('Retry-After');
      const retrySeconds = retryAfter === null ? Number.NaN : Number(retryAfter);
      const retryDate = retryAfter === null ? Number.NaN : Date.parse(retryAfter);
      const delayMs = rateLimited && Number.isFinite(retrySeconds)
        ? Math.max(1000, Math.min(retrySeconds * 1000, 30_000))
        : rateLimited && Number.isFinite(retryDate)
          ? Math.max(1000, Math.min(retryDate - Date.now(), 30_000))
          : rateLimited
            ? Math.min(1000 * (2 ** attempt), 8000)
            : 500 * (2 ** attempt);
      await response.body?.cancel();
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      attempt += 1;
    }

    if (!response) throw new Error(`Data.gov.in ${dataResource} request did not return a response`);
    if (!response.ok) {
      const message = await response.text();
      throw new Error(`Data.gov.in ${dataResource} request failed (${response.status}): ${message}`);
    }

    const data = await response.json() as { records?: unknown; total?: unknown; message?: unknown };
    const total = Number(data.total);
    if (typeof data.message === 'string' && /no query was rec/i.test(data.message)) {
      throw new Error(`Data.gov.in rejected the ${dataResource} query: ${data.message}`);
    }
    if (!Array.isArray(data.records) || !Number.isFinite(total) || total < 0) {
      throw new Error(`Data.gov.in returned an invalid ${dataResource} response`);
    }
    return { records: data.records as Record<string, unknown>[], total };
  };
  let rawRecords: Record<string, unknown>[];
  if (latestOnly) {
    const firstPage = await loadPage(0, PAGE_SIZE);
    if (firstPage.records.length === 0 && firstPage.total > 0) {
      throw new Error('Data.gov.in returned an empty history page before its declared total');
    }
    rawRecords = firstPage.records;
  } else {
    rawRecords = await fetchAllPages(loadPage, PAGE_SIZE);
  }

  const parser = dataResource === 'history' ? parseHistoryRecord : parseDailyRecord;
  return filterExactRecords(
    rawRecords.map((record) => parser(record)).filter((record): record is GovernmentPrice => record !== null),
    commodity,
    filters
  );
};

const loadWithCache = async (
  resource: Resource,
  resourceId: string,
  commodity: string | undefined,
  filters: MarketFilters,
  signal?: AbortSignal
): Promise<MarketDataResult> => {
  const key = cacheKey(resource, commodity, filters);
  const cached = readCache(key);
  if (cached && Date.now() - cached.fetchedAt < CACHE_TTL) {
    return { records: cached.records, cache: 'cached', source: resource === 'daily' ? 'daily' : 'history' };
  }

  try {
    const records = await loadAllRecords(
      resource,
      resourceId,
      commodity,
      filters,
      signal,
      resource === 'latest-history'
    );
    writeCache(key, records);
    return { records, cache: 'live', source: resource === 'daily' ? 'daily' : 'history' };
  } catch (error) {
    if (signal?.aborted) throw error;
    if (cached) {
      const message = error instanceof Error ? error.message : 'Unknown Data.gov.in error';
      console.error(`Using dated cached government ${resource} records after API failure:`, error);
      return {
        records: cached.records,
        cache: 'stale',
        source: resource === 'daily' ? 'daily' : 'history',
        error: message,
      };
    }
    console.error(`Data.gov.in ${resource} request failed:`, error);
    throw error;
  }
};

export const fetchMandiPrices = (
  commodity: string | undefined,
  filters: MarketFilters = {},
  signal?: AbortSignal
): Promise<MarketDataResult> =>
  loadWithCache('daily', DAILY_RESOURCE_ID, commodity, filters, signal);

export const fetchLatestMandiPrices = async (
  commodity: string | undefined,
  filters: MarketFilters = {},
  signal?: AbortSignal
): Promise<MarketDataResult> => {
  const [dailyResult, historyResult] = await Promise.allSettled([
    fetchMandiPrices(commodity, filters, signal),
    loadWithCache('latest-history', HISTORY_RESOURCE_ID, commodity, filters, signal),
  ]);
  if (dailyResult.status === 'rejected' && historyResult.status === 'rejected') {
    const dailyError = dailyResult.reason instanceof Error ? dailyResult.reason.message : 'Daily price request failed';
    const historyError = historyResult.reason instanceof Error ? historyResult.reason.message : 'Historical price request failed';
    throw new Error(`${dailyError}; ${historyError}`);
  }

  const daily = dailyResult.status === 'fulfilled' ? dailyResult.value : null;
  const history = historyResult.status === 'fulfilled' ? historyResult.value : null;
  const dailyRecords = daily?.records ?? [];
  const historyRecords = history?.records ?? [];
  const cacheStates = [daily?.cache, history?.cache].filter(
    (cache): cache is NonNullable<typeof cache> => cache !== undefined
  );
  const cache = cacheStates.includes('live')
    ? 'live'
    : cacheStates.includes('stale')
      ? 'stale'
      : 'cached';
  const source = dailyRecords.length > 0 && historyRecords.length > 0
    ? 'combined'
    : historyRecords.length > 0
      ? 'history'
      : 'daily';
  const errors = [
    dailyResult.status === 'rejected'
      ? dailyResult.reason instanceof Error ? `Daily prices: ${dailyResult.reason.message}` : 'Daily prices could not be loaded'
      : daily?.error,
    historyResult.status === 'rejected'
      ? historyResult.reason instanceof Error ? `Historical fallback: ${historyResult.reason.message}` : 'Historical fallback could not be loaded'
      : history?.error,
  ].filter((message): message is string => Boolean(message));

  return {
    records: latestPerMarket([...dailyRecords, ...historyRecords]),
    cache,
    source,
    ...(errors.length > 0 ? { error: errors.join('; ') } : {}),
  };
};

export const fetchMandiHistory = (
  commodity: string,
  filters: MarketFilters,
  signal?: AbortSignal
): Promise<MarketDataResult> =>
  loadWithCache('history', HISTORY_RESOURCE_ID, commodity, filters, signal);
