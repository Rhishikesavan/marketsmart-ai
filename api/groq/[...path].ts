export const config = {
  runtime: 'edge',
};

export default async function handler(req: Request) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', 'Allow': 'POST' },
    });
  }

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'Groq API key is not configured' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/api\/groq/, '');
    if (path !== '/chat/completions') {
      return new Response(JSON.stringify({ error: 'Unknown Groq API route' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const response = await fetch(`https://api.groq.com/openai/v1${path}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: await req.text(),
    });

    return new Response(response.body, {
      status: response.status,
      headers: {
        'Content-Type': response.headers.get('Content-Type') || 'application/json',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('Groq proxy error:', error);
    return new Response(JSON.stringify({ error: 'Failed to contact Groq API' }), {
      status: 502,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
