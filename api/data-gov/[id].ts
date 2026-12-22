export const config = {
  runtime: 'edge',
};

export default async function handler(req: Request) {
  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', 'Allow': 'GET' },
    });
  }

  const apiKey = process.env.DATAGOV_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: 'Data.gov.in API key is not configured' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const url = new URL(req.url);
    const pathnameParts = url.pathname.split('/');
    const resourceId = pathnameParts[pathnameParts.length - 1];

    if (!resourceId || !/^[A-Za-z0-9-]+$/.test(resourceId)) {
      return new Response(JSON.stringify({ error: 'Invalid resource ID' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const targetUrl = new URL(`https://api.data.gov.in/resource/${resourceId}`);
    targetUrl.search = url.search;
    targetUrl.searchParams.set('api-key', apiKey);

    const response = await fetch(targetUrl.toString(), {
      headers: {
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) {
      const body = await response.text();
      return new Response(body, {
        status: response.status,
        headers: {
          'Content-Type': response.headers.get('Content-Type') || 'application/json',
          'Cache-Control': 'no-store',
        },
      });
    }

    const body = await response.text();
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': response.headers.get('Content-Type') || 'application/json',
        'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=600',
      },
    });
  } catch (error) {
    console.error('Edge Function Error:', error);
    return new Response(JSON.stringify({ error: 'Failed to fetch data' }), {
      status: 502,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  }
}
