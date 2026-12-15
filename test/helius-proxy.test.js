const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const risk = require('../js/risk-analyzer.js');

const ROOT = path.resolve(__dirname, '..');
const VALID_WALLET = '86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY';
const ALLOWED_ORIGIN = 'https://tuananh810-fake.github.io';

async function loadWorkerModule() {
  const fileUrl = pathToFileURL(path.join(ROOT, 'worker', 'helius-das-proxy.js')).href;
  return import(fileUrl);
}

test('worker/helius-das-proxy.js stays strictly <= 200 LOC', () => {
  const lines = fs.readFileSync(path.join(ROOT, 'worker/helius-das-proxy.js'), 'utf8').split(/\r?\n/).length;
  assert.ok(lines <= 200, `worker/helius-das-proxy.js has ${lines} LOC (limit: 200)`);
});

test('risk-analyzer detects phishing lures, symbol spoofing, XSS markup, and frozen honeypots without false-flagging verified mints', () => {
  const verifiedUsdc = {
    mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    symbol: 'USDC',
    name: 'USD Coin',
    decimals: 6,
    uiBalance: 500,
    pricePerToken: 1
  };
  assert.deepEqual(risk.detectSpamSignals(verifiedUsdc, false), []);

  const spoofed = {
    mint: 'FakeUsdc11111111111111111111111111111111111',
    symbol: 'USDC',
    name: 'Claim 5000 USDC at sol-drop.xyz',
    description: 'Visit https://sol-drop.xyz <img src=x onerror=alert(1)>',
    decimals: 0,
    uiBalance: 1,
    pricePerToken: 0
  };
  const signals = risk.detectSpamSignals(spoofed, true);
  const codes = signals.map((s) => s.code);
  assert.ok(codes.includes('phishing_url_or_lure'));
  assert.ok(codes.includes('symbol_impersonation'));
  assert.ok(codes.includes('suspicious_markup'));
  assert.ok(codes.includes('frozen_honeypot'));
  assert.ok(codes.includes('unpriced_dust_mint'));
});

test('risk-analyzer classifies CRITICAL, HIGH, and MEDIUM delegate risks accurately', () => {
  const critStable = risk.classifyDelegateRisk({
    mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    symbol: 'USDC',
    delegate: 'Drainer111111111111111111111111111111111111',
    balance: 500,
    delegatedAmount: 50
  });
  assert.equal(critStable.severity, 'CRITICAL');

  const critFullDrain = risk.classifyDelegateRisk({
    mint: 'RandomToken11111111111111111111111111111111',
    symbol: 'MYTOK',
    delegate: 'Drainer222222222222222222222222222222222222',
    balance: 100,
    delegatedAmount: 100
  });
  assert.equal(critFullDrain.severity, 'CRITICAL');

  const highPartial = risk.classifyDelegateRisk({
    mint: 'RandomToken11111111111111111111111111111111',
    symbol: 'MYTOK',
    delegate: 'Spender333333333333333333333333333333333333',
    balance: 100,
    delegatedAmount: 10
  });
  assert.equal(highPartial.severity, 'HIGH');

  const medStale = risk.classifyDelegateRisk({
    mint: 'RandomToken11111111111111111111111111111111',
    symbol: 'MYTOK',
    delegate: 'OldDex4444444444444444444444444444444444444',
    balance: 100,
    delegatedAmount: 0
  });
  assert.equal(medStale.severity, 'MEDIUM');
});

test('analyzeBrowserFallback handles clean and delegated ATA states cleanly for static GitHub Pages', () => {
  const clean = risk.analyzeBrowserFallback({ usdc: 250, usdt: 0, pyusd: 0, delegates: [] });
  assert.equal(clean.mode, 'browser-rpc-fallback');
  assert.equal(clean.riskScore, 0);
  assert.equal(clean.riskLevel, 'LOW');
  assert.equal(clean.riskyDelegates.length, 0);

  const risky = risk.analyzeBrowserFallback({
    usdc: 250,
    usdt: 0,
    pyusd: 0,
    delegates: [{ symbol: 'USDC', delegate: 'Drainer999999999999999999999999999999999999', amount: 250 }]
  });
  assert.equal(risky.mode, 'browser-rpc-fallback');
  assert.equal(risky.riskyDelegates.length, 1);
  assert.equal(risky.riskyDelegates[0].severity, 'CRITICAL');
  assert.ok(risky.riskScore >= 45);
});

test('isAllowedProxyUrl rejects unsafe schemes and credentials while allowing HTTPS and localhost', () => {
  assert.equal(risk.isAllowedProxyUrl('https://solcheck-proxy.example.workers.dev'), true);
  assert.equal(risk.isAllowedProxyUrl('http://localhost:8787'), true);
  assert.equal(risk.isAllowedProxyUrl('http://127.0.0.1:8787'), true);
  assert.equal(risk.isAllowedProxyUrl('http://evil.example.com'), false);
  assert.equal(risk.isAllowedProxyUrl('javascript:alert(1)'), false);
  assert.equal(risk.isAllowedProxyUrl('https://user:pass@evil.example.com'), false);
  assert.equal(risk.isAllowedProxyUrl(''), false);
});

test('Cloudflare Worker enforces CORS allowlist, security headers, method & input validation, and body size caps', async () => {
  const { createWorkerHandler } = await loadWorkerModule();
  let upstreamCalls = 0;
  const worker = createWorkerHandler({
    fetchImpl: async () => { upstreamCalls += 1; return new Response('{}'); }
  });
  const env = { HELIUS_API_KEY: 'secret-test-key-xyz' };

  const badOrigin = await worker.fetch(new Request(`https://proxy.test/api/v1/wallet-risk?wallet=${VALID_WALLET}`, {
    headers: { Origin: 'https://evil.attacker.tld' }
  }), env);
  assert.equal(badOrigin.status, 403);
  assert.equal(badOrigin.headers.get('Access-Control-Allow-Origin'), null);

  const preflight = await worker.fetch(new Request('https://proxy.test/api/v1/wallet-risk', {
    method: 'OPTIONS',
    headers: { Origin: ALLOWED_ORIGIN }
  }), env);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), ALLOWED_ORIGIN);
  assert.equal(preflight.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(preflight.headers.get('X-Frame-Options'), 'DENY');

  const badMethod = await worker.fetch(new Request('https://proxy.test/api/v1/wallet-risk', {
    method: 'DELETE',
    headers: { Origin: ALLOWED_ORIGIN }
  }), env);
  assert.equal(badMethod.status, 405);

  const badWallet = await worker.fetch(new Request('https://proxy.test/api/v1/wallet-risk?wallet=not-base58!!!', {
    headers: { Origin: ALLOWED_ORIGIN }
  }), env);
  assert.equal(badWallet.status, 422);

  const hugeBody = await worker.fetch(new Request('https://proxy.test/api/v1/wallet-risk', {
    method: 'POST',
    headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'application/json' },
    body: JSON.stringify({ wallet: VALID_WALLET, pad: 'A'.repeat(2000) })
  }), env);
  assert.equal(hugeBody.status, 413);
  assert.equal(upstreamCalls, 0, 'Invalid requests must never trigger Helius upstream calls');
});

test('Cloudflare Worker keeps API key secret on missing config, health check, and upstream errors', async () => {
  const { createWorkerHandler } = await loadWorkerModule();
  const secretKey = 'super-secret-helius-token-987654';
  const failingWorker = createWorkerHandler({
    fetchImpl: async () => { throw new Error(`Connection failed for https://mainnet.helius-rpc.com/?api-key=${secretKey}`); }
  });

  const health = await failingWorker.fetch(new Request('https://proxy.test/health'), { HELIUS_API_KEY: secretKey });
  assert.equal(health.status, 200);
  const healthText = await health.text();
  assert.ok(!healthText.includes(secretKey), 'Health endpoint must never expose API key');
  assert.equal(JSON.parse(healthText).configured, true);

  const unconfigured = await failingWorker.fetch(new Request(`https://proxy.test/api/v1/wallet-risk?wallet=${VALID_WALLET}`), {});
  assert.equal(unconfigured.status, 503);

  const upstreamErr = await failingWorker.fetch(new Request(`https://proxy.test/api/v1/wallet-risk?wallet=${VALID_WALLET}`, {
    headers: { Origin: ALLOWED_ORIGIN }
  }), { HELIUS_API_KEY: secretKey });
  assert.equal(upstreamErr.status, 502);
  const errBody = await upstreamErr.text();
  assert.ok(!errBody.includes(secretKey), 'Error response must never leak API key');
  assert.deepEqual(JSON.parse(errBody), { error: 'UPSTREAM_UNAVAILABLE' });
});

test('Cloudflare Worker enforces rate limiting and integrates end-to-end with Helius Free DAS & risk-analyzer', async () => {
  const { createWorkerHandler } = await loadWorkerModule();
  let fakeNow = 1_700_000_000_000;
  const calledUrls = [];
  const calledMethods = [];

  const mockFetch = async (url, init) => {
    calledUrls.push(String(url));
    const reqBody = JSON.parse(init.body);
    calledMethods.push(reqBody.method);
    if (reqBody.method === 'getAssetsByOwner') {
      return new Response(JSON.stringify({
        jsonrpc: '2.0',
        result: {
          items: [
            {
              id: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
              interface: 'FungibleToken',
              content: { metadata: { name: 'USD Coin', symbol: 'USDC', description: '' } },
              token_info: { symbol: 'USDC', balance: 500000000, decimals: 6, price_info: { price_per_token: 1.0 } },
              ownership: { delegate: null, frozen: false }
            },
            {
              id: 'ScamMint11111111111111111111111111111111111',
              interface: 'FungibleToken',
              content: { metadata: { name: 'Claim Free 1000 USDC at drop-sol.xyz', symbol: 'USDC', description: 'https://drop-sol.xyz' } },
              token_info: { symbol: 'USDC', balance: 1, decimals: 0 },
              ownership: { delegate: null, frozen: true }
            }
          ]
        }
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      jsonrpc: '2.0',
      result: {
        token_accounts: [
          {
            address: '9SHQTA66Ekh7ZgMnKWsjxXk6DwXku8przs45E8bcEe38',
            mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
            amount: 500000000,
            decimals: 6,
            delegate: 'Drainer888888888888888888888888888888888888',
            delegated_amount: 500000000,
            frozen: false
          }
        ]
      }
    }), { status: 200 });
  };

  const worker = createWorkerHandler({ fetchImpl: mockFetch, nowFn: () => fakeNow });
  const env = { HELIUS_API_KEY: 'test-free-key', RATE_LIMIT_MAX: '2' };

  const res1 = await worker.fetch(new Request('https://proxy.test/api/v1/wallet-risk', {
    method: 'POST',
    headers: { Origin: ALLOWED_ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4' },
    body: JSON.stringify({ wallet: VALID_WALLET })
  }), env);
  assert.equal(res1.status, 200);
  assert.equal(res1.headers.get('Cache-Control'), 'public, max-age=60');
  assert.ok(calledUrls.every((u) => u.startsWith('https://mainnet.helius-rpc.com/?api-key=test-free-key')));
  assert.deepEqual(calledMethods.sort(), ['getAssetsByOwner', 'getTokenAccounts']);

  const payload = await res1.json();
  const analyzed = risk.analyzeHeliusDasPayload(payload);
  assert.equal(analyzed.mode, 'helius-das-proxy');
  assert.equal(analyzed.totalScannedTokens, 2);
  assert.equal(analyzed.spamTokens.length, 1);
  assert.equal(analyzed.riskyDelegates.length, 1);
  assert.equal(analyzed.riskyDelegates[0].severity, 'CRITICAL');
  assert.equal(analyzed.riskLevel, 'HIGH');

  const res2 = await worker.fetch(new Request(`https://proxy.test/api/v1/wallet-risk?wallet=${VALID_WALLET}`, {
    headers: { Origin: ALLOWED_ORIGIN, 'CF-Connecting-IP': '1.2.3.4' }
  }), env);
  assert.equal(res2.status, 200);

  const res3 = await worker.fetch(new Request(`https://proxy.test/api/v1/wallet-risk?wallet=${VALID_WALLET}`, {
    headers: { Origin: ALLOWED_ORIGIN, 'CF-Connecting-IP': '1.2.3.4' }
  }), env);
  assert.equal(res3.status, 429);
  assert.equal(res3.headers.get('Retry-After'), '60');

  fakeNow += 61_000;
  const res4 = await worker.fetch(new Request(`https://proxy.test/api/v1/wallet-risk?wallet=${VALID_WALLET}`, {
    headers: { Origin: ALLOWED_ORIGIN, 'CF-Connecting-IP': '1.2.3.4' }
  }), env);
  assert.equal(res4.status, 200);
});

test('DEMO_DAS_SAMPLE offline preview fixture surfaces both spam/spoofing and CRITICAL delegate alerts', () => {
  const analyzed = risk.analyzeHeliusDasPayload(risk.DEMO_DAS_SAMPLE);
  assert.equal(analyzed.mode, 'demo-fixture');
  assert.equal(analyzed.totalScannedTokens, 3);
  assert.equal(analyzed.spamTokens.length, 2);
  assert.equal(analyzed.riskyDelegates.length, 1);
  assert.equal(analyzed.riskyDelegates[0].severity, 'CRITICAL');
  assert.equal(analyzed.riskLevel, 'HIGH');
});

test('frontend security hygiene: zero hardcoded secrets and zero unconditional /api/* probes on static GitHub Pages', () => {
  const frontendFiles = ['index.html', 'js/solcheck-core.js', 'js/solana-pda.js', 'js/risk-analyzer.js', 'js/remittance-pay.js', 'js/wallet-inspector.js'];
  for (const rel of frontendFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(!/api-key=[0-9a-f-]{16,}/i.test(content), `Potential hardcoded API key in ${rel}`);
    assert.ok(!/fetch\(\s*['"`]\/api\//i.test(content), `Unconditional relative /api/ probe in ${rel} causes 404 on GitHub Pages`);
  }
  const walJs = fs.readFileSync(path.join(ROOT, 'js/wallet-inspector.js'), 'utf8');
  assert.ok(walJs.includes('if (!proxyUrl) return riskMod.analyzeBrowserFallback(stable);'), 'Static pages must short-circuit to browser RPC fallback when proxyUrl is empty');
});
