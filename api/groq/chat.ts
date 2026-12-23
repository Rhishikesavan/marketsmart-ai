export const config = {
  runtime: 'edge',
};

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatIntent {
  intent: 'price_lookup' | 'negotiation_advice' | 'general';
  commodity: string;
  state: string;
  districts: string[];
}

interface ChatLocation {
  state: string;
  district?: string;
}

interface ChatMarketRecord {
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
  source: 'daily' | 'history';
}

const DAILY_RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
const HISTORY_RESOURCE_ID = '35985678-0d79-46b4-9ed6-6f13308a1d24';
const MAX_MARKET_RECORDS = 20;
const DATA_PAGE_SIZE = 500;
const MAX_RATE_LIMIT_RETRIES = 3;
const parseChatRecord = (value: unknown, historical = false): ChatMarketRecord | null => {
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Record<string, unknown>;
  const field = (name: string): unknown => row[historical
    ? name.split('_').map((part) => part[0].toUpperCase() + part.slice(1)).join('_')
    : name];
  const text = (field: unknown): string =>
    typeof field === 'string' || typeof field === 'number' ? String(field).trim() : '';
  const price = (field: unknown): number | null => {
    if (typeof field !== 'number' && typeof field !== 'string') return null;
    const parsed = typeof field === 'number' ? field : Number(field.replace(/,/g, '').trim());
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  };
  const modalPrice = price(field('modal_price'));
  if (modalPrice === null) return null;
  return {
    state: text(field('state')),
    district: text(field('district')),
    market: text(field('market')),
    commodity: text(field('commodity')),
    variety: text(field('variety')),
    grade: text(field('grade')),
    arrivalDate: text(field('arrival_date')),
    minPrice: price(field('min_price')),
    modalPrice,
    maxPrice: price(field('max_price')),
    source: historical ? 'history' : 'daily',
  };
};
const arrivalTimestamp = (value: string): number => {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (!match) return -1;
  const [, dayText, monthText, yearText] = match;
  const date = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)));
  if (
    date.getUTCDate() !== Number(dayText) ||
    date.getUTCMonth() !== Number(monthText) - 1 ||
    date.getUTCFullYear() !== Number(yearText)
  ) return -1;
  return date.getTime();
};
const normalized = (value: string): string => value.trim().toLocaleLowerCase('en-IN').replace(/\s+/g, ' ');
const normalizedCommodity = (value: string): string => {
  const commodity = normalized(value).replace(/\s*\(\s*/g, '(').replace(/\s*\)/g, ')');
  return commodity === 'cucumbar(kheera)' ? 'cucumber(kheera)' : commodity;
};
const historyCommodityName = (value: string): string => {
  const commodity = normalizedCommodity(value);
  if (commodity === 'cucumber' || commodity === 'cucumber(kheera)') return 'Cucumbar(Kheera)';
  return value.trim().toLocaleLowerCase('en-IN')
    .replace(/(^|[\s(/-])([a-z])/g, (_match, separator: string, letter: string) => `${separator}${letter.toLocaleUpperCase('en-IN')}`);
};
const matchesCommodity = (requested: string, actual: string): boolean => {
  const requestedName = normalizedCommodity(requested);
  const actualName = normalizedCommodity(actual);
  return actualName === requestedName ||
    actualName.startsWith(`${requestedName}(`) ||
    actualName.startsWith(`${requestedName}-`) ||
    actualName.startsWith(`${requestedName} -`);
};

const jsonResponse = (
  body: Record<string, unknown>,
  status = 200,
  headers: Record<string, string> = {}
): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });

const toPlainText = (value: string): string => value
  .split(/\r?\n/)
  .map((line) => {
    const trimmed = line.trim();
    if (/^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(trimmed)) return '';
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      return `- ${trimmed.slice(1, -1).split('|').map((cell) => cell.trim()).join(' — ')}`;
    }
    return line
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/__(.*?)__/g, '$1')
      .replace(/^#{1,6}\s*/, '')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1');
  })
  .join('\n')
  .trim();

const parseMessages = (value: unknown): ChatMessage[] | null => {
  if (!Array.isArray(value) || value.length === 0 || value.length > 20) return null;

  const messages: ChatMessage[] = [];
  let totalLength = 0;
  for (const item of value) {
    if (
      typeof item !== 'object' ||
      item === null ||
      !('role' in item) ||
      !('content' in item) ||
      (item.role !== 'user' && item.role !== 'assistant') ||
      typeof item.content !== 'string' ||
      !item.content.trim() ||
      item.content.length > 4000
    ) return null;

    totalLength += item.content.length;
    if (totalLength > 16_000) return null;
    messages.push({ role: item.role, content: item.content.trim() });
  }

  if (messages[messages.length - 1].role !== 'user') return null;
  return messages;
};

const parseChatLocation = (value: unknown): ChatLocation | null => {
  if (value === undefined || value === null) return null;
  if (
    typeof value !== 'object' ||
    !('state' in value) ||
    typeof value.state !== 'string' ||
    !value.state.trim() ||
    value.state.length > 120 ||
    ('district' in value && typeof value.district !== 'string') ||
    ('district' in value && typeof value.district === 'string' && value.district.length > 120)
  ) return null;
  return {
    state: value.state.trim(),
    ...('district' in value && typeof value.district === 'string' && value.district.trim()
      ? { district: value.district.trim() }
      : {}),
  };
};

const parseChatIntent = (value: unknown): ChatIntent | null => {
  if (typeof value !== 'string') return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('intent' in parsed) ||
      (parsed.intent !== 'price_lookup' && parsed.intent !== 'negotiation_advice' && parsed.intent !== 'general') ||
      !('commodity' in parsed) ||
      typeof parsed.commodity !== 'string' ||
      !('state' in parsed) ||
      typeof parsed.state !== 'string' ||
      !('districts' in parsed) ||
      !Array.isArray(parsed.districts) ||
      parsed.districts.length > 5 ||
      parsed.districts.some((district) => typeof district !== 'string' || district.length > 120) ||
      parsed.commodity.length > 120 ||
      parsed.state.length > 120
    ) return null;

    return {
      intent: parsed.intent,
      commodity: parsed.commodity.trim(),
      state: parsed.state.trim(),
      districts: parsed.districts.map((district) => district.trim()).filter(Boolean),
    };
  } catch {
    return null;
  }
};

const isNegotiationFollowUp = (message: string): boolean =>
  /\b(sweet[\s-]*spot|(?:final|fair|best|ideal|target) price|what price should i (?:finali[sz]e|ask|quote|accept)|for what price should i|what should i (?:finali[sz]e|ask|quote|accept))\b/i.test(message);

const INDIAN_CHAT_STATES = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chandigarh',
  'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jammu and Kashmir', 'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand',
  'West Bengal',
];

const inferIntentFromMessage = (messages: ChatMessage[], location: ChatLocation | null): ChatIntent => {
  const message = messages[messages.length - 1].content;
  const priceQuestion = /\b(price|prices|rate|rates|bhav|mandi)\b/i.test(message);
  const negotiationQuestion = /\b(negotiate|negotiation|sweet[\s-]*spot|fair price|target price)\b/i.test(message);
  const intent: ChatIntent['intent'] = priceQuestion
    ? negotiationQuestion ? 'negotiation_advice' : 'price_lookup'
    : 'general';
  const commodityMatch = [
    /\b(?:price|rate|bhav)\s+(?:of|for)\s+([a-z][a-z0-9() /-]*?)(?=\s+(?:in|at|from|near)\b|[?!.]|$)/i,
    /^(?:what(?:'s| is| are)?\s+)?(?:the\s+)?([a-z][a-z0-9() /-]*?)\s+(?:mandi\s+)?(?:prices?|rates?|bhav)\b/i,
  ].map((pattern) => pattern.exec(message)?.[1]).find(Boolean);
  const commodity = commodityMatch
    ? historyCommodityName(commodityMatch.trim().replace(/^(?:the|a|an)\s+/i, ''))
    : '';
  const explicitState = INDIAN_CHAT_STATES.find((state) =>
    message.toLocaleLowerCase('en-IN').includes(state.toLocaleLowerCase('en-IN'))
  );
  const state = explicitState || location?.state || '';
  const stateStart = explicitState
    ? message.toLocaleLowerCase('en-IN').lastIndexOf(explicitState.toLocaleLowerCase('en-IN'))
    : message.length;
  const locationText = message.slice(0, stateStart);
  const districtMatch = /\b(?:in|at|near|from)\s+([^?!.,]+(?:\s+(?:and|&)\s+[^?!.,]+)*)\s*[,;]?\s*$/i.exec(locationText);
  const districts = districtMatch?.[1]
    .split(/\s+(?:and|&)\s+/i)
    .map((district) => district.trim().replace(/^(?:the\s+)?/i, '').replace(/\s+(?:district|mandi)$/i, ''))
    .filter(Boolean) ?? [];
  if (districts.length === 0 && location?.district &&
    (!explicitState || normalized(explicitState) === normalized(location.state))) {
    districts.push(location.district);
  }
  return { intent, commodity, state, districts };
};

const previousOfficialPriceContext = (messages: ChatMessage[]): Pick<ChatIntent, 'commodity' | 'state' | 'districts'> | null => {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role !== 'assistant' || !message.content.includes('Official Data.gov.in prices')) continue;
    const row = /^\s*-\s*([^|\r\n]+)\s*\|\s*([^,\r\n|]+),\s*([^|\r\n]+?)\s*\|[^|\r\n]*\|\s*\d{1,2}\/\d{1,2}\/\d{4}\s*\|/m.exec(message.content);
    if (!row) return null;
    const [, commodity, district, state] = row;
    return {
      commodity: commodity.trim(),
      state: state.trim(),
      districts: [district.trim()],
    };
  }
  return null;
};

const requestGroq = async (apiKey: string, payload: Record<string, unknown>): Promise<Response> =>
  fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(30_000),
  });

const intentSystemPrompt = (location: ChatLocation | null): string => [
  'Classify the latest user message and extract its mandi context.',
  'Use intent "price_lookup" only when they ask for a current or recent official agricultural commodity/mandi price.',
  'Use intent "negotiation_advice" when they ask for a target, sweet spot, fair/final selling price, or how to negotiate an offer, including follow-ups to an earlier price discussion.',
  'Use intent "general" for other questions.',
  'For price lookups and negotiation advice, extract one commodity using its official Indian mandi name, plus the relevant Indian state and districts from the full conversation.',
  'Return districts as separate names, never combine them. Use an empty array when none are specified.',
  'Use official state spellings such as "Tamil Nadu". Use empty strings for missing fields. Do not invent a location or commodity.',
  'For short follow-ups such as "what is the sweet spot?" or "what price should I finalize?", resolve the crop and location from the earlier user messages, not from assumptions.',
  location
    ? `The selected default location is ${location.district ? `${location.district}, ` : ''}${location.state}. Use it when the price question omits a location, but prefer any different location explicitly stated in the user's question.`
    : '',
].filter(Boolean).join(' ');

const extractIntent = async (
  messages: ChatMessage[],
  apiKey: string,
  location: ChatLocation | null
): Promise<ChatIntent> => {
  const response = await requestGroq(apiKey, {
    model: 'openai/gpt-oss-20b',
    messages: [
      {
        role: 'system',
        content: intentSystemPrompt(location),
      },
      ...messages,
    ],
    tools: [{
      type: 'function',
      function: {
        name: 'extract_mandi_query',
        description: 'Classify the conversation and extract the commodity and Indian location for a mandi-price lookup.',
        parameters: {
          type: 'object',
          additionalProperties: false,
          properties: {
            intent: { type: 'string', enum: ['price_lookup', 'negotiation_advice', 'general'] },
            commodity: { type: 'string' },
            state: { type: 'string' },
            districts: { type: 'array', items: { type: 'string' } },
          },
          required: ['intent', 'commodity', 'state', 'districts'],
        },
      },
    }],
    tool_choice: { type: 'function', function: { name: 'extract_mandi_query' } },
    temperature: 0,
    max_tokens: 160,
  });

  const result = await response.json() as {
    choices?: Array<{ message?: { tool_calls?: Array<{ function?: { arguments?: unknown } }> } }>;
    error?: { message?: unknown };
  };
  if (!response.ok) {
    const message = typeof result.error?.message === 'string'
      ? result.error.message
      : 'The Groq chat service rejected the request';
    if (/tool choice is required|failed to parse tool call arguments|did not call a tool/i.test(message)) {
      console.warn('Groq tool-based query extraction failed; using safe message parsing:', message);
      return inferIntentFromMessage(messages, location);
    }
    console.error(`Groq query extraction failed (${response.status}): ${message}`);
    throw new Error(message);
  }

  const intent = parseChatIntent(result.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments);
  if (!intent) {
    console.warn('Groq returned no valid query tool call; using safe message parsing.');
    return inferIntentFromMessage(messages, location);
  }
  return intent;
};

const fetchOfficialPrices = async (
  commodity: string,
  state: string,
  districts: string[],
  apiKey: string
): Promise<ChatMarketRecord[]> => {
  const rawRecords: unknown[] = [];
  let total: number | null = null;
  while (total === null || rawRecords.length < total) {
    const url = new URL(`https://api.data.gov.in/resource/${DAILY_RESOURCE_ID}`);
    url.searchParams.set('limit', String(DATA_PAGE_SIZE));
    url.searchParams.set('offset', String(rawRecords.length));
    url.searchParams.set('format', 'json');
    url.searchParams.set('filters[state]', state);
    if (districts.length === 1) url.searchParams.set('filters[district]', districts[0]);
    url.searchParams.set('api-key', apiKey);

    let response: Response | undefined;
    for (let attempt = 0; attempt <= MAX_RATE_LIMIT_RETRIES; attempt += 1) {
      response = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(20_000),
      });
      if (response.status !== 429 || attempt === MAX_RATE_LIMIT_RETRIES) break;
      await response.body?.cancel();
      await new Promise((resolve) => setTimeout(resolve, 1000 * (2 ** attempt)));
    }

    if (!response) throw new Error('Data.gov.in mandi lookup did not return a response.');
    if (!response.ok) {
      const status = response.status;
      await response.body?.cancel();
      console.error(`Data.gov.in mandi lookup failed (${status})`);
      throw new Error(`Could not load official mandi prices from Data.gov.in (${status}). Please try again.`);
    }

    const data = await response.json() as { records?: unknown; total?: unknown; message?: unknown };
    const pageTotal = Number(data.total);
    if (typeof data.message === 'string' && /no query was rec/i.test(data.message)) {
      throw new Error(`Data.gov.in rejected the mandi query: ${data.message}`);
    }
    if (!Array.isArray(data.records) || !Number.isFinite(pageTotal) || pageTotal < 0) {
      throw new Error('Data.gov.in returned an invalid mandi price response.');
    }
    if (total !== null && total !== pageTotal) {
      throw new Error('Data.gov.in returned inconsistent totals while paging mandi prices.');
    }
    total = pageTotal;
    rawRecords.push(...data.records);
    if (rawRecords.length >= total) break;
    if (data.records.length === 0) {
      throw new Error('Data.gov.in returned an empty page before all mandi prices were loaded.');
    }
  }

  const selectedDistricts = districts.map(normalized);
  const latestByMarket = new Map<string, ChatMarketRecord>();
  for (const rawRecord of rawRecords) {
    const record = parseChatRecord(rawRecord);
    if (!record || !matchesCommodity(commodity, record.commodity) || normalized(record.state) !== normalized(state)) continue;
    if (selectedDistricts.length > 0 && !selectedDistricts.includes(normalized(record.district))) continue;
    const key = [
      record.state,
      record.district,
      record.market,
      record.commodity,
      record.variety,
      record.grade,
    ].map(normalized).join('|');
    const previous = latestByMarket.get(key);
    if (!previous || arrivalTimestamp(record.arrivalDate) > arrivalTimestamp(previous.arrivalDate)) {
      latestByMarket.set(key, record);
    }
  }
  return [...latestByMarket.values()]
    .slice(0, MAX_MARKET_RECORDS);
};

const fetchOfficialHistoryPrices = async (
  commodity: string,
  state: string,
  districts: string[],
  apiKey: string
): Promise<ChatMarketRecord[]> => {
  const districtFilters: Array<string | undefined> = districts.length > 0 ? districts : [undefined];
  const pages = await Promise.all(districtFilters.map(async (district) => {
    const url = new URL(`https://api.data.gov.in/resource/${HISTORY_RESOURCE_ID}`);
    url.searchParams.set('limit', String(DATA_PAGE_SIZE));
    url.searchParams.set('offset', '0');
    url.searchParams.set('format', 'json');
    url.searchParams.set('sort[Arrival_Date]', 'desc');
    url.searchParams.set('filters[Commodity]', historyCommodityName(commodity));
    url.searchParams.set('filters[State]', state);
    if (district) url.searchParams.set('filters[District]', district);
    url.searchParams.set('api-key', apiKey);

    let response: Response | undefined;
    for (let attempt = 0; attempt <= MAX_RATE_LIMIT_RETRIES; attempt += 1) {
      response = await fetch(url.toString(), {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(20_000),
      });
      if (response.status !== 429 || attempt === MAX_RATE_LIMIT_RETRIES) break;
      await response.body?.cancel();
      await new Promise((resolve) => setTimeout(resolve, 1000 * (2 ** attempt)));
    }

    if (!response) throw new Error('Data.gov.in historical mandi lookup did not return a response.');
    if (!response.ok) {
      const status = response.status;
      await response.body?.cancel();
      console.error(`Data.gov.in historical mandi lookup failed (${status})`);
      throw new Error(`Could not load historical mandi prices from Data.gov.in (${status}).`);
    }

    const data = await response.json() as { records?: unknown; total?: unknown; message?: unknown };
    if (typeof data.message === 'string' && /no query was rec/i.test(data.message)) {
      throw new Error(`Data.gov.in rejected the historical mandi query: ${data.message}`);
    }
    if (!Array.isArray(data.records) || !Number.isFinite(Number(data.total)) || Number(data.total) < 0) {
      throw new Error('Data.gov.in returned an invalid historical mandi price response.');
    }
    return data.records;
  }));

  const selectedDistricts = districts.map(normalized);
  const latestByMarket = new Map<string, ChatMarketRecord>();
  for (const rawRecord of pages.flat()) {
    const record = parseChatRecord(rawRecord, true);
    if (!record || !matchesCommodity(commodity, record.commodity) || normalized(record.state) !== normalized(state)) continue;
    if (selectedDistricts.length > 0 && !selectedDistricts.includes(normalized(record.district))) continue;
    const key = [
      record.state,
      record.district,
      record.market,
      record.commodity,
      record.variety,
      record.grade,
    ].map(normalized).join('|');
    const previous = latestByMarket.get(key);
    if (!previous || arrivalTimestamp(record.arrivalDate) > arrivalTimestamp(previous.arrivalDate)) {
      latestByMarket.set(key, record);
    }
  }
  return [...latestByMarket.values()]
    .sort((a, b) => arrivalTimestamp(b.arrivalDate) - arrivalTimestamp(a.arrivalDate))
    .slice(0, MAX_MARKET_RECORDS);
};

const mergeOfficialPrices = (...groups: ChatMarketRecord[][]): ChatMarketRecord[] => {
  const latestByMarket = new Map<string, ChatMarketRecord>();
  for (const record of groups.flat()) {
    const key = [
      record.state,
      record.district,
      record.market,
      record.commodity,
      record.variety,
      record.grade,
    ].map(normalized).join('|');
    const previous = latestByMarket.get(key);
    if (!previous || arrivalTimestamp(record.arrivalDate) > arrivalTimestamp(previous.arrivalDate)) {
      latestByMarket.set(key, record);
    }
  }
  return [...latestByMarket.values()]
    .sort((a, b) => arrivalTimestamp(b.arrivalDate) - arrivalTimestamp(a.arrivalDate))
    .slice(0, MAX_MARKET_RECORDS);
};

const fetchLatestOfficialPrices = async (
  commodity: string,
  state: string,
  districts: string[],
  apiKey: string
): Promise<{ records: ChatMarketRecord[]; historyError?: string }> => {
  const dailyRecords = await fetchOfficialPrices(commodity, state, districts, apiKey);
  try {
    const historyRecords = await fetchOfficialHistoryPrices(commodity, state, districts, apiKey);
    return { records: mergeOfficialPrices(dailyRecords, historyRecords) };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Historical price lookup failed';
    console.error('Could not supplement daily mandi prices with official history:', error);
    return { records: dailyRecords, historyError: message };
  }
};

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, { Allow: 'POST' });
  }

  try {
    const bodyText = await request.text();
    if (bodyText.length > 32_000) {
      return jsonResponse({ error: 'Request is too large' }, 413);
    }

    let body: unknown;
    try {
      body = JSON.parse(bodyText);
    } catch {
      return jsonResponse({ error: 'Request body must be valid JSON' }, 400);
    }
    if (typeof body !== 'object' || body === null || !('messages' in body)) {
      return jsonResponse({ error: 'Request must include chat messages' }, 400);
    }

    const messages = parseMessages(body.messages);
    if (!messages) {
      return jsonResponse({ error: 'Provide up to 20 valid chat messages, ending with a user message' }, 400);
    }
    const locationValue = 'location' in body ? body.location : undefined;
    const selectedLocation = parseChatLocation(locationValue);
    if (locationValue !== undefined && locationValue !== null && !selectedLocation) {
      return jsonResponse({ error: 'Selected chat location must include a valid state and optional district' }, 400);
    }

    const groqApiKey = process.env.GROQ_API_KEY;
    if (!groqApiKey) {
      return jsonResponse({ error: 'Groq API key is not configured on the server' }, 503);
    }

    const priorPriceContext = previousOfficialPriceContext(messages.slice(0, -1));
    const intent: ChatIntent = isNegotiationFollowUp(messages[messages.length - 1].content) && priorPriceContext
      ? { intent: 'negotiation_advice', ...priorPriceContext }
      : await extractIntent(messages, groqApiKey, selectedLocation);
    if (intent.intent === 'price_lookup' || intent.intent === 'negotiation_advice') {
      const extractedState = intent.state;
      if (!intent.state && selectedLocation) intent.state = selectedLocation.state;
      if (
        intent.districts.length === 0 &&
        selectedLocation?.district &&
        (!extractedState || normalized(extractedState) === normalized(selectedLocation.state))
      ) {
        intent.districts = [selectedLocation.district];
      }
    }
    if (intent.intent === 'price_lookup' || intent.intent === 'negotiation_advice') {
      if (!intent.commodity) {
        return jsonResponse({ reply: 'Which crop or commodity would you like the current mandi price for?' });
      }
      if (!intent.state) {
        return jsonResponse({ reply: `Which state should I check for ${intent.commodity}? You can also mention a district.` });
      }

      const dataGovApiKey = process.env.DATAGOV_API_KEY;
      if (!dataGovApiKey) {
        return jsonResponse({ error: 'Data.gov.in API key is not configured on the server' }, 503);
      }
      let latestPrices = await fetchLatestOfficialPrices(
        intent.commodity,
        intent.state,
        intent.districts,
        dataGovApiKey
      );
      let marketRecords = latestPrices.records;
      let reportedCommodity = intent.commodity;
      const fallbackNotices: string[] = [];
      if (latestPrices.historyError) {
        fallbackNotices.push(`Historical coverage could not be checked: ${latestPrices.historyError}`);
      }
      const requestedLocation = intent.districts.length > 0
        ? `${intent.districts.join(' and ')}, ${intent.state}`
        : intent.state;
      if (marketRecords.length === 0 && intent.districts.length > 0) {
        latestPrices = await fetchLatestOfficialPrices(intent.commodity, intent.state, [], dataGovApiKey);
        if (latestPrices.records.length > 0) {
          marketRecords = latestPrices.records;
          fallbackNotices.push(`No matching ${intent.commodity} records were found for ${intent.districts.join(' or ')}. These are official records from other districts in ${intent.state}, not prices for the requested district.`);
        }
      }
      if (marketRecords.length === 0 && normalized(intent.commodity) === 'rice') {
        latestPrices = await fetchLatestOfficialPrices('Paddy(Common)', intent.state, [], dataGovApiKey);
        if (latestPrices.records.length > 0) {
          marketRecords = latestPrices.records;
          reportedCommodity = 'Paddy(Common)';
          fallbackNotices.push(`No official Rice records were available for ${requestedLocation}. The prices below are for Paddy(Common) from ${intent.state}; paddy is unmilled grain, so these are not rice prices or a local rice quote.`);
        }
      }
      if (marketRecords.some((record) => record.source === 'history')) {
        fallbackNotices.push('Rows marked as history are the latest available historical reports, not a live quote; check each government arrival date.');
      }
      if (latestPrices.historyError && marketRecords.length > 0) {
        fallbackNotices.push(`Historical coverage could not be checked: ${latestPrices.historyError}`);
      }
      const fallbackNotice = [...new Set(fallbackNotices)].join('\n');
      const location = intent.districts.length > 0
        ? `${intent.districts.join(' and ')}, ${intent.state}`
        : intent.state;
      if (marketRecords.length === 0) {
        return jsonResponse({
          reply: `No official ${intent.commodity} price records were found for ${location}, including in the latest available historical reports. Try another district or crop; I won't invent a price.${latestPrices.historyError ? ` Historical lookup error: ${latestPrices.historyError}` : ''}`,
        });
      }

      const formatPrice = (value: number | null): string => value === null
        ? 'not reported'
        : `₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(value)}`;
      const priceRows = marketRecords.map((record) =>
        `- ${record.commodity} | ${record.district}, ${record.state} | ${record.market} | ${record.arrivalDate} | min ${formatPrice(record.minPrice)}, modal ${formatPrice(record.modalPrice)}, max ${formatPrice(record.maxPrice)} per quintal${record.source === 'history' ? ' [history report]' : ''}`
      ).join('\n');
      if (intent.intent === 'negotiation_advice') {
        const response = await requestGroq(groqApiKey, {
          model: 'openai/gpt-oss-20b',
          messages: [
            {
              role: 'system',
              content: [
                'You are MarketSmart, a practical Indian mandi negotiation assistant.',
                'Answer the latest negotiation question directly, using official records below as market references. Follow-up questions refer to this same crop and location unless the user changes them.',
                'Each official price is per quintal. A suggested target must be clearly labeled as advice, not a guaranteed sale price; ground any numeric suggestion in the reported modal or max price. Never invent market prices or repeat the entire data list.',
                'Mention relevant market, variety/grade, and arrival date when helpful. If records are from other districts, clearly say they are statewide references, not local quotes. Keep the answer concise and use plain text with short sections or bullets.',
                'Rows marked [history report] are not current daily prices; describe them as the latest available historical reports and respect their arrival dates.',
                fallbackNotice,
                `Official Data.gov.in records:\n${priceRows}`,
              ].filter(Boolean).join('\n\n'),
            },
            ...messages,
          ],
          temperature: 0.2,
          max_tokens: 500,
        });
        const result = await response.json() as {
          choices?: Array<{ message?: { content?: unknown } }>;
          error?: { message?: unknown };
        };
        if (!response.ok) {
          const message = typeof result.error?.message === 'string'
            ? result.error.message
            : 'The Groq chat service rejected the request';
          console.error(`Groq negotiation advice failed (${response.status}): ${message}`);
          return jsonResponse({ error: message }, 502);
        }
        const reply = result.choices?.[0]?.message?.content;
        if (typeof reply !== 'string' || !reply.trim()) {
          console.error('Groq returned an invalid negotiation response');
          return jsonResponse({ error: 'The chat service returned an empty negotiation response' }, 502);
        }
        return jsonResponse({ reply: toPlainText(reply) });
      }

      const negotiationNote = reportedCommodity === 'Paddy(Common)'
        ? 'Negotiation note: These are paddy prices, not milled-rice prices. Use them only as a separate same-state reference; check rice grade, milling yield, and transport before negotiating a rice sale.'
        : 'Negotiation note: Compare offers with the modal price for the same commodity and grade. Account for quality, quantity, fees, transport, and arrival date; mandi prices are references, not guaranteed offers.';
      return jsonResponse({
        reply: `${fallbackNotice ? `${fallbackNotice}\n\n` : ''}Official Data.gov.in prices (₹ per quintal):\n${priceRows}\n\n${negotiationNote}`,
      });
    }

    const dataContext = 'No official mandi records were requested for this conversation. Do not give specific current prices or imply that any price is current.';
    const response = await requestGroq(groqApiKey, {
      model: 'openai/gpt-oss-20b',
      messages: [
        {
          role: 'system',
          content: [
            'You are MarketSmart, a practical assistant for Indian farmers and produce sellers. Give clear, cautious advice about crop marketing, storage, transport, and negotiation. Never invent current mandi prices, availability, or official data. Do not promise a buyer offer or guaranteed profit.',
            'Respond in plain text with short sections and hyphen bullets. Do not use Markdown tables, bold markers, or raw formatting syntax. When official price rows are included, do not repeat them; provide at most 2-3 concise negotiation tips.',
            dataContext,
          ].join('\n\n'),
        },
        ...messages,
      ],
      temperature: 0.4,
      max_tokens: 800,
    });
    const result = await response.json() as {
      choices?: Array<{ message?: { content?: unknown } }>;
      error?: { message?: unknown };
    };
    if (!response.ok) {
      const message = typeof result.error?.message === 'string'
        ? result.error.message
        : 'The Groq chat service rejected the request';
      console.error(`Groq chat request failed (${response.status}): ${message}`);
      return jsonResponse({ error: message }, 502);
    }

    const reply = result.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) {
      console.error('Groq chat returned an invalid response');
      return jsonResponse({ error: 'The chat service returned an empty response' }, 502);
    }
    return jsonResponse({
      reply: toPlainText(reply),
    });
  } catch (error) {
    console.error('Groq chat request failed:', error);
    return jsonResponse({
      error: error instanceof Error ? error.message : 'Could not reach the chat service. Please try again.',
    }, 502);
  }
}
