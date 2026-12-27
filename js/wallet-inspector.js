/**
 * Live Solana Mainnet Wallet Inspector, Zero-Key Deterministic ATA PDA Lookup,
 * Helius DAS Worker Proxy with 100% Browser RPC Fallback, and Token-2022 Confidential Simulator.
 */
let lastAuditSnapshot = null;
let confidentialPreviewMode = false;
let demoDasPreviewMode = false;
const walletCache = new Map();
const CACHE_TTL_MS = 30000;

function getConfiguredProxyUrl() {
  const raw = (document.getElementById("proxyUrlInput")?.value || window.SOLCHECK_PROXY_URL || "").trim().replace(/\/+$/, "");
  if (!raw) return "";
  return window.SolCheckRisk?.isAllowedProxyUrl(raw) ? raw : null;
}

function getActiveRpcEndpoints() {
  const heliusKey = (document.getElementById("heliusKeyInput")?.value || "").trim();
  return heliusKey ? [`https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(heliusKey)}`, ...RPC_ENDPOINTS] : RPC_ENDPOINTS;
}

function loadPresetWallet(key, btn) {
  syncWalletInputs(PRESET_WALLETS[key], "preset");
  document.querySelectorAll("#walletPresets .chip").forEach((b) => b.classList.remove("active"));
  if (btn) btn.classList.add("active");
  inspectWallet();
}

async function copyAddress() {
  const val = document.getElementById("pubkey").value.trim();
  if (val) await copyTextSafe(val, "Đã copy địa chỉ ví.");
}

async function connectPhantom() {
  if (window.solana && window.solana.isPhantom) {
    try {
      const resp = await window.solana.connect();
      syncWalletInputs(resp.publicKey.toString(), "phantom");
      document.querySelectorAll("#walletPresets .chip").forEach((b) => b.classList.remove("active"));
      showToast("Đã lấy địa chỉ từ Phantom.", "ok");
      inspectWallet();
    } catch {
      setStatus("error", "Đã hủy kết nối Phantom");
      showToast("Bạn đã hủy yêu cầu kết nối ví Phantom.", "err");
    }
  } else {
    showToast("Trình duyệt này chưa có Phantom. Bạn dán địa chỉ ví vào ô cũng được.", "err");
  }
}

function setStatus(state, text) {
  document.getElementById("liveDot").className = "live-dot" + (state === "ok" ? "" : " " + state);
  document.getElementById("rpcStatus").textContent = text;
}

async function rpcFetch(method, params, timeoutMs = 8000) {
  let lastErr = null;
  for (const url of getActiveRpcEndpoints()) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      if (data.error) throw new Error(data.error.message || "RPC error");
      return { result: data.result, source: url.includes("helius") ? "Helius RPC" : "Mainnet" };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
    }
  }
  throw lastErr || new Error("RPC tạm thời quá tải");
}

async function fetchStablecoinAtas(pubkey) {
  const core = window.SolCheckCore;
  const ataAddresses = await Promise.all(
    core.STABLECOIN_SPECS.map((s) =>
      window.SolanaPDA.deriveAssociatedTokenAddress(pubkey, s.mint, s.programId, core.ASSOCIATED_TOKEN_PROGRAM_ID)
    )
  );
  const { result } = await rpcFetch("getMultipleAccounts", [ataAddresses, { encoding: "jsonParsed" }], 7000);
  return { ...core.parseStablecoinAccounts(result?.value || [], core.STABLECOIN_SPECS), ataAddresses };
}

async function fetchWorkerRiskOrFallback(pubkey, stable) {
  const riskMod = window.SolCheckRisk;
  const proxyUrl = getConfiguredProxyUrl();
  if (proxyUrl === null) {
    showToast("Địa chỉ Worker phải bắt đầu bằng https. Trang tạm kiểm tra 3 stablecoin.", "err");
    return riskMod.analyzeBrowserFallback(stable);
  }
  if (!proxyUrl) return riskMod.analyzeBrowserFallback(stable);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(`${proxyUrl}/api/v1/wallet-risk`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ wallet: pubkey }),
      signal: controller.signal
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error("HTTP " + res.status);
    return riskMod.analyzeHeliusDasPayload(await res.json());
  } catch {
    clearTimeout(timer);
    return { ...riskMod.analyzeBrowserFallback(stable), fallbackNote: "Worker không phản hồi, nên trang chỉ kiểm tra được 3 stablecoin." };
  }
}

function formatRelativeTime(unixSec) {
  if (!unixSec) return "Không rõ";
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - unixSec);
  if (diff < 60) return diff + " giây trước";
  if (diff < 3600) return Math.floor(diff / 60) + " phút trước";
  if (diff < 86400) return Math.floor(diff / 3600) + " giờ trước";
  return Math.floor(diff / 86400) + " ngày trước";
}

function setPrivacyPreviewMode(isConfidential) {
  confidentialPreviewMode = Boolean(isConfidential);
  document.querySelectorAll("#viewModeToggle .seg-btn").forEach((b) => {
    b.classList.toggle("active", (b.dataset.mode === "confidential") === confidentialPreviewMode);
  });
  if (lastAuditSnapshot) renderAuditSnapshot(lastAuditSnapshot);
}

function toggleDemoDasPreview() {
  demoDasPreviewMode = !demoDasPreviewMode;
  if (lastAuditSnapshot) renderAuditSnapshot(lastAuditSnapshot);
}

const SEVERITY_VI = { CRITICAL: "Nguy hiểm", HIGH: "Rủi ro cao", MEDIUM: "Nên xem lại" };

/** Câu trả lời chính: ai có quyền rút tiền, và ví có token giả mạo không. */
function renderRiskScanBox(liveRisk) {
  const box = document.getElementById("riskScanBox");
  if (!box || !window.SolCheckRisk) return;
  const risk = demoDasPreviewMode ? window.SolCheckRisk.analyzeHeliusDasPayload(window.SolCheckRisk.DEMO_DAS_SAMPLE) : liveRisk;
  const delegates = risk.riskyDelegates.length;
  const spam = risk.spamTokens.length;
  const onlyStables = risk.mode === "browser-rpc-fallback";
  const headline = delegates
    ? `Có ${delegates} địa chỉ khác được quyền rút tiền từ ví này`
    : onlyStables ? "Không ai khác có quyền rút USDC, USDT hay PYUSD của ví này" : "Không ai khác có quyền rút token của ví này";
  const scope = risk.mode === "demo-fixture"
    ? "Đây là ví giả, để bạn thấy cảnh báo trông thế nào."
    : onlyStables ? "Trang mới kiểm tra 3 đồng này. Các token khác trong ví chưa được quét." : `Đã quét ${risk.totalScannedTokens} token trong ví.`;
  const pill = (level) => `<span class="${level === "MEDIUM" ? "pill-warn" : "pill-err"}">${esc(SEVERITY_VI[level] || level)}</span>`;
  const rows = [
    ...risk.riskyDelegates.map((d) =>
      `<li class="risk-row"><div class="risk-row-main"><strong>${esc(d.symbol)}:</strong> ${esc(d.reasonVi)}<div class="risk-meta">Địa chỉ được rút: <span class="mono">${esc(d.delegate.slice(0, 8))}…${esc(d.delegate.slice(-6))}</span>${d.delegatedAmount !== null ? `, tối đa ${esc(d.delegatedAmount)}` : ""}</div></div>${pill(d.severity)}</li>`
    ),
    ...risk.spamTokens.slice(0, 5).map((t) =>
      `<li class="risk-row"><div class="risk-row-main"><strong>Token lạ ${esc(t.symbol)}</strong> (${esc(t.name)}): ${esc(t.signals.map((x) => x.labelVi).join("; "))}<div class="risk-meta">Mint: <span class="mono">${esc(t.mint.slice(0, 8))}…${esc(t.mint.slice(-6))}</span></div></div>${pill(t.riskLevel)}</li>`
    )
  ];
  const note = risk.fallbackNote ? `<p>${esc(risk.fallbackNote)}</p>` : "";
  const spamNote = spam ? `<p>Có ${spam} token giả mạo hoặc token rác. Đừng bấm vào link trong tên token.</p>` : "";
  box.innerHTML = `<div class="answer${delegates || spam ? " bad" : ""}"><strong>${esc(headline)}</strong><p>${esc(scope)}</p>${note}${spamNote}${rows.length ? `<ul class="risk-list">${rows.join("")}</ul>` : ""}<button type="button" class="btn" onclick="toggleDemoDasPreview()">${demoDasPreviewMode ? "Quay lại ví thật" : "Xem thử một ví có vấn đề"}</button></div>`;
}

function renderAuditSnapshot(snap) {
  const core = window.SolCheckCore;
  const { pubkey, sol, stable, sigs, history, tz, exposure, risk } = snap;
  const isConf = confidentialPreviewMode;
  const money = (v) => v.toLocaleString("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const cipher = (seed) => `<span class="cipher-pill">${esc(core.maskElGamalCiphertext(seed))}</span>`;
  const held = [["USDC", stable.usdc], ["USDT", stable.usdt], ["PYUSD", stable.pyusd]].filter(([, v]) => v > 0);
  const solText = `${sol.toLocaleString("vi-VN", { maximumFractionDigits: sol >= 1 ? 3 : 5 })} SOL`;
  const stableText = held.length ? held.map(([k, v]) => `${money(v)} ${k}`).join(" + ") : "0 USDC";

  document.getElementById("solscanWalletLink").href = `https://solscan.io/account/${encodeURIComponent(pubkey)}`;
  document.getElementById("metric2Label").textContent = held.length > 1 ? "Số dư stablecoin" : "Số dư USDC";
  document.getElementById("solBalance").innerHTML = isConf ? cipher(pubkey + ":sol") : esc(solText);
  document.getElementById("usdcBalance").innerHTML = isConf ? cipher(pubkey + ":usdc") : esc(stableText);
  document.getElementById("lastTxAge").textContent = history.ageLabel || formatRelativeTime(sigs[0].blockTime);
  document.getElementById("privacyLevel").textContent = isConf ? "Số tiền đã ẩn (mô phỏng)" : exposure.labelVi;

  document.getElementById("txContainer").innerHTML = !sigs.length
    ? `<p class="empty-state">${esc(history.noteVi)}</p>`
    : `<div class="table-wrap"><table><thead><tr><th>Giao dịch</th><th>Thời gian</th><th>Kết quả</th></tr></thead><tbody>${sigs.slice(0, 5).map((s) => {
      const sig = String(s.signature || "");
      return `<tr><td><a class="mono" target="_blank" rel="noopener" href="https://solscan.io/tx/${encodeURIComponent(sig)}">${esc(sig.slice(0, 10))}…${esc(sig.slice(-6))}</a></td><td>${esc(formatRelativeTime(s.blockTime))}</td><td>${s.err ? '<span class="pill-err">Thất bại</span>' : '<span class="pill-ok">Thành công</span>'}</td></tr>`;
    }).join("")}</tbody></table></div>`;

  document.getElementById("exposureBox").innerHTML = `<p>Các thông tin trên công khai cho cả thế giới. Từ giờ giao dịch, người ta còn đoán được khi nào chủ ví hoạt động. Dấu vết múi giờ của ví này: ${esc(tz.summary)}</p>`;
  if (risk) renderRiskScanBox(risk);
}

async function copyAuditSummary() {
  if (!lastAuditSnapshot) return;
  const s = lastAuditSnapshot;
  const text = `SolCheck VN v${window.SolCheckCore.APP_VERSION} Audit — ${s.pubkey}\n• SOL: ${s.sol.toFixed(4)} SOL | Stablecoin (ATA PDA): $${s.stable.totalStableUsd.toFixed(2)}\n• Privacy Exposure: ${s.exposure.labelVi} | UTC+7 Pattern: ${s.tz.summary}\n• Risk Scan (${s.risk?.mode || "browser-rpc-fallback"}): ${s.risk?.labelVi || "Sạch"} | Spam: ${s.risk?.spamTokens?.length || 0} | Delegates: ${s.risk?.riskyDelegates?.length ?? s.stable.delegates.length}\n• Solscan: https://solscan.io/account/${s.pubkey}`;
  await copyTextSafe(text, "Đã copy kết quả.");
}

async function inspectWallet(forceRefresh = false) {
  const core = window.SolCheckCore;
  const pubkey = document.getElementById("pubkey").value.trim();
  const txBox = document.getElementById("txContainer");
  if (!core.isValidSolanaAddress(pubkey)) {
    setStatus("error", "Địa chỉ ví chưa đúng");
    showToast("Địa chỉ ví chưa đúng. Địa chỉ Solana dài 32 đến 44 ký tự.", "err");
    return;
  }
  const heliusActive = Boolean((document.getElementById("heliusKeyInput")?.value || "").trim());
  const cacheKey = `${pubkey}:${heliusActive ? "helius" : "pub"}:${getConfiguredProxyUrl() || "fallback"}`;
  const cached = walletCache.get(cacheKey);
  if (!forceRefresh && cached && (Date.now() - cached.ts) < CACHE_TTL_MS) {
    lastAuditSnapshot = cached.snap;
    renderSolanaPayQr();
    renderAuditSnapshot(cached.snap);
    setStatus("ok", "Đã kết nối Solana");
    return;
  }
  setStatus("loading", "Đang đọc dữ liệu...");
  try {
    const [balWrap, sigWrap, stable] = await Promise.all([
      rpcFetch("getBalance", [pubkey]),
      rpcFetch("getSignaturesForAddress", [pubkey, { limit: 20 }]),
      fetchStablecoinAtas(pubkey)
    ]);
    const risk = await fetchWorkerRiskOrFallback(pubkey, stable);
    const srcLabel = risk.mode === "helius-das-proxy" ? `${balWrap.source} + Helius DAS` : balWrap.source;
    setStatus("ok", "Đã kết nối Solana");

    const sol = (balWrap.result?.value || 0) / 1e9;
    const slot = balWrap.result?.context?.slot || 0;
    const sigs = sigWrap.result || [];
    const tz = core.analyzeActivityTimezone(sigs.map((s) => s.blockTime), 7);
    const history = core.describeTxHistory(sigs.length, sol > 0 || stable.totalStableUsd > 0);
    const exposure = core.evaluatePrivacyExposure({
      solBalance: sol, stablecoinUsd: stable.totalStableUsd, txCount: sigs.length || (history.hasHistory ? 1 : 0),
      delegates: risk.riskyDelegates.length ? risk.riskyDelegates : stable.delegates,
      hasToken2022: stable.hasToken2022, tzAnalysis: tz
    });
    const snap = { pubkey, sol, slot, stable, sigs, history, tz, exposure, risk };
    walletCache.set(cacheKey, { ts: Date.now(), snap, source: srcLabel });
    lastAuditSnapshot = snap;
    renderSolanaPayQr();
    renderAuditSnapshot(snap);
  } catch (e) {
    setStatus("error", "Chưa kết nối được Solana");
    lastAuditSnapshot = null;
    document.getElementById("riskScanBox").innerHTML = `<div class="answer bad"><strong>Chưa kiểm tra được ví này</strong><p>Mạng Solana không phản hồi. Kết quả phía dưới có thể là của lần xem trước.</p><button type="button" class="btn" onclick="inspectWallet(true)">Thử lại</button></div>`;
    txBox.innerHTML = `<div class="empty-state">Chưa đọc được dữ liệu từ Solana (${esc(e.message)}). <button type="button" class="btn btn-sm" style="margin-left:8px;" onclick="inspectWallet(true)">Thử lại</button></div>`;
  }
}

(function bootFromQuery() {
  const qs = new URLSearchParams(window.location.search);
  const qWallet = (qs.get("wallet") || "").trim();
  const qAmt = Number(qs.get("amount"));
  const qMemo = (qs.get("memo") || "").trim();
  const qProxy = (qs.get("proxy") || "").trim();
  if (qProxy && window.SolCheckRisk?.isAllowedProxyUrl(qProxy) && document.getElementById("proxyUrlInput")) {
    document.getElementById("proxyUrlInput").value = qProxy;
  }
  if (Number.isFinite(qAmt) && qAmt > 0) {
    document.getElementById("amountUsd").value = qAmt;
    document.querySelectorAll("#amountPresets .chip").forEach((b) => b.classList.remove("active"));
  }
  if (qMemo && document.getElementById("invoiceMemo")) document.getElementById("invoiceMemo").value = qMemo.slice(0, 64);
  if (window.SolCheckCore.isValidSolanaAddress(qWallet)) {
    syncWalletInputs(qWallet, "query");
    document.querySelectorAll("#walletPresets .chip").forEach((b) => b.classList.remove("active"));
  }
  syncWalletInputs(document.getElementById("pubkey").value, "init");
  calcFees();
  inspectWallet();
})();
