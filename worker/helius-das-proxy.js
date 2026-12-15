/**
 * Hardened Cloudflare Worker Proxy (Free Tier, <= 200 LOC) for SolCheck VN v2.4.
 * Calls Helius Free DAS API (`getAssetsByOwner` + `getTokenAccounts`) server-side
 * so `HELIUS_API_KEY` is never exposed to frontend clients.
 */
const HELIUS_RPC_BASE = 'https://mainnet.helius-rpc.com/';
const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const MAX_BODY_BYTES = 1024;
const UPSTREAM_TIMEOUT_MS = 7000;
const RATE_WINDOW_MS = 60_000;
const DEFAULT_RATE_MAX = 20;
const DEFAULT_ORIGINS = [
  'https://tuananh810-fake.github.io',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:4173',
  'http://127.0.0.1:4173'
];
const SECURITY_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  Vary: 'Origin'
};

function parseAllowedOrigins(env) {
  const raw = String(env?.ALLOWED_ORIGINS || '').trim();
  return new Set(raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : DEFAULT_ORIGINS);
}

function buildHeaders(origin, allowed, cacheControl = 'no-store') {
  const headers = { ...SECURITY_HEADERS, 'Cache-Control': cacheControl };
  if (origin && allowed.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Access-Control-Max-Age'] = '600';
  }
  return headers;
}

function jsonResponse(body, status, origin, allowed, cacheControl = 'no-store', extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...buildHeaders(origin, allowed, cacheControl), ...extra }
  });
}

function normalizeAssets(items) {
  return (Array.isArray(items) ? items : []).slice(0, 100).map((it) => ({
    mint: String(it?.id || ''),
    interface: String(it?.interface || ''),
    symbol: String(it?.token_info?.symbol || it?.content?.metadata?.symbol || '').slice(0, 24),
    name: String(it?.content?.metadata?.name || '').slice(0, 80),
    description: String(it?.content?.metadata?.description || '').slice(0, 160),
    decimals: Number(it?.token_info?.decimals ?? 0),
    balance: Number(it?.token_info?.balance ?? 0),
    pricePerToken: Number(it?.token_info?.price_info?.price_per_token ?? 0),
    delegate: it?.ownership?.delegate ? String(it.ownership.delegate) : null,
    frozen: Boolean(it?.ownership?.frozen)
  }));
}

function normalizeTokenAccounts(accounts) {
  return (Array.isArray(accounts) ? accounts : []).slice(0, 100).map((acc) => ({
    account: String(acc?.address || acc?.account || ''),
    mint: String(acc?.mint || ''),
    amount: Number(acc?.amount ?? 0),
    decimals: acc?.decimals === undefined || acc?.decimals === null ? null : Number(acc.decimals),
    delegate: acc?.delegate ? String(acc.delegate) : null,
    delegated_amount: Number(acc?.delegated_amount ?? 0),
    frozen: Boolean(acc?.frozen)
  }));
}

async function callHeliusDas(fetchImpl, apiKey, method, params) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetchImpl(`${HELIUS_RPC_BASE}?api-key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: method, method, params }),
      signal: controller.signal
    });
    if (!res.ok) throw new Error('UPSTREAM_HTTP');
    const data = await res.json();
    if (data?.error) throw new Error('UPSTREAM_RPC');
    return data?.result || {};
  } finally {
    clearTimeout(timer);
  }
}

export function createWorkerHandler({ fetchImpl = fetch, nowFn = Date.now } = {}) {
  const rateBuckets = new Map();

  function isRateLimited(ip, maxReq) {
    const now = nowFn();
    if (rateBuckets.size > 500) {
      for (const [k, v] of rateBuckets) if (now - v.start >= RATE_WINDOW_MS) rateBuckets.delete(k);
    }
    const bucket = rateBuckets.get(ip);
    if (!bucket || now - bucket.start >= RATE_WINDOW_MS) {
      rateBuckets.set(ip, { start: now, count: 1 });
      return false;
    }
    bucket.count += 1;
    return bucket.count > maxReq;
  }

  return {
    async fetch(request, env = {}) {
      const allowed = parseAllowedOrigins(env);
      const origin = request.headers.get('Origin') || '';
      if (origin && !allowed.has(origin)) return jsonResponse({ error: 'FORBIDDEN_ORIGIN' }, 403, '', allowed);
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: buildHeaders(origin, allowed) });
      if (request.method !== 'GET' && request.method !== 'POST') return jsonResponse({ error: 'METHOD_NOT_ALLOWED' }, 405, origin, allowed);

      const url = new URL(request.url);
      if (url.pathname === '/health' && request.method === 'GET') {
        return jsonResponse({ ok: true, service: 'solcheck-helius-das-proxy', configured: Boolean(env.HELIUS_API_KEY) }, 200, origin, allowed);
      }
      if (url.pathname !== '/api/v1/wallet-risk') return jsonResponse({ error: 'NOT_FOUND' }, 404, origin, allowed);

      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      const maxReq = Math.max(1, Number(env.RATE_LIMIT_MAX) || DEFAULT_RATE_MAX);
      if (isRateLimited(ip, maxReq)) {
        return jsonResponse({ error: 'RATE_LIMITED' }, 429, origin, allowed, 'no-store', { 'Retry-After': '60' });
      }

      let wallet = '';
      if (request.method === 'GET') {
        wallet = (url.searchParams.get('wallet') || '').trim();
      } else {
        if (Number(request.headers.get('Content-Length') || 0) > MAX_BODY_BYTES) {
          return jsonResponse({ error: 'PAYLOAD_TOO_LARGE' }, 413, origin, allowed);
        }
        const rawBody = await request.text();
        if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
          return jsonResponse({ error: 'PAYLOAD_TOO_LARGE' }, 413, origin, allowed);
        }
        try { wallet = String(JSON.parse(rawBody)?.wallet || '').trim(); }
        catch { return jsonResponse({ error: 'INVALID_JSON' }, 400, origin, allowed); }
      }

      if (!BASE58_RE.test(wallet)) return jsonResponse({ error: 'INVALID_WALLET' }, 422, origin, allowed);
      if (!env.HELIUS_API_KEY) return jsonResponse({ error: 'PROXY_NOT_CONFIGURED' }, 503, origin, allowed);

      try {
        const [assetsRes, tokenAccRes] = await Promise.all([
          callHeliusDas(fetchImpl, env.HELIUS_API_KEY, 'getAssetsByOwner', {
            ownerAddress: wallet, page: 1, limit: 100,
            displayOptions: { showFungible: true, showNativeBalance: false, showZeroBalance: false }
          }),
          callHeliusDas(fetchImpl, env.HELIUS_API_KEY, 'getTokenAccounts', {
            owner: wallet, page: 1, limit: 100,
            displayOptions: { showZeroBalance: false }
          })
        ]);
        return jsonResponse({
          source: 'helius-das-proxy',
          wallet,
          scannedAt: new Date(nowFn()).toISOString(),
          assets: normalizeAssets(assetsRes.items),
          tokenAccounts: normalizeTokenAccounts(tokenAccRes.token_accounts)
        }, 200, origin, allowed, 'public, max-age=60');
      } catch {
        return jsonResponse({ error: 'UPSTREAM_UNAVAILABLE' }, 502, origin, allowed);
      }
    }
  };
}

export default createWorkerHandler();
