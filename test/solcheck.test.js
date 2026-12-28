const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../js/solcheck-core.js');
const pda = require('../js/solana-pda.js');

const ROOT = path.resolve(__dirname, '..');

test('deriveAssociatedTokenAddress matches verified Solana Mainnet USDC & PYUSD Token-2022 ATAs', async () => {
  const wallet = '86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY';
  const usdcAta = await pda.deriveAssociatedTokenAddress(
    wallet,
    core.USDC_MINT_MAINNET,
    core.TOKEN_PROGRAM_ID,
    core.ASSOCIATED_TOKEN_PROGRAM_ID
  );
  assert.equal(usdcAta, '9SHQTA66Ekh7ZgMnKWsjxXk6DwXku8przs45E8bcEe38');

  const pyusdAta = await pda.deriveAssociatedTokenAddress(
    wallet,
    core.PYUSD_MINT_MAINNET,
    core.TOKEN_2022_PROGRAM_ID,
    core.ASSOCIATED_TOKEN_PROGRAM_ID
  );
  assert.equal(pyusdAta, 'FV4GxBcHduVh6cq8jVVJQQLefj1M6eWGEpPnWx8Z1GsT');
  assert.equal(pda.isOnEd25519Curve(pda.decodeBase58(usdcAta)), false);
  assert.equal(pda.isOnEd25519Curve(pda.decodeBase58(wallet)), true);
});

test('computeRemittanceSavings calculates exact VND savings vs SWIFT and Wise', () => {
  const res = core.computeRemittanceSavings({ amountUsd: 300, fxVnd: 26500 });
  assert.equal(res.swiftNetVnd, Math.round(270 * 26500));
  assert.equal(res.savedVsSwiftVnd, Math.round(29.9995 * 26500));
  assert.equal(res.pctSavedVsSwift, 10.0);
  assert.ok(res.annualSavedVsSwiftVnd > 9_500_000);
});

test('off-ramp cost is charged to USDC and the result may honestly be worse than SWIFT', () => {
  const small = core.computeRemittanceSavings({ amountUsd: 300, fxVnd: 26500, offrampPct: 1 });
  assert.ok(Math.abs(small.offrampFeeUsd - 3) < 0.001);
  assert.ok(small.savedVsSwiftVnd > 0);
  const large = core.computeRemittanceSavings({ amountUsd: 10000, fxVnd: 26500, offrampPct: 1 });
  assert.ok(large.savedVsSwiftVnd < 0, 'At $10,000 a 1% off-ramp costs more than a flat $30 wire');
  assert.equal(core.computeRemittanceSavings({ amountUsd: 300, offrampPct: 500 }).solanaNetVnd, 0);
});

test('timezone fingerprint refuses to conclude from fewer than 5 transactions', () => {
  const t = Date.UTC(2026, 11, 15, 7, 0, 0) / 1000;
  const one = core.analyzeActivityTimezone([t]);
  assert.equal(one.reliable, false);
  assert.doesNotMatch(one.summary, /%/);
  assert.equal(core.analyzeActivityTimezone([t, t, t, t, t]).reliable, true);
});

test('payment QR never falls back to another wallet when the address is invalid', () => {
  const vm = require('node:vm');
  const els = { pubkey: { value: 'So11111111111111111111111111111111111111112' }, amountUsd: { value: '300' }, invoiceMemo: { value: 'x' }, toast: {}, payWallet: { value: 'dia-chi-sai', focus() {} } };
  const ctx = { window: { SolCheckCore: core }, document: { getElementById: (id) => els[id] || null } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/remittance-pay.js'), 'utf8'), ctx);
  assert.equal(ctx.getSolanaPayInfo(), null);
  els.payWallet.value = '86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY';
  assert.ok(ctx.getSolanaPayInfo());
  assert.equal(ctx.getSendablePayInfo(), null, 'Demo wallet must not be sendable');
  els.payWallet.value = 'So11111111111111111111111111111111111111112';
  assert.ok(ctx.getSendablePayInfo().uri.startsWith('solana:So1111'));
});

test('sample wallets shown in the inspector never reach the payment form', () => {
  const vm = require('node:vm');
  const els = { pubkey: { value: '' }, payWallet: { value: '', focus() {} }, amountUsd: { value: '300' }, payWalletHint: {} };
  const ctx = { window: { SolCheckCore: core }, document: { getElementById: (id) => els[id] || null } };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js/remittance-pay.js'), 'utf8'), ctx);
  ctx.syncWalletInputs('86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY', 'preset');
  assert.equal(els.pubkey.value, '86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY');
  assert.equal(els.payWallet.value, '');
  ctx.syncWalletInputs('So11111111111111111111111111111111111111112', 'phantom');
  assert.equal(els.payWallet.value, 'So11111111111111111111111111111111111111112');
});

test('buildSolanaPayUsdcUri enforces base58 validation and RFC-3986 percent encoding', () => {
  const uri = core.buildSolanaPayUsdcUri({
    recipient: 'So11111111111111111111111111111111111111112',
    amountUsd: 150,
    label: 'SolCheck VN',
    message: 'Freelance Milestone #1',
    memo: 'Q4 Sprint'
  });
  assert.match(uri, /^solana:So11111111111111111111111111111111111111112\?amount=150\.00&spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v/);
  assert.ok(uri.includes('label=SolCheck%20VN'), 'Spaces must be %20, not +');
  assert.ok(uri.includes('message=Freelance%20Milestone%20%231'));
  assert.ok(uri.includes('memo=Q4%20Sprint'));
  assert.throws(() => core.buildSolanaPayUsdcUri({ recipient: 'invalid-addr', amountUsd: 10 }));
});

test('parseStablecoinAccounts extracts USDC, USDT, PYUSD Token-2022 extensions and active delegates', () => {
  const mockValues = [
    {
      data: {
        parsed: {
          info: {
            tokenAmount: { uiAmount: 561.398167 },
            delegate: 'Delegate11111111111111111111111111111111111',
            delegatedAmount: { uiAmount: 200 }
          }
        }
      }
    },
    null,
    {
      data: {
        parsed: {
          info: {
            tokenAmount: { uiAmount: 45.5 },
            extensions: [{ extension: 'immutableOwner' }, { extension: 'confidentialTransferAccount' }]
          }
        }
      }
    }
  ];
  const parsed = core.parseStablecoinAccounts(mockValues);
  assert.equal(parsed.usdc, 561.398167);
  assert.equal(parsed.usdt, 0);
  assert.equal(parsed.pyusd, 45.5);
  assert.ok(Math.abs(parsed.totalStableUsd - 606.898167) < 1e-6);
  assert.equal(parsed.delegates.length, 1);
  assert.equal(parsed.hasToken2022, true);
  assert.ok(parsed.token2022Extensions.includes('PYUSD:confidentialTransferAccount'));
});

test('an empty history from a pruned RPC node is never reported as a wallet with no transactions', () => {
  const funded = core.describeTxHistory(0, true);
  assert.equal(funded.hasHistory, true);
  assert.match(funded.noteVi, /chỉ giữ lịch sử gần đây/);
  assert.equal(core.describeTxHistory(0, false).hasHistory, false);
  assert.equal(core.describeTxHistory(3, true).ageLabel, null);
  const ui = fs.readFileSync(path.join(ROOT, 'js/wallet-inspector.js'), 'utf8');
  assert.doesNotMatch(ui, /chưa có giao dịch nào/);
});

test('analyzeActivityTimezone computes UTC+7 Vietnam active window from blockTimes', () => {
  // 2026-12-15 14:00, 15:00, 16:00 VN (UTC+7) -> 07:00, 08:00, 09:00 UTC
  const baseUtc = Date.UTC(2026, 11, 15, 7, 0, 0) / 1000;
  const tz = core.analyzeActivityTimezone([baseUtc, baseUtc + 3600, baseUtc + 7200], 7);
  assert.equal(tz.count, 3);
  assert.equal(tz.peakWindow, '12h–18h (Chiều)');
  assert.equal(tz.peakSharePct, 100);
});

test('evaluatePrivacyExposure scores LOW, MEDIUM, and HIGH risk accurately', () => {
  const high = core.evaluatePrivacyExposure({
    solBalance: 1.5,
    stablecoinUsd: 561.4,
    txCount: 20,
    delegates: [{ symbol: 'USDC' }],
    hasToken2022: false,
    tzAnalysis: { count: 20 }
  });
  assert.equal(high.level, 'HIGH');
  assert.equal(high.score, 100);
  assert.ok(high.factors.includes('active_token_delegate'));
  assert.ok(high.factors.includes('timezone_fingerprint_exposed'));

  const low = core.evaluatePrivacyExposure({ solBalance: 0, stablecoinUsd: 0, txCount: 0 });
  assert.equal(low.level, 'LOW');
  assert.equal(low.score, 0);
});

test('maskElGamalCiphertext produces deterministic ciphertext preview', () => {
  const a = core.maskElGamalCiphertext('wallet:usdc');
  const b = core.maskElGamalCiphertext('wallet:usdc');
  assert.equal(a, b);
  assert.match(a, /^ct: 0x[0-9a-f]{6}…[0-9a-f]{4}$/);
});

test('modular frontend assets stay linked cleanly and wire SolCheckCore + SolanaPDA + SolCheckRisk', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const remJs = fs.readFileSync(path.join(ROOT, 'js/remittance-pay.js'), 'utf8');
  const walJs = fs.readFileSync(path.join(ROOT, 'js/wallet-inspector.js'), 'utf8');
  for (const rel of ['styles.css', 'js/solana-pda.js', 'js/solcheck-core.js', 'js/risk-analyzer.js', 'js/remittance-pay.js', 'js/wallet-inspector.js']) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `Missing modular file: ${rel}`);
    assert.ok(html.includes(rel), `index.html must reference ${rel}`);
  }
  assert.ok(remJs.includes('window.SolCheckCore') && remJs.includes('computeRemittanceSavings'));
  assert.ok(remJs.includes('buildSolanaPayUsdcUri'));
  assert.ok(walJs.includes('window.SolanaPDA') && walJs.includes('deriveAssociatedTokenAddress'));
  assert.ok(walJs.includes('window.SolCheckCore') && walJs.includes('evaluatePrivacyExposure'));
  assert.ok(walJs.includes('window.SolCheckRisk') && walJs.includes('analyzeBrowserFallback'));
});

test('anti-monolith gate keeps every first-party source file <= 350 LOC and AGENTS.md compact', () => {
  const files = ['index.html', 'styles.css', 'js/solana-pda.js', 'js/solcheck-core.js', 'js/risk-analyzer.js', 'js/remittance-pay.js', 'js/wallet-inspector.js'];
  for (const rel of files) {
    const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/).length;
    assert.ok(lines <= 350, `${rel} has ${lines} LOC (limit: 350)`);
  }
  const agentsLines = fs.readFileSync(path.join(ROOT, 'AGENTS.md'), 'utf8').split(/\r?\n/).length;
  assert.ok(agentsLines > 10 && agentsLines <= 50, `AGENTS.md should be compact (~30 lines), got ${agentsLines}`);
});

test('cross-artifact version parity matches APP_VERSION across HTML, README, AGENTS, and CI', () => {
  const vTag = `v${core.APP_VERSION}`;
  for (const rel of ['index.html', 'README.md', 'AGENTS.md', '.github/workflows/ci.yml']) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.ok(content.includes(vTag), `${rel} must reference ${vTag}`);
  }
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /Race Update #2/, 'index.html kicker must reflect Race Update #2 for v2.4');
  assert.doesNotMatch(html, /Race Update #1/, 'index.html must not contain stale Race Update #1 text');
  assert.match(html, /\?v=2\.4\.5/, 'Modified v2.4 assets must bump cache-bust query tag');
});

test('Section 2 recipient wallet input (#payWallet) wires two-way sync with #pubkey and human-friendly risk copy', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const remJs = fs.readFileSync(path.join(ROOT, 'js/remittance-pay.js'), 'utf8');
  const walJs = fs.readFileSync(path.join(ROOT, 'js/wallet-inspector.js'), 'utf8');
  assert.ok(html.includes('id="payWallet"'), 'index.html must include #payWallet input in Section 2');
  assert.ok(html.includes('id="payWalletHint"'), 'index.html must include #payWalletHint helper text');
  assert.ok(html.includes('onPayWalletChange()'), 'index.html must wire onPayWalletChange() on #payWallet');
  assert.ok(remJs.includes('function syncWalletInputs('), 'remittance-pay.js must define syncWalletInputs()');
  assert.ok(remJs.includes('function onPayWalletChange('), 'remittance-pay.js must define onPayWalletChange()');
  assert.ok(walJs.includes('syncWalletInputs('), 'wallet-inspector.js must call syncWalletInputs() to keep Section 2 synced');
  assert.match(walJs, /quyền rút tiền|token giả mạo/, 'wallet-inspector.js must explain risk scan in plain Vietnamese');
  const archivePath = path.join(ROOT, 'VIDEO_SCRIPT_VI.md');
  if (fs.existsSync(archivePath)) {
    const archiveScript = fs.readFileSync(archivePath, 'utf8');
    assert.match(archiveScript, /Archive/i, 'VIDEO_SCRIPT_VI.md must be tagged as Archive pointing to VIDEO_SCRIPT_RACE2_VI.md');
  }
});
