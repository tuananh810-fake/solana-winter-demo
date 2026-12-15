/**
 * Pure deterministic SPL Spam Token & Risky Delegate Analyzer for SolCheck VN v2.4.
 * Supports full Helius Free DAS payloads (via Cloudflare Worker proxy) and
 * 100% browser RPC fallback (Zero-Key Ed25519 ATA PDA stablecoin checks).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.SolCheckRisk = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const VERIFIED_MINTS = {
    EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: 'USDC',
    Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: 'USDT',
    '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo': 'PYUSD',
    So11111111111111111111111111111111111111112: 'WSOL',
    JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: 'JUP',
    DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: 'BONK',
    J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn: 'JITOSOL',
    mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So: 'MSOL',
    '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R': 'RAY',
    EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm: 'WIF'
  };
  const MAJOR_STABLES = new Set([
    'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
    '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo'
  ]);
  const PROTECTED_SYMBOLS = new Set(['USDC', 'USDT', 'PYUSD', 'SOL', 'WSOL', 'JUP', 'BONK', 'JITOSOL', 'MSOL', 'RAY', 'WIF']);
  const PHISHING_URL_RE = /(https?:\/\/|t\.me\/|\b[a-z0-9-]{2,}\.(xyz|io|com|org|app|gg|site|net|fi|pro|vip|claim|airdrop)\b)/i;
  const PHISHING_LURE_RE = /\b(claim|airdrop|voucher|reward|redeem|bonus|gift|winner|free\s*usdc|free\s*sol|unlock\s*drop)\b/i;
  const MARKUP_RE = /<[^>]+>|javascript:|onerror\s*=|onload\s*=/i;

  function sanitizeLabel(val, maxLen = 48) {
    return String(val ?? '').replace(/[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E]/g, '').trim().slice(0, maxLen);
  }
  function normalizeSymbol(sym) {
    return sanitizeLabel(sym, 24).replace(/^\$+/, '').replace(/\s+/g, '').toUpperCase();
  }
  function isAllowedProxyUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return false;
    try {
      const u = new URL(trimmed);
      if (u.username || u.password) return false;
      if (u.protocol === 'https:') return Boolean(u.hostname);
      return u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1');
    } catch { return false; }
  }
  function toUiAmount(rawAmount, decimals) {
    const raw = Number(rawAmount);
    if (!Number.isFinite(raw) || raw <= 0) return 0;
    const dec = Number.isInteger(decimals) && decimals >= 0 && decimals <= 18 ? decimals : 0;
    return raw / Math.pow(10, dec);
  }

  function classifyDelegateRisk({ mint = '', symbol = '', delegate = '', balance = 0, delegatedAmount = null }) {
    const isMajorStable = MAJOR_STABLES.has(mint) || ['USDC', 'USDT', 'PYUSD'].includes(normalizeSymbol(symbol));
    const isVerified = Boolean(VERIFIED_MINTS[mint]) || isMajorStable;
    const bal = Number(balance) || 0;
    const delAmt = delegatedAmount === null || delegatedAmount === undefined ? null : Number(delegatedAmount);
    let severity = 'MEDIUM';
    let reasonVi = 'Ủy quyền tồn dư (0 token) — nên thu hồi cho sạch ví.';

    if (isMajorStable && (delAmt === null || delAmt > 0)) {
      severity = 'CRITICAL';
      reasonVi = 'Quyền delegate đang mở trên stablecoin chính — rủi ro bị rút tiền tự động!';
    } else if (bal > 0 && delAmt !== null && delAmt >= bal) {
      severity = 'CRITICAL';
      reasonVi = 'Ủy quyền toàn bộ số dư (100% / không giới hạn) cho bên thứ ba.';
    } else if (isVerified && delAmt !== null && delAmt >= 100) {
      severity = 'CRITICAL';
      reasonVi = 'Hạn mức ủy quyền lớn trên token có giá trị.';
    } else if ((delAmt !== null && delAmt > 0) || (delAmt === null && bal > 0)) {
      severity = 'HIGH';
      reasonVi = 'Đang cấp quyền chi tiêu (delegate) cho địa chỉ bên ngoài.';
    }
    return {
      mint: sanitizeLabel(mint, 64),
      symbol: sanitizeLabel(symbol || VERIFIED_MINTS[mint] || 'UNKNOWN', 24),
      delegate: sanitizeLabel(delegate, 64),
      balance: bal,
      delegatedAmount: delAmt,
      severity,
      reasonVi
    };
  }

  function detectSpamSignals(asset, isFrozen = false) {
    const mint = sanitizeLabel(asset?.mint || asset?.id, 64);
    if (VERIFIED_MINTS[mint]) return [];
    const name = sanitizeLabel(asset?.name, 80);
    const symbol = sanitizeLabel(asset?.symbol, 24);
    const desc = sanitizeLabel(asset?.description, 160);
    const normSym = normalizeSymbol(symbol);
    const combined = `${name} ${symbol} ${desc}`;
    const signals = [];

    if (MARKUP_RE.test(combined)) {
      signals.push({ code: 'suspicious_markup', severity: 'HIGH', labelVi: 'Chứa mã HTML/XSS đáng ngờ trong metadata' });
    }
    if (PHISHING_URL_RE.test(combined) || PHISHING_LURE_RE.test(combined)) {
      signals.push({ code: 'phishing_url_or_lure', severity: 'HIGH', labelVi: 'Tên/mô tả chứa link hoặc mồi câu airdrop/claim giả' });
    }
    if (normSym && PROTECTED_SYMBOLS.has(normSym) && VERIFIED_MINTS[mint] !== normSym) {
      signals.push({ code: 'symbol_impersonation', severity: 'HIGH', labelVi: `Giả mạo ký hiệu ${normSym} (sai địa chỉ mint gốc)` });
    }
    if (isFrozen) {
      signals.push({ code: 'frozen_honeypot', severity: 'MEDIUM', labelVi: 'Tài khoản token bị đóng băng (frozen / honeypot)' });
    }
    const price = Number(asset?.pricePerToken || 0);
    const decimals = Number(asset?.decimals ?? 0);
    const bal = Number(asset?.uiBalance ?? 0);
    if (!(price > 0) && ((decimals === 0 && bal > 0 && bal <= 10) || (!name && !symbol))) {
      signals.push({ code: 'unpriced_dust_mint', severity: 'MEDIUM', labelVi: 'Token rác/dust không có giá thị trường hoặc thiếu metadata' });
    }
    return signals;
  }

  function computeScoreAndLabel(spamTokens, riskyDelegates, frozenTokens) {
    let score = 0;
    for (const d of riskyDelegates) score += d.severity === 'CRITICAL' ? 45 : d.severity === 'HIGH' ? 30 : 15;
    let hiSpam = 0;
    let medSpam = 0;
    for (const t of spamTokens) {
      if (t.riskLevel === 'HIGH') hiSpam = Math.min(40, hiSpam + 20);
      else medSpam = Math.min(20, medSpam + 10);
    }
    score = Math.min(100, score + hiSpam + medSpam + Math.min(20, frozenTokens.length * 10));
    const riskLevel = score >= 60 ? 'HIGH' : score >= 20 ? 'MEDIUM' : 'LOW';
    const labelVi = riskLevel === 'HIGH' ? `Nguy hiểm (${score}/100)` : riskLevel === 'MEDIUM' ? `Cần chú ý (${score}/100)` : `Sạch (${score}/100)`;
    return { riskScore: score, riskLevel, labelVi };
  }

  function analyzeHeliusDasPayload(payload = {}) {
    const byMint = new Map();
    for (const a of (Array.isArray(payload.assets) ? payload.assets : [])) {
      const mint = sanitizeLabel(a?.mint || a?.id, 64);
      if (!mint) continue;
      const decimals = Number.isInteger(a?.decimals) ? a.decimals : 0;
      const uiBal = a?.uiBalance !== undefined ? Number(a.uiBalance) : toUiAmount(a?.balance, decimals);
      byMint.set(mint, {
        mint, symbol: sanitizeLabel(a?.symbol || VERIFIED_MINTS[mint] || '', 24),
        name: sanitizeLabel(a?.name || '', 80), description: sanitizeLabel(a?.description || '', 160),
        decimals, uiBalance: Number.isFinite(uiBal) ? uiBal : 0, pricePerToken: Number(a?.pricePerToken || 0),
        delegate: a?.delegate ? sanitizeLabel(a.delegate, 64) : null,
        delegatedAmount: a?.delegatedAmount ?? null, frozen: Boolean(a?.frozen)
      });
    }
    for (const acc of (Array.isArray(payload.tokenAccounts) ? payload.tokenAccounts : [])) {
      const mint = sanitizeLabel(acc?.mint, 64);
      if (!mint) continue;
      const existing = byMint.get(mint);
      const decimals = existing ? existing.decimals : (Number.isInteger(acc?.decimals) ? acc.decimals : 0);
      const uiBal = toUiAmount(acc?.amount, decimals);
      const uiDel = acc?.delegated_amount !== undefined && acc?.delegated_amount !== null ? toUiAmount(acc.delegated_amount, decimals) : null;
      const entry = existing || {
        mint, symbol: VERIFIED_MINTS[mint] || '', name: '', description: '', decimals,
        uiBalance: uiBal, pricePerToken: 0, delegate: null, delegatedAmount: null, frozen: false
      };
      if (uiBal > entry.uiBalance) entry.uiBalance = uiBal;
      if (acc?.frozen) entry.frozen = true;
      if (acc?.delegate) { entry.delegate = sanitizeLabel(acc.delegate, 64); entry.delegatedAmount = uiDel; }
      byMint.set(mint, entry);
    }

    const riskyDelegates = [];
    const frozenTokens = [];
    const spamTokens = [];
    const seenDel = new Set();
    for (const item of byMint.values()) {
      if (item.delegate && !seenDel.has(`${item.mint}:${item.delegate}`)) {
        seenDel.add(`${item.mint}:${item.delegate}`);
        riskyDelegates.push(classifyDelegateRisk({
          mint: item.mint, symbol: item.symbol, delegate: item.delegate, balance: item.uiBalance, delegatedAmount: item.delegatedAmount
        }));
      }
      if (item.frozen && !VERIFIED_MINTS[item.mint]) {
        frozenTokens.push({ mint: item.mint, symbol: item.symbol || 'UNKNOWN', name: item.name || item.mint.slice(0, 8) });
      }
      const signals = detectSpamSignals(item, item.frozen);
      if (signals.length) {
        spamTokens.push({
          mint: item.mint, symbol: item.symbol || 'UNKNOWN', name: item.name || '(Không có tên)',
          uiBalance: item.uiBalance, riskLevel: signals.some((s) => s.severity === 'HIGH') ? 'HIGH' : 'MEDIUM', signals
        });
      }
    }

    const rank = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
    riskyDelegates.sort((a, b) => (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9));
    spamTokens.sort((a, b) => (rank[a.riskLevel] ?? 9) - (rank[b.riskLevel] ?? 9));
    const { riskScore, riskLevel, labelVi } = computeScoreAndLabel(spamTokens, riskyDelegates, frozenTokens);
    const totalScannedTokens = byMint.size;
    const summaryVi = (spamTokens.length || riskyDelegates.length)
      ? `Helius DAS quét ${totalScannedTokens} SPL token: phát hiện ${spamTokens.length} token rác/giả mạo và ${riskyDelegates.length} quyền delegate rủi ro.`
      : `Helius DAS quét ${totalScannedTokens} SPL token: sạch (0 token rác, 0 delegate rủi ro).`;
    return {
      mode: payload.source === 'demo-fixture' ? 'demo-fixture' : 'helius-das-proxy',
      scannedAt: payload.scannedAt || new Date().toISOString(),
      totalScannedTokens, spamTokens, riskyDelegates, frozenTokens, riskScore, riskLevel, labelVi, summaryVi
    };
  }

  function analyzeBrowserFallback(stableParsed = {}) {
    const balances = { USDC: Number(stableParsed.usdc || 0), USDT: Number(stableParsed.usdt || 0), PYUSD: Number(stableParsed.pyusd || 0) };
    const mintBySym = {
      USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      USDT: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
      PYUSD: '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo'
    };
    const riskyDelegates = (stableParsed.delegates || []).map((d) => classifyDelegateRisk({
      mint: mintBySym[d.symbol] || '', symbol: d.symbol, delegate: d.delegate, balance: balances[d.symbol] || 0, delegatedAmount: Number(d.amount || 0)
    }));
    const { riskScore, riskLevel, labelVi } = computeScoreAndLabel([], riskyDelegates, []);
    const summaryVi = riskyDelegates.length
      ? `Browser RPC fallback (3 ATA stablecoin): phát hiện ${riskyDelegates.length} quyền delegate rủi ro trên USDC/USDT/PYUSD!`
      : 'Browser RPC fallback (GitHub Pages tĩnh): 3 ATA USDC/USDT/PYUSD sạch (0 delegate). Nối Cloudflare Worker proxy để quét toàn bộ SPL token rác.';
    return {
      mode: 'browser-rpc-fallback', scannedAt: new Date().toISOString(), totalScannedTokens: 3,
      spamTokens: [], riskyDelegates, frozenTokens: [], riskScore, riskLevel, labelVi, summaryVi
    };
  }

  const DEMO_DAS_SAMPLE = {
    source: 'demo-fixture',
    scannedAt: '2026-12-16T00:00:00.000Z',
    assets: [
      { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', symbol: 'USDC', name: 'USD Coin', decimals: 6, balance: 561400000, pricePerToken: 1.0, delegate: null, frozen: false },
      { mint: 'FakeUsdc11111111111111111111111111111111111', symbol: 'USDC', name: 'USDC Voucher — Claim at sol-drop.xyz', description: 'Visit https://sol-drop.xyz to claim 2000 USDC reward', decimals: 0, balance: 1, pricePerToken: 0, delegate: null, frozen: true },
      { mint: 'SpamDrop22222222222222222222222222222222222', symbol: 'JUP-DROP', name: 'JUP Airdrop Bonus Voucher', description: 'Redeem free airdrop bonus now', decimals: 0, balance: 5, pricePerToken: 0, delegate: null, frozen: false }
    ],
    tokenAccounts: [
      { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', amount: 561400000, decimals: 6, delegate: 'Drainer999999999999999999999999999999999999', delegated_amount: 561400000, frozen: false }
    ]
  };

  return {
    VERIFIED_MINTS, PROTECTED_SYMBOLS, sanitizeLabel, isAllowedProxyUrl,
    classifyDelegateRisk, detectSpamSignals, analyzeHeliusDasPayload, analyzeBrowserFallback, DEMO_DAS_SAMPLE
  };
});
