const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../js/solcheck-core.js');

const ROOT = path.resolve(__dirname, '..');

test('computeRemittanceSavings calculates exact VND savings vs SWIFT and Wise', () => {
  const res = core.computeRemittanceSavings({ amountUsd: 300, fxVnd: 25400 });
  assert.equal(res.swiftNetVnd, Math.round(270 * 25400));
  assert.equal(res.savedVsSwiftVnd, Math.round(29.9995 * 25400));
  assert.ok(res.annualSavedVsSwiftVnd > 9_000_000);
});

test('buildSolanaPayUsdcUri enforces base58 validation and RFC-3986 percent encoding', () => {
  const uri = core.buildSolanaPayUsdcUri({
    recipient: 'So11111111111111111111111111111111111111112',
    amountUsd: 150,
    label: 'Freelance Milestone #1',
    message: 'Payment for Q4 sprint'
  });
  assert.match(uri, /^solana:So11111111111111111111111111111111111111112\?amount=150\.00&spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/);
  assert.ok(uri.includes('Freelance%20Milestone%20%231'), 'Spaces must be %20, not +');
  assert.throws(() => core.buildSolanaPayUsdcUri({ recipient: 'invalid-addr', amountUsd: 10 }));
});

test('evaluatePrivacyExposure scores wallet visibility risk accurately', () => {
  const high = core.evaluatePrivacyExposure({ solBalance: 1.5, usdcBalance: 450, txCount: 5 });
  assert.equal(high.level, 'HIGH');
  assert.equal(high.factors.length, 3);

  const low = core.evaluatePrivacyExposure({ solBalance: 0, usdcBalance: 0, txCount: 0 });
  assert.equal(low.level, 'LOW');
});

test('modular frontend assets exist and stay linked cleanly from index.html', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const rel of ['styles.css', 'js/solcheck-core.js', 'js/remittance-pay.js', 'js/wallet-inspector.js']) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing modular file: ${rel}`);
    assert.ok(html.includes(rel), `index.html must reference ${rel}`);
  }
});
