/**
 * Pure deterministic domain math for SolCheck VN v2.2 (usable in both Browser and Node.js tests).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.SolCheckCore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const USDC_MINT_MAINNET = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

  function computeRemittanceSavings({ amountUsd = 300, fxVnd = 25400, swiftFeeUsd = 30, wisePct = 0.025, solanaFeeUsd = 0.0005 }) {
    const gross = Math.max(0, Number(amountUsd) || 0);
    const rate = Math.max(1, Number(fxVnd) || 25400);
    const swiftNetUsd = Math.max(0, gross - swiftFeeUsd);
    const wiseNetUsd = Math.max(0, gross * (1 - wisePct));
    const solNetUsd = Math.max(0, gross - solanaFeeUsd);
    const savedVsSwiftUsd = Math.max(0, solNetUsd - swiftNetUsd);
    const savedVsWiseUsd = Math.max(0, solNetUsd - wiseNetUsd);
    return {
      grossUsd: gross,
      swiftNetVnd: Math.round(swiftNetUsd * rate),
      wiseNetVnd: Math.round(wiseNetUsd * rate),
      solanaNetVnd: Math.round(solNetUsd * rate),
      savedVsSwiftVnd: Math.round(savedVsSwiftUsd * rate),
      savedVsWiseVnd: Math.round(savedVsWiseUsd * rate),
      annualSavedVsSwiftVnd: Math.round(savedVsSwiftUsd * rate * 12)
    };
  }

  function buildSolanaPayUsdcUri({ recipient, amountUsd, label = 'SolCheck VN Invoice', message = '' }) {
    const cleanAddr = String(recipient || '').trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(cleanAddr)) {
      throw new Error('Invalid Solana base58 address');
    }
    const amt = Number(amountUsd);
    if (!Number.isFinite(amt) || amt <= 0) {
      throw new Error('Amount must be positive');
    }
    const params = [
      `amount=${encodeURIComponent(amt.toFixed(2))}`,
      `spl-token=${USDC_MINT_MAINNET}`,
      `label=${encodeURIComponent(label)}`
    ];
    if (message) params.push(`message=${encodeURIComponent(message)}`);
    return `solana:${cleanAddr}?${params.join('&')}`;
  }

  function evaluatePrivacyExposure({ solBalance = 0, usdcBalance = 0, txCount = 0 }) {
    const factors = [];
    if (solBalance > 0 || usdcBalance > 0) factors.push('public_balance_visible');
    if (txCount > 0) factors.push('tx_graph_linkable');
    if (usdcBalance >= 100) factors.push('payroll_amount_identifiable');
    const level = factors.length >= 3 ? 'HIGH' : factors.length >= 1 ? 'MEDIUM' : 'LOW';
    return { level, score: Math.min(100, factors.length * 34), factors };
  }

  return {
    USDC_MINT_MAINNET,
    computeRemittanceSavings,
    buildSolanaPayUsdcUri,
    evaluatePrivacyExposure
  };
});
