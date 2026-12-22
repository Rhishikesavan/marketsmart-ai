import { fetchAllPages, filterExactRecords, latestPerMarket, parseDailyRecord } from '../../services/marketData.ts';
import type { ApiPage, GovernmentPrice } from '../../services/marketData.ts';

export const config = {
  runtime: 'edge',
};

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatIntent {
  intent: 'price_lookup' | 'general';
  commodity: string;
  state: string;
  districts: string[];
}

type ChatMarketRecord = Pick<
  GovernmentPrice,
  'state' | 'district' | 'market' | 'commodity' | 'variety' | 'grade' |
  'arrivalDate' | 'minPrice' | 'modalPrice' | 'maxPrice'
>;

const DAILY_RESOURCE_ID = '9ef84268-d588-465a-a308-a864a43d0070';
const MAX_MARKET_RECORDS = 20;
const DATA_PAGE_SIZE = 500;
const MAX_RATE_LIMIT_RETRIES = 3;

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

const parseChatIntent = (value: unknown): ChatIntent | null => {
  if (typeof value !== 'string') return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('intent' in parsed) ||
      (parsed.intent !== 'price_lookup' && parsed.intent !== 'general') ||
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

const extractIntent = async (messages: ChatMessage[], apiKey: string): Promise<ChatIntent> => {
  const response = await requestGroq(apiKey, {
    model: 'openai/gpt-oss-20b',
    messages: [
      {
        role: 'system',
        content: [
          'Classify the latest user message and extract its mandi price query.',
          'Use intent "price_lookup" when they ask for a current or recent agricultural commodity/mandi price; otherwise use "general".',
          'For price lookups, extract one commodity using its official Indian mandi name, plus any Indian state and all explicitly mentioned districts.',
          'Return districts as separate names, never combine them. Use an empty array when none are specified.',
          'Use official state spellings such as "Tamil Nadu". Use empty strings for missing fields. Do not invent a location or commodity.',
          'If the latest message answers a clarification for an ongoing price lookup, continue that lookup using the earlier user messages for context.',
        ].join(' '),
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
            intent: { type: 'string', enum: ['price_lookup', 'general'] },
            commodity: { type: 'string' },
            state: { type: 'string' },
            districts: { type: 'array', items: { type: 'string' } },
          },
          required: ['intent', 'commodity', 'state', 'districts'],
        },
      },
    }],
    tool_choice: 'required',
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
    console.error(`Groq query extraction failed (${response.status}): ${message}`);
    throw new Error(message);
  }

  const intent = parseChatIntent(result.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments);
  if (!intent) throw new Error('The chat service could not understand the price query. Please try rephrasing it.');
  return intent;
};

const fetchOfficialPrices = async (
  commodity: string,
  state: string,
  districts: string[],
  apiKey: string
): Promise<ChatMarketRecord[]> => {
  const rawRecords = await fetchAllPages<Record<string, unknown>>(async (
    offset,
    limit
  ): Promise<ApiPage<Record<string, unknown>>> => {
    const url = new URL(`https://api.data.gov.in/resource/${DAILY_RESOURCE_ID}`);
    url.searchParams.set('api-key', apiKey);
    url.searchParams.set('format', 'json');
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('offset', String(offset));
    url.searchParams.set('filters[commodity]', commodity);
    url.searchParams.set('filters[state]', state);
    if (districts.length === 1) url.searchParams.set('filters[district]', districts[0]);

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

    const data = await response.json() as { records?: unknown; total?: unknown };
    const total = Number(data.total);
    if (!Array.isArray(data.records) || !Number.isFinite(total) || total < 0) {
      throw new Error('Data.gov.in returned an invalid mandi price response.');
    }
    return { records: data.records as Record<string, unknown>[], total };
  }, DATA_PAGE_SIZE);

  const parsedRecords = rawRecords
    .map(parseDailyRecord)
    .filter((record): record is GovernmentPrice => record !== null);
  const stateRecords = filterExactRecords(parsedRecords, commodity, { state });
  const districtRecords = districts.length > 0
    ? stateRecords.filter((record) => districts.some((district) =>
      record.district.toLocaleLowerCase('en-IN') === district.toLocaleLowerCase('en-IN')
    ))
    : stateRecords;
  return latestPerMarket(districtRecords)
    .slice(0, MAX_MARKET_RECORDS)
    .map(({ state: recordState, district: recordDistrict, market, commodity: recordCommodity, variety, grade, arrivalDate, minPrice, modalPrice, maxPrice }) => ({
      state: recordState,
      district: recordDistrict,
      market,
      commodity: recordCommodity,
      variety,
      grade,
      arrivalDate,
      minPrice,
      modalPrice,
      maxPrice,
    }));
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

    const groqApiKey = process.env.GROQ_API_KEY;
    if (!groqApiKey) {
      return jsonResponse({ error: 'Groq API key is not configured on the server' }, 503);
    }

    const intent = await extractIntent(messages, groqApiKey);
    let dataContext = 'No official mandi records were requested for this conversation. Do not give specific current prices or imply that any price is current.';
    if (intent.intent === 'price_lookup') {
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
      const marketRecords = await fetchOfficialPrices(
        intent.commodity,
        intent.state,
        intent.districts,
        dataGovApiKey
      );
      const location = intent.districts.length > 0
        ? `${intent.districts.join(' and ')}, ${intent.state}`
        : intent.state;
      dataContext = marketRecords.length > 0
        ? `Official Data.gov.in mandi records for ${intent.commodity} in ${location}. These are the latest records returned for this search; prices are per quintal. Use only these records for current price claims, cite the market and arrival date, and do not claim these represent every mandi. If the requested commodity/location has no records, say so.\n${JSON.stringify(marketRecords)}`
        : `Data.gov.in returned no official price records for ${intent.commodity} in ${location}. Say there are no matching current records and do not invent prices.`;
    }

    const response = await requestGroq(groqApiKey, {
      model: 'openai/gpt-oss-20b',
      messages: [
        {
          role: 'system',
          content: [
            'You are MarketSmart, a practical assistant for Indian farmers and produce sellers. Give clear, cautious advice about crop marketing, storage, transport, and negotiation. Never invent current mandi prices, availability, or official data. Do not promise a buyer offer or guaranteed profit.',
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
    return jsonResponse({ reply: reply.trim() });
  } catch (error) {
    console.error('Groq chat request failed:', error);
    return jsonResponse({
      error: error instanceof Error ? error.message : 'Could not reach the chat service. Please try again.',
    }, 502);
  }
}
