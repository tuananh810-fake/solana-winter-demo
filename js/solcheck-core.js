/**
 * Pure deterministic domain core for SolCheck VN v2.4.
 * Single source of truth used by both Browser runtime and Node.js unit tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SolCheckCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const APP_VERSION = '2.4';
  const TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
  const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
  const ASSOCIATED_TOKEN_PROGRAM_ID = 'ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL';
  const USDC_MINT_MAINNET = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
  const USDT_MINT_MAINNET = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
  const PYUSD_MINT_MAINNET = '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo';
  const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

  const STABLECOIN_SPECS = [
    { symbol: 'USDC', mint: USDC_MINT_MAINNET, programId: TOKEN_PROGRAM_ID, isToken2022: false },
    { symbol: 'USDT', mint: USDT_MINT_MAINNET, programId: TOKEN_PROGRAM_ID, isToken2022: false },
    { symbol: 'PYUSD', mint: PYUSD_MINT_MAINNET, programId: TOKEN_2022_PROGRAM_ID, isToken2022: true }
  ];

  function isValidSolanaAddress(addr) {
    return BASE58_RE.test(String(addr || '').trim());
  }

  function computeRemittanceSavings({
    amountUsd = 300,
    fxVnd = 26500,
    swiftFeeUsd = 30,
    wisePct = 0.025,
    solanaFeeUsd = 0.0005,
    offrampPct = 0, // % mất khi bán USDC lấy VND (chênh giá P2P + phí sàn), người dùng tự nhập
    cyclesPerYear = 12
  } = {}) {
    const gross = Math.max(0, Number(amountUsd) || 0);
    const rate = Math.max(1, Number(fxVnd) || 26500);
    const swiftFee = gross > 0 ? Math.min(gross, swiftFeeUsd) : 0;
    const wiseFee = gross > 0 ? gross * wisePct : 0;
    const offrampShare = Math.min(1, Math.max(0, Number(offrampPct) || 0) / 100);
    const solFee = gross > 0 ? Math.min(gross, solanaFeeUsd) : 0;
    const offrampFee = (gross - solFee) * offrampShare;

    const swiftNetUsd = Math.max(0, gross - swiftFee);
    const wiseNetUsd = Math.max(0, gross - wiseFee);
    const solNetUsd = Math.max(0, gross - solFee - offrampFee);
    // Có thể âm: khi đó USDC đắt hơn SWIFT và giao diện phải nói thẳng.
    const savedVsSwiftUsd = solNetUsd - swiftNetUsd;
    const savedVsWiseUsd = solNetUsd - wiseNetUsd;
    const pctSavedVsSwift = gross > 0 ? Number(((savedVsSwiftUsd / gross) * 100).toFixed(1)) : 0;

    return {
      grossUsd: gross,
      fxVnd: rate,
      swiftFeeUsd: swiftFee,
      wiseFeeUsd: wiseFee,
      solanaFeeUsd: solFee,
      offrampFeeUsd: offrampFee,
      swiftNetVnd: Math.round(swiftNetUsd * rate),
      wiseNetVnd: Math.round(wiseNetUsd * rate),
      solanaNetVnd: Math.round(solNetUsd * rate),
      savedVsSwiftVnd: Math.round(savedVsSwiftUsd * rate),
      savedVsWiseVnd: Math.round(savedVsWiseUsd * rate),
      annualSavedVsSwiftVnd: Math.round(savedVsSwiftUsd * rate * cyclesPerYear),
      pctSavedVsSwift
    };
  }

  function buildSolanaPayUsdcUri({
    recipient,
    amountUsd,
    label = 'SolCheck VN',
    message = '',
    memo = ''
  }) {
    const cleanAddr = String(recipient || '').trim();
    if (!isValidSolanaAddress(cleanAddr)) {
      throw new Error('Invalid Solana base58 address');
    }
    const amt = Number(amountUsd);
    if (!Number.isFinite(amt) || amt <= 0) {
      throw new Error('Amount must be positive');
    }
    const params = [
      `amount=${encodeURIComponent(amt.toFixed(2))}`,
      `spl-token=${USDC_MINT_MAINNET}`,
      `label=${encodeURIComponent(String(label || 'SolCheck VN').trim())}`
    ];
    const cleanMsg = String(message || '').trim();
    const cleanMemo = String(memo || '').trim();
    if (cleanMsg) params.push(`message=${encodeURIComponent(cleanMsg)}`);
    if (cleanMemo) params.push(`memo=${encodeURIComponent(cleanMemo)}`);
    return `solana:${cleanAddr}?${params.join('&')}`;
  }

  function parseStablecoinAccounts(accountValues, specs = STABLECOIN_SPECS) {
    const balances = { USDC: 0, USDT: 0, PYUSD: 0 };
    const delegates = [];
    const token2022Extensions = [];

    (accountValues || []).forEach((acc, idx) => {
      const spec = specs[idx];
      if (!acc || !spec) return;
      const info = acc?.data?.parsed?.info;
      if (!info) return;
      const uiAmt = Number(info?.tokenAmount?.uiAmount || 0);
      balances[spec.symbol] = Number.isFinite(uiAmt) ? uiAmt : 0;
      if (info.delegate) {
        delegates.push({
          symbol: spec.symbol,
          delegate: String(info.delegate),
          amount: Number(info?.delegatedAmount?.uiAmount || 0)
        });
      }
      if (Array.isArray(info.extensions) && info.extensions.length > 0) {
        info.extensions.forEach((ext) => {
          if (ext?.extension) token2022Extensions.push(`${spec.symbol}:${ext.extension}`);
        });
      }
    });

    const totalStableUsd = balances.USDC + balances.USDT + balances.PYUSD;
    return {
      usdc: balances.USDC,
      usdt: balances.USDT,
      pyusd: balances.PYUSD,
      totalStableUsd,
      delegates,
      hasToken2022: balances.PYUSD > 0 || token2022Extensions.length > 0,
      token2022Extensions
    };
  }

  const MIN_TZ_SAMPLE = 5;

  function analyzeActivityTimezone(blockTimes, utcOffsetHours = 7) {
    const valid = (blockTimes || []).map(Number).filter((t) => Number.isFinite(t) && t > 0);
    if (!valid.length) {
      return { count: 0, peakWindow: 'Chưa có dữ liệu', uniqueHours: 0, summary: 'Chưa có dấu vết múi giờ.' };
    }
    const buckets = [
      { label: '00h–06h (Đêm)', count: 0 },
      { label: '06h–12h (Sáng)', count: 0 },
      { label: '12h–18h (Chiều)', count: 0 },
      { label: '18h–24h (Tối)', count: 0 }
    ];
    const hourSet = new Set();
    for (const ts of valid) {
      const shifted = new Date((ts + utcOffsetHours * 3600) * 1000);
      const h = shifted.getUTCHours();
      hourSet.add(h);
      buckets[Math.floor(h / 6)].count++;
    }
    const peak = buckets.reduce((a, b) => (b.count > a.count ? b : a), buckets[0]);
    const pct = Math.round((peak.count / valid.length) * 100);
    return {
      count: valid.length,
      peakWindow: peak.label,
      peakSharePct: pct,
      uniqueHours: hourSet.size,
      reliable: valid.length >= MIN_TZ_SAMPLE,
      summary: valid.length >= MIN_TZ_SAMPLE
        ? `${peak.label} (${pct}% trong ${valid.length} giao dịch gần nhất, UTC+${utcOffsetHours})`
        : `Mới đọc được ${valid.length} giao dịch, chưa đủ để kết luận khung giờ (cần ít nhất ${MIN_TZ_SAMPLE}).`
    };
  }

  function evaluatePrivacyExposure({
    solBalance = 0,
    usdcBalance = 0,
    stablecoinUsd = null,
    txCount = 0,
    delegates = [],
    hasToken2022 = false,
    tzAnalysis = null
  } = {}) {
    const stable = stablecoinUsd !== null ? Number(stablecoinUsd) : Number(usdcBalance) || 0;
    const sol = Number(solBalance) || 0;
    const factors = [];
    let score = 0;

    if (sol > 0 || stable > 0) {
      factors.push('public_balance_visible');
      score += 30;
    }
    if (txCount > 0) {
      factors.push('tx_graph_linkable');
      score += 25;
    }
    if (stable >= 100) {
      factors.push('payroll_amount_identifiable');
      score += 20;
    }
    if (tzAnalysis && tzAnalysis.count >= MIN_TZ_SAMPLE) {
      factors.push('timezone_fingerprint_exposed');
      score += 15;
    }
    if (Array.isArray(delegates) && delegates.length > 0) {
      factors.push('active_token_delegate');
      score += 20;
    }
    if (!hasToken2022 && (stable > 0 || txCount > 0)) {
      factors.push('legacy_spl_plaintext');
      score += 10;
    }

    score = Math.min(100, score);
    const level = score >= 65 ? 'HIGH' : score >= 25 ? 'MEDIUM' : 'LOW';
    const labelVi = level === 'HIGH'
      ? `Cao (${score}/100)`
      : level === 'MEDIUM'
        ? `Trung bình (${score}/100)`
        : `Thấp (${score}/100)`;

    return { level, score, labelVi, factors };
  }

  function maskElGamalCiphertext(seedStr) {
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b1;
    const s = String(seedStr || 'solcheck');
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    }
    const hex = h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
    return `ct: 0x${hex.slice(0, 6)}…${hex.slice(-4)}`;
  }

  /**
   * Máy chủ RPC miễn phí chỉ giữ lịch sử gần đây, nên danh sách rỗng không có nghĩa là ví chưa từng giao dịch.
   * Ví đang có tiền thì chắc chắn từng nhận ít nhất một giao dịch.
   */
  function describeTxHistory(sigCount, holdsFunds) {
    if (sigCount > 0) return { hasHistory: true, ageLabel: null, noteVi: '' };
    return holdsFunds
      ? { hasHistory: true, ageLabel: 'Không thấy gần đây', noteVi: 'Máy chủ miễn phí chỉ giữ lịch sử gần đây và không có giao dịch nào của ví này. Ví đang có tiền nên chắc chắn từng có giao dịch. Bấm "Mở trên Solscan" để xem đầy đủ.' }
      : { hasHistory: false, ageLabel: 'Không thấy gần đây', noteVi: 'Không thấy giao dịch nào trong lịch sử gần đây mà máy chủ miễn phí còn giữ. Bấm "Mở trên Solscan" để xem đầy đủ.' };
  }

  return {
    APP_VERSION,
    TOKEN_PROGRAM_ID,
    TOKEN_2022_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID,
    USDC_MINT_MAINNET,
    USDT_MINT_MAINNET,
    PYUSD_MINT_MAINNET,
    BASE58_RE,
    STABLECOIN_SPECS,
    isValidSolanaAddress,
    computeRemittanceSavings,
    buildSolanaPayUsdcUri,
    parseStablecoinAccounts,
    analyzeActivityTimezone,
    evaluatePrivacyExposure,
    describeTxHistory,
    maskElGamalCiphertext
  };
});
