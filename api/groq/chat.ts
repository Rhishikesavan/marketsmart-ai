export const config = {
  runtime: 'edge',
};

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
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
}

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

const parseMarketRecords = (value: unknown): ChatMarketRecord[] | null => {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 20) return null;

  const textFields = ['state', 'district', 'market', 'commodity', 'variety', 'grade', 'arrivalDate'] as const;
  const records: ChatMarketRecord[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) return null;
    for (const field of textFields) {
      if (!(field in item) || typeof item[field] !== 'string' || item[field].length > 120) return null;
    }
    if (
      !('modalPrice' in item) ||
      typeof item.modalPrice !== 'number' ||
      !Number.isFinite(item.modalPrice) ||
      item.modalPrice <= 0
    ) return null;

    const minPrice = 'minPrice' in item ? item.minPrice : null;
    const maxPrice = 'maxPrice' in item ? item.maxPrice : null;
    if (
      (minPrice !== null && (typeof minPrice !== 'number' || !Number.isFinite(minPrice) || minPrice <= 0)) ||
      (maxPrice !== null && (typeof maxPrice !== 'number' || !Number.isFinite(maxPrice) || maxPrice <= 0))
    ) return null;

    records.push({
      state: item.state,
      district: item.district,
      market: item.market,
      commodity: item.commodity,
      variety: item.variety,
      grade: item.grade,
      arrivalDate: item.arrivalDate,
      minPrice,
      modalPrice: item.modalPrice,
      maxPrice,
    });
  }
  return records;
};

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, { Allow: 'POST' });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return jsonResponse({ error: 'Groq API key is not configured on the server' }, 503);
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
    const marketRecords = parseMarketRecords('marketRecords' in body ? body.marketRecords : undefined);
    if (!messages) {
      return jsonResponse({ error: 'Provide up to 20 valid chat messages, ending with a user message' }, 400);
    }
    if (!marketRecords) {
      return jsonResponse({ error: 'Market data must contain up to 20 valid official price records' }, 400);
    }

    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'openai/gpt-oss-20b',
        messages: [
          {
            role: 'system',
            content: [
              'You are MarketSmart, a practical assistant for Indian farmers and produce sellers. Give clear, cautious advice about crop marketing, storage, transport, and negotiation. Never invent current mandi prices, availability, or official data. Do not promise a buyer offer or guaranteed profit.',
              marketRecords.length > 0
                ? `The following are current official mandi records loaded by the app. Use only these records for specific price discussion; mention their arrival dates and locations, and say when a requested crop or location is not represented. Prices are per quintal.\n${JSON.stringify(marketRecords)}`
                : 'No official mandi records are attached to this conversation. Do not give specific current prices; ask the user to load official prices in the chat first.',
            ].join('\n\n'),
          },
          ...messages,
        ],
        temperature: 0.4,
        max_tokens: 800,
      }),
      signal: AbortSignal.timeout(30_000),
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
    return jsonResponse({ error: 'Could not reach the chat service. Please try again.' }, 502);
  }
}
