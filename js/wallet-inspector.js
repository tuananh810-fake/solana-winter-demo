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
  if (val) await copyTextSafe(val, "Đã copy địa chỉ ví Solana vào bộ nhớ tạm.");
}

async function connectPhantom() {
  if (window.solana && window.solana.isPhantom) {
    try {
      const resp = await window.solana.connect();
      syncWalletInputs(resp.publicKey.toString(), "phantom");
      document.querySelectorAll("#walletPresets .chip").forEach((b) => b.classList.remove("active"));
      showToast("Đã kết nối ví Phantom thành công!", "ok");
      inspectWallet();
    } catch {
      setStatus("error", "Đã hủy kết nối Phantom");
      showToast("Bạn đã hủy yêu cầu kết nối ví Phantom.", "err");
    }
  } else {
    showToast("Trình duyệt chưa cài tiện ích Phantom — bạn vẫn có thể dán địa chỉ ví Solana bất kỳ ở ô trên để kiểm tra.", "err");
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
    showToast("Proxy URL phải dùng HTTPS (hoặc localhost khi dev) — đang dùng Browser RPC fallback.", "err");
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
    return { ...riskMod.analyzeBrowserFallback(stable), fallbackNote: "Worker proxy không phản hồi — đã tự fallback 100% về Browser RPC." };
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

function renderRiskScanBox(liveRisk) {
  const box = document.getElementById("riskScanBox");
  if (!box || !window.SolCheckRisk) return;
  const risk = demoDasPreviewMode ? window.SolCheckRisk.analyzeHeliusDasPayload(window.SolCheckRisk.DEMO_DAS_SAMPLE) : liveRisk;
  const modeLabel = risk.mode === "helius-das-proxy"
    ? `Helius DAS Proxy · ${risk.totalScannedTokens} SPL`
    : risk.mode === "demo-fixture" ? `Mô phỏng Helius DAS · ${risk.totalScannedTokens} SPL` : "Browser RPC Fallback · 3 ATA";
  const pillCls = risk.riskLevel === "HIGH" ? "pill-err" : risk.riskLevel === "MEDIUM" ? "pill-warn" : "pill-ok";
  const rows = [
    ...risk.riskyDelegates.map((d) =>
      `<li class="risk-row"><div class="risk-row-main"><strong>Ủy quyền ${esc(d.symbol)}</strong> — ${esc(d.reasonVi)}<div class="risk-meta">Delegate: ${esc(d.delegate.slice(0, 8))}…${esc(d.delegate.slice(-6))}${d.delegatedAmount !== null ? ` · Hạn mức: ${esc(d.delegatedAmount)}` : ""}</div></div><span class="${d.severity === "CRITICAL" || d.severity === "HIGH" ? "pill-err" : "pill-warn"}">${esc(d.severity)}</span></li>`
    ),
    ...risk.spamTokens.slice(0, 5).map((t) =>
      `<li class="risk-row"><div class="risk-row-main"><strong>SPL Rác/Giả: ${esc(t.symbol)}</strong> (${esc(t.name)}) — ${esc(t.signals.map((s) => s.labelVi).join("; "))}<div class="risk-meta">Mint: ${esc(t.mint.slice(0, 8))}…${esc(t.mint.slice(-6))}</div></div><span class="${t.riskLevel === "HIGH" ? "pill-err" : "pill-warn"}">${esc(t.riskLevel)}</span></li>`
    )
  ];
  box.innerHTML = `<div class="risk-panel"><div class="risk-head"><div class="risk-title"><span>Quét SPL rác &amp; Ủy quyền (Delegate)</span><span class="badge-source">${esc(modeLabel)}</span><span class="${pillCls}">${esc(risk.labelVi)}</span></div><button type="button" class="btn btn-sm" onclick="toggleDemoDasPreview()">${demoDasPreviewMode ? "Quay lại dữ liệu thật" : "Xem mẫu cảnh báo DAS"}</button></div><div style="font-size:12.5px;color:var(--ink-secondary);margin-bottom:6px;">Kiểm tra ví có token giả mạo hay cấp quyền rút tiền ngầm cho bên thứ 3 không.</div><div>${esc(risk.fallbackNote || risk.summaryVi)}</div>${rows.length ? `<ul class="risk-list">${rows.join("")}</ul>` : ""}</div>`;
}

function renderAuditSnapshot(snap) {
  const core = window.SolCheckCore;
  const { pubkey, sol, slot, stable, sigs, tz, exposure, risk } = snap;
  const isConf = confidentialPreviewMode;
  const solFmt = (sol >= 1 ? sol.toFixed(3) : sol.toFixed(5)) + " SOL";
  const stableFmt = stable.totalStableUsd.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " USDC";
  const solEl = document.getElementById("solBalance");
  const usdcEl = document.getElementById("usdcBalance");
  const m2Label = document.getElementById("metric2Label");
  const lastTxEl = document.getElementById("lastTxAge");
  const privEl = document.getElementById("privacyLevel");
  const solscanLink = document.getElementById("solscanWalletLink");

  if (solscanLink) {
    solscanLink.href = `https://solscan.io/account/${encodeURIComponent(pubkey)}`;
    solscanLink.style.display = "inline-flex";
  }
  if (isConf) {
    solEl.innerHTML = `<span class="cipher-pill">${esc(core.maskElGamalCiphertext(pubkey + ":sol"))}</span>`;
    m2Label.textContent = "Số dư Token-2022 (Mã hóa)";
    usdcEl.innerHTML = `<span class="cipher-pill">${esc(core.maskElGamalCiphertext(pubkey + ":usdc"))}</span>`;
    lastTxEl.textContent = sigs.length ? formatRelativeTime(sigs[0].blockTime) : "Chưa có";
    privEl.textContent = "Đã mã hóa ElGamal + ZK";
    privEl.style.color = "var(--green)";
  } else {
    solEl.textContent = solFmt;
    const fmt = (v) => v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const parts = [];
    if (stable.usdc > 0) parts.push(`${fmt(stable.usdc)} USDC`);
    if (stable.usdt > 0) parts.push(`${fmt(stable.usdt)} USDT`);
    if (stable.pyusd > 0) parts.push(`${fmt(stable.pyusd)} PYUSD`);
    m2Label.textContent = parts.length > 1 ? "Stablecoin (ATA PDA Live)" : "Số dư USDC (ATA PDA Live)";
    usdcEl.textContent = parts.length ? parts.join(" + ") : "0.00 USDC";
    lastTxEl.textContent = sigs.length ? formatRelativeTime(sigs[0].blockTime) : "Chưa có";
    privEl.textContent = exposure.labelVi;
    privEl.style.color = exposure.level === "HIGH" ? "var(--red)" : exposure.level === "MEDIUM" ? "var(--amber)" : "var(--green)";
  }

  const txBox = document.getElementById("txContainer");
  if (!sigs.length) {
    txBox.innerHTML = `<div class="empty-state">Ví này chưa có giao dịch nào trên Solana Mainnet (Slot #${Number(slot || 0).toLocaleString("en-US")}). Bấm <strong>"Ví mẫu có SOL &amp; USDC thật"</strong> để xem dữ liệu on-chain trực tiếp.</div>`;
  } else {
    txBox.innerHTML = `<div class="table-wrap"><table class="tx-table"><thead><tr><th>Mã giao dịch (Solscan)</th><th>Thời gian</th><th>Hiển thị số tiền</th><th>Trạng thái</th></tr></thead><tbody>${sigs.slice(0, 5).map((s) => {
      const sig = String(s.signature || "");
      const amtView = isConf ? `<span class="cipher-pill">${esc(core.maskElGamalCiphertext(sig))}</span>` : `<span class="pill-warn">Công khai (SPL)</span>`;
      const badge = s.err ? `<span class="pill-err">Thất bại</span>` : `<span class="pill-ok">Thành công</span>`;
      return `<tr><td><a class="tx-hash" target="_blank" rel="noopener" href="https://solscan.io/tx/${encodeURIComponent(sig)}">${esc(sig.slice(0, 12) + "…" + sig.slice(-8))} ↗</a></td><td>${esc(formatRelativeTime(s.blockTime))}</td><td>${amtView}</td><td>${badge}</td></tr>`;
    }).join("")}</tbody></table></div>`;
  }

  const expBox = document.getElementById("exposureBox");
  if (expBox) {
    const delText = stable.delegates.length > 0
      ? `Phát hiện ${stable.delegates.length} quyền ủy quyền chi tiêu (delegate) trên ATA stablecoin — cần kiểm tra lại!`
      : `Sạch (0 delegate) trên cả 3 ATA USDC / USDT / PYUSD (Slot #${Number(slot || 0).toLocaleString("en-US")}).`;
    const balCard = isConf
      ? `Số dư <strong>${esc(stableFmt)}</strong> và <strong>${esc(solFmt)}</strong> đã được ẩn bằng ElGamal Ciphertext; chỉ chủ ví hoặc <strong>Auditor Key</strong> giải mã được.`
      : `Tra trực tiếp qua PDA ATA (0 API key): lộ <strong>${esc(solFmt)}</strong> và <strong>${esc(stableFmt)}</strong> công khai toàn cầu.`;
    expBox.innerHTML = `<div class="exposure-grid"><div class="exp-item"><strong>1. Số dư &amp; ATA PDA trực tiếp</strong>${balCard}</div><div class="exp-item"><strong>2. Dấu vết múi giờ (UTC+7)</strong>${esc(tz.summary)}</div><div class="exp-item"><strong>3. An toàn Ủy quyền (Delegate)</strong>${esc(delText)}</div></div>`;
  }
  if (risk) renderRiskScanBox(risk);
}

async function copyAuditSummary() {
  if (!lastAuditSnapshot) return;
  const s = lastAuditSnapshot;
  const text = `SolCheck VN v${window.SolCheckCore.APP_VERSION} Audit — ${s.pubkey}\n• SOL: ${s.sol.toFixed(4)} SOL | Stablecoin (ATA PDA): $${s.stable.totalStableUsd.toFixed(2)}\n• Privacy Exposure: ${s.exposure.labelVi} | UTC+7 Pattern: ${s.tz.summary}\n• Risk Scan (${s.risk?.mode || "browser-rpc-fallback"}): ${s.risk?.labelVi || "Sạch"} | Spam: ${s.risk?.spamTokens?.length || 0} | Delegates: ${s.risk?.riskyDelegates?.length ?? s.stable.delegates.length}\n• Solscan: https://solscan.io/account/${s.pubkey}`;
  await copyTextSafe(text, "Đã copy bản tóm tắt kết quả kiểm tra ví!");
}

async function inspectWallet(forceRefresh = false) {
  const core = window.SolCheckCore;
  const pubkey = document.getElementById("pubkey").value.trim();
  const txBox = document.getElementById("txContainer");
  if (!core.isValidSolanaAddress(pubkey)) {
    setStatus("error", "Địa chỉ ví Base58 không hợp lệ");
    showToast("Địa chỉ ví Solana không đúng định dạng Base58 (32–44 ký tự).", "err");
    return;
  }
  const heliusActive = Boolean((document.getElementById("heliusKeyInput")?.value || "").trim());
  const cacheKey = `${pubkey}:${heliusActive ? "helius" : "pub"}:${getConfiguredProxyUrl() || "fallback"}`;
  const cached = walletCache.get(cacheKey);
  if (!forceRefresh && cached && (Date.now() - cached.ts) < CACHE_TTL_MS) {
    lastAuditSnapshot = cached.snap;
    renderSolanaPayQr();
    renderAuditSnapshot(cached.snap);
    setStatus("ok", `${cached.source} • cache 0 ms`);
    return;
  }
  setStatus("loading", "Đang tra cứu Mainnet & ATA PDA...");
  const t0 = performance.now();
  try {
    const [balWrap, sigWrap, stable] = await Promise.all([
      rpcFetch("getBalance", [pubkey]),
      rpcFetch("getSignaturesForAddress", [pubkey, { limit: 20 }]),
      fetchStablecoinAtas(pubkey)
    ]);
    const risk = await fetchWorkerRiskOrFallback(pubkey, stable);
    const ms = Math.round(performance.now() - t0);
    const srcLabel = risk.mode === "helius-das-proxy" ? `${balWrap.source} + Helius DAS` : balWrap.source;
    setStatus("ok", `${srcLabel} • ${ms} ms`);

    const sol = (balWrap.result?.value || 0) / 1e9;
    const slot = balWrap.result?.context?.slot || 0;
    const sigs = sigWrap.result || [];
    const tz = core.analyzeActivityTimezone(sigs.map((s) => s.blockTime), 7);
    const exposure = core.evaluatePrivacyExposure({
      solBalance: sol, stablecoinUsd: stable.totalStableUsd, txCount: sigs.length,
      delegates: risk.riskyDelegates.length ? risk.riskyDelegates : stable.delegates,
      hasToken2022: stable.hasToken2022, tzAnalysis: tz
    });
    const snap = { pubkey, sol, slot, stable, sigs, tz, exposure, risk };
    walletCache.set(cacheKey, { ts: Date.now(), snap, source: srcLabel });
    lastAuditSnapshot = snap;
    renderSolanaPayQr();
    renderAuditSnapshot(snap);
  } catch (e) {
    setStatus("error", "Không kết nối được Mainnet");
    txBox.innerHTML = `<div class="empty-state">Tạm thời không truy vấn được mạng Solana (${esc(e.message)}). <button type="button" class="btn btn-sm" style="margin-left:8px;" onclick="inspectWallet(true)">Thử lại</button></div>`;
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
