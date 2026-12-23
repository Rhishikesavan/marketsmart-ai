export interface MarketFilters {
  state?: string;
  district?: string;
  market?: string;
  variety?: string;
  grade?: string;
}

export interface GovernmentPrice {
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string;
  grade: string;
  arrivalDate: string;
  minPrice: number | null;
  modalPrice: number;
  maxPrice: number | null;
  invalidRange: boolean;
}

export interface PriceSummary {
  average: number | null;
  highest: number | null;
  lowest: number | null;
  differencePercent: number | null;
  marketCount: number;
  dates: string[];
  validRecordCount: number;
}

export interface MonthlyAverage {
  month: string;
  average: number;
  daysOfData: number;
}

export type PriceQuantityUnit = 'Quintal' | 'Kg';

export interface ApiPage<T> {
  records: T[];
  total: number;
}

const text = (value: unknown): string =>
  typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';

export const parsePositivePrice = (value: unknown): number | null => {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const parsed = typeof value === 'number' ? value : Number(value.replace(/,/g, '').trim());
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

export const pricePerKg = (pricePerQuintal: number | null): number | null =>
  pricePerQuintal === null ? null : pricePerQuintal / 100;

export const calculateStockValue = (
  pricePerQuintal: number,
  quantity: number,
  unit: PriceQuantityUnit
): number => {
  if (!Number.isFinite(pricePerQuintal) || pricePerQuintal <= 0) {
    throw new Error('Price per quintal must be a positive number');
  }
  if (!Number.isFinite(quantity) || quantity <= 0) {
    throw new Error('Quantity must be a positive number');
  }
  return pricePerQuintal * (unit === 'Kg' ? quantity / 100 : quantity);
};

const normalizeRecord = (record: Record<string, unknown>, upperCase: boolean): GovernmentPrice | null => {
  const field = (name: string) => record[upperCase
    ? name.split('_').map((part) => part[0].toUpperCase() + part.slice(1)).join('_')
    : name];
  const modalPrice = parsePositivePrice(field('modal_price'));
  if (modalPrice === null) return null;

  const minPrice = parsePositivePrice(field('min_price'));
  const maxPrice = parsePositivePrice(field('max_price'));

  return {
    state: text(field('state')),
    district: text(field('district')),
    market: text(field('market')),
    commodity: text(field('commodity')),
    variety: text(field('variety')),
    grade: text(field('grade')),
    arrivalDate: text(field('arrival_date')),
    minPrice,
    modalPrice,
    maxPrice,
    invalidRange: minPrice === null || maxPrice === null || minPrice > modalPrice || modalPrice > maxPrice,
  };
};

export const parseDailyRecord = (record: Record<string, unknown>): GovernmentPrice | null =>
  normalizeRecord(record, false);

export const parseHistoryRecord = (record: Record<string, unknown>): GovernmentPrice | null =>
  normalizeRecord(record, true);

const exactValue = (value: string): string => value.trim().toLocaleLowerCase('en-IN');
const normalizeCommodity = (value: string): string =>
  exactValue(value).replace(/\s*\(\s*/g, '(').replace(/\s*\)/g, ')');
const canonicalCommodity = (value: string): string => {
  const normalized = normalizeCommodity(value);
  return normalized === 'cucumber(kheera)' || normalized === 'cucumbar(kheera)'
    ? 'cucumbar(kheera)'
    : normalized;
};

export const historyCommodityName = (commodity: string): string => {
  const normalized = normalizeCommodity(commodity);
  if (normalized === 'cucumber' || normalized === 'cucumber(kheera)' || normalized === 'cucumbar(kheera)') {
    return 'Cucumbar(Kheera)';
  }
  return commodity.trim().toLocaleLowerCase('en-IN')
    .replace(/(^|[\s(/-])([a-z])/g, (_match, separator: string, letter: string) => `${separator}${letter.toLocaleUpperCase('en-IN')}`);
};

export const filterExactRecords = (
  records: GovernmentPrice[],
  commodity: string | undefined,
  filters: MarketFilters = {}
): GovernmentPrice[] => records.filter((record) =>
  (!commodity || canonicalCommodity(record.commodity) === canonicalCommodity(commodity)) &&
  (!filters.state || exactValue(record.state) === exactValue(filters.state)) &&
  (!filters.district || exactValue(record.district) === exactValue(filters.district)) &&
  (!filters.market || exactValue(record.market) === exactValue(filters.market)) &&
  (!filters.variety || exactValue(record.variety) === exactValue(filters.variety)) &&
  (!filters.grade || exactValue(record.grade) === exactValue(filters.grade))
);

export const latestPerMarket = (records: GovernmentPrice[]): GovernmentPrice[] => {
  const latest = new Map<string, GovernmentPrice>();
  for (const record of records) {
    const key = [
      record.state,
      record.district,
      record.market,
      record.commodity,
      record.variety,
      record.grade,
    ].map(exactValue).join('|');
    const previous = latest.get(key);
    if (!previous || compareArrivalDates(record.arrivalDate, previous.arrivalDate) > 0) {
      latest.set(key, record);
    }
  }
  return [...latest.values()];
};

const parseArrivalDate = (value: string): number | null => {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, dayText, monthText, yearText] = match;
  const date = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)));
  if (
    date.getUTCDate() !== Number(dayText) ||
    date.getUTCMonth() !== Number(monthText) - 1 ||
    date.getUTCFullYear() !== Number(yearText)
  ) return null;
  return date.getTime();
};

const compareArrivalDates = (a: string, b: string): number => {
  const dateA = parseArrivalDate(a);
  const dateB = parseArrivalDate(b);
  if (dateA === null) return dateB === null ? 0 : -1;
  if (dateB === null) return 1;
  return dateA - dateB;
};

export const calculatePriceSummary = (records: GovernmentPrice[]): PriceSummary => {
  const valid = records.filter((record) => !record.invalidRange);
  if (valid.length === 0) {
    return {
      average: null,
      highest: null,
      lowest: null,
      differencePercent: null,
      marketCount: 0,
      dates: [],
      validRecordCount: 0,
    };
  }

  const prices = valid.map((record) => record.modalPrice);
  const average = prices.reduce((sum, price) => sum + price, 0) / prices.length;
  const highest = Math.max(...prices);
  const lowest = Math.min(...prices);

  return {
    average,
    highest,
    lowest,
    differencePercent: valid.length > 1 && average > 0 ? ((highest - lowest) / average) * 100 : null,
    marketCount: new Set(valid.map((record) => [record.state, record.district, record.market].map(exactValue).join('|'))).size,
    dates: [...new Set(valid.map((record) => record.arrivalDate))].sort((a, b) => compareArrivalDates(a, b)),
    validRecordCount: valid.length,
  };
};

export const deviationFromAverage = (price: number, summary: PriceSummary): number | null =>
  summary.average !== null && summary.validRecordCount > 1 && summary.average > 0
    ? ((price - summary.average) / summary.average) * 100
    : null;

export const calculateMonthlyAverages = (records: GovernmentPrice[]): MonthlyAverage[] => {
  const months = new Map<string, { total: number; count: number; days: Set<string> }>();
  for (const record of records) {
    if (record.invalidRange) continue;
    const timestamp = parseArrivalDate(record.arrivalDate);
    if (timestamp === null) continue;
    const date = new Date(timestamp);
    const month = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    const entry = months.get(month) || { total: 0, count: 0, days: new Set<string>() };
    entry.total += record.modalPrice;
    entry.count += 1;
    entry.days.add(record.arrivalDate);
    months.set(month, entry);
  }

  return [...months.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, entry]) => ({
      month,
      average: entry.total / entry.count,
      daysOfData: entry.days.size,
    }));
};

export const fetchAllPages = async <T>(
  loadPage: (offset: number, limit: number) => Promise<ApiPage<T>>,
  limit = 500
): Promise<T[]> => {
  if (!Number.isInteger(limit) || limit <= 0) throw new Error('Page limit must be a positive integer');

  const records: T[] = [];
  let total: number | null = null;
  while (total === null || records.length < total) {
    const page = await loadPage(records.length, limit);
    if (!Array.isArray(page.records) || !Number.isFinite(page.total) || page.total < 0) {
      throw new Error('Data.gov.in returned an invalid paginated response');
    }
    total = page.total;
    records.push(...page.records);
    if (records.length >= total) break;
    if (page.records.length === 0) {
      throw new Error('Data.gov.in returned an empty page before its declared total');
    }
  }
  return records;
};
