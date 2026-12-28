/**
 * Remittance VND Calculator & Offline Solana Pay USDC SVG QR controller.
 * Delegates all math & RFC-3986 URI encoding to window.SolCheckCore (single source of truth).
 */
const RPC_ENDPOINTS = [
  "https://solana-rpc.publicnode.com",
  "https://api.mainnet-beta.solana.com"
];

const PRESET_WALLETS = {
  demo: "86xCnPeV69n6t3DnyGvkKobf9FdN2H9oiVDdaMpo2MMY",
  mine: "3ETWi4iyncKgiy8RT1SYdYCd1ATSWnAAT92TedRpxZRy"
};

function isSampleWallet(addr) {
  return Object.values(PRESET_WALLETS).includes(addr);
}

function esc(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(msg, type = "ok") {
  const el = document.getElementById("toast");
  if (!el) return;
  el.innerHTML = `<span>${esc(msg)}</span><button type="button" class="btn btn-sm" onclick="this.parentElement.className='toast'">Đóng</button>`;
  el.className = "toast show " + type;
}

function fmtVnd(n) {
  return Math.round(n).toLocaleString("vi-VN") + " đ";
}

function setPreset(val, btn) {
  document.getElementById("amountUsd").value = val;
  document.querySelectorAll("#amountPresets .chip").forEach((b) => b.classList.remove("active"));
  if (btn) btn.classList.add("active");
  calcFees();
}

function onCustomAmount() {
  document.querySelectorAll("#amountPresets .chip").forEach((b) => b.classList.remove("active"));
  calcFees();
}

function onPayAmountChange() {
  const payEl = document.getElementById("payAmountUsd");
  const mainEl = document.getElementById("amountUsd");
  if (payEl && mainEl) {
    mainEl.value = payEl.value;
  }
  document.querySelectorAll("#amountPresets .chip").forEach((b) => b.classList.remove("active"));
  calcFees();
}

/**
 * Giữ ô "Ví nhận tiền" và ô "Kiểm tra ví" khớp nhau.
 * Ví xem thử (preset, init) không bao giờ được điền vào ô nhận tiền.
 */
function syncWalletInputs(val, sourceId) {
  const payEl = document.getElementById("payWallet");
  const pubEl = document.getElementById("pubkey");
  const trimmed = String(val || "").trim();
  if (pubEl && sourceId !== "pubkey") pubEl.value = val;
  if (payEl && sourceId !== "payWallet" && window.SolCheckCore.isValidSolanaAddress(trimmed) && !isSampleWallet(trimmed)) {
    payEl.value = trimmed;
  }
  updatePayHint();
  renderSolanaPayQr();
}

function updatePayHint() {
  const hintEl = document.getElementById("payWalletHint");
  const value = (document.getElementById("payWallet")?.value || "").trim();
  if (!hintEl) return;
  hintEl.textContent = !value ? ""
    : !window.SolCheckCore.isValidSolanaAddress(value) ? "Địa chỉ ví chưa đúng, nên chưa tạo mã QR."
    : isSampleWallet(value) ? "Đây là ví xem thử, không phải ví của bạn. Hãy dán ví của bạn."
    : "Kiểm tra lại vài ký tự đầu và cuối trước khi gửi. Tiền đã chuyển nhầm thì không lấy lại được.";
}

function onPayWalletChange() {
  const payEl = document.getElementById("payWallet");
  if (!payEl) return;
  updatePayHint();
  renderSolanaPayQr();
}

function setFx(rate) {
  document.getElementById("vndRate").value = rate;
  calcFees();
}

function getSolanaPayInfo() {
  const core = window.SolCheckCore;
  const wallet = (document.getElementById("payWallet").value || "").trim();
  const amount = Math.max(0.01, Number(document.getElementById("amountUsd").value) || 0);
  const memo = (document.getElementById("invoiceMemo")?.value || "").trim();
  // Ví sai thì không tạo link: tuyệt đối không tự thay bằng một ví khác.
  if (!core.isValidSolanaAddress(wallet)) return null;
  const targetWallet = wallet;
  const uri = core.buildSolanaPayUsdcUri({
    recipient: targetWallet,
    amountUsd: amount,
    label: "SolCheck VN",
    message: memo || "Solana USDC Invoice",
    memo
  });
  return {
    wallet: targetWallet,
    amount: Number(amount.toFixed(2)),
    memo,
    uri
  };
}

/** Chỉ cho gửi khách khi ví hợp lệ và không phải ví mẫu, để tiền không về nhầm người. */
function getSendablePayInfo() {
  const info = getSolanaPayInfo();
  if (info && !isSampleWallet(info.wallet)) return info;
  showToast(info ? "Đang để ví xem thử. Hãy dán ví của bạn trước." : "Hãy dán địa chỉ ví của bạn trước.", "err");
  document.getElementById("payWallet")?.focus();
  return null;
}

function renderSolanaPayQr() {
  const info = getSolanaPayInfo();
  const uriEl = document.getElementById("solanaPayUri");
  const amtEl = document.getElementById("qrSummaryAmt");
  const walEl = document.getElementById("qrSummaryWallet");
  const box = document.getElementById("solanaPayQr");
  if (!info) {
    if (uriEl) uriEl.textContent = "Chưa có link vì chưa có ví nhận.";
    if (walEl) walEl.textContent = "Chưa có ví nhận";
    if (box) box.textContent = "Dán ví của bạn để tạo mã";
    return;
  }
  if (uriEl) uriEl.textContent = info.uri;
  if (amtEl) amtEl.textContent = `${info.amount.toLocaleString("vi-VN")} USDC`;
  if (walEl) walEl.textContent = info.wallet.slice(0, 6) + "…" + info.wallet.slice(-6);
  if (box && typeof window.qrcode === "function") {
    const qr = window.qrcode(0, "M");
    qr.addData(info.uri);
    qr.make();
    box.innerHTML = qr.createSvgTag({ scalable: true, margin: 1 });
  }
}

async function copyTextSafe(text, okMsg) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(okMsg, "ok");
  } catch {
    showToast(text, "ok");
  }
}

async function copySolanaPayUri() {
  const info = getSendablePayInfo();
  if (!info) return;
  await copyTextSafe(info.uri, "Đã copy link thanh toán.");
}

async function copyClientInvoice(lang) {
  const info = getSendablePayInfo();
  if (!info) return;
  const { wallet, amount, memo, uri } = info;
  const rate = Math.max(1, Number(document.getElementById("vndRate").value) || 26500);
  const vndEst = fmtVnd(amount * rate);
  const text = lang === "en"
    ? `Hi! Here are my USDC (Solana) payment details for "${memo || "Milestone"}":\n• Amount: ${amount} USDC (SPL on Solana — ~$0.0005 network fee, ~0.4s finality)\n• Wallet: ${wallet}\n• Solana Pay URI (scan/open in Phantom or Solflare): ${uri}\nThank you!`
    : `Chào bạn, gửi bạn thông tin thanh toán USDC trên mạng Solana cho "${memo || "Milestone"}":\n• Số tiền: ${amount} USDC (~${vndEst} trước phí đổi ra VND, phí mạng < 15 đ)\n• Địa chỉ ví Solana: ${wallet}\n• Link Solana Pay: ${uri}\nCảm ơn bạn!`;
  await copyTextSafe(
    text,
    "Đã copy hóa đơn. Dán vào chat hoặc email để gửi khách."
  );
}

function downloadQrSvg() {
  const svg = document.querySelector("#solanaPayQr svg");
  if (!svg || !getSendablePayInfo()) return;
  const blob = new Blob([svg.outerHTML], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "solcheck-solana-pay-usdc-qr.svg";
  a.click();
  URL.revokeObjectURL(url);
  showToast("Đã tải mã QR.", "ok");
}

async function shareCheckLink() {
  const wallet = document.getElementById("pubkey").value.trim();
  const amount = document.getElementById("amountUsd").value.trim();
  const memo = (document.getElementById("invoiceMemo")?.value || "").trim();
  const params = new URLSearchParams();
  if (wallet) params.set("wallet", wallet);
  if (amount) params.set("amount", amount);
  if (memo) params.set("memo", memo);
  const url = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
  await copyTextSafe(url, "Đã copy link. Link này chứa địa chỉ ví, số tiền và nội dung hóa đơn.");
}

/** Xé tờ phiếu tại đúng tỷ lệ còn lại, rồi cho phần phí rơi xuống. */
function tearSlip(slip, share) {
  const cut = `${(share * 100).toFixed(2)}%`;
  if (slip.style.getPropertyValue("--cut") === cut) return;
  slip.style.setProperty("--cut", cut);
  // Mảnh càng to thì nghiêng càng ít, để không đè lên dòng ghi số tiền mất.
  slip.style.setProperty("--tilt", `${Math.min(2, 0.35 / Math.max(1 - share, 0.01)).toFixed(2)}deg`);
  slip.classList.toggle("gone", share < 0.5);
  slip.classList.remove("fall");
  void slip.offsetWidth;
  slip.classList.add("fall");
}

function calcFees() {
  const mainEl = document.getElementById("amountUsd");
  const payEl = document.getElementById("payAmountUsd");
  if (payEl && document.activeElement !== payEl && mainEl) {
    payEl.value = mainEl.value;
  }
  const amount = Math.max(0, Number(mainEl.value) || 0);
  // Ô số tiền nằm trong câu tiêu đề nên co giãn theo số chữ số.
  if (mainEl.style) mainEl.style.width = `${Math.max(3, String(mainEl.value).length) + 1.2}ch`;
  const rate = Math.max(1, Number(document.getElementById("vndRate").value) || 26500);
  const r = window.SolCheckCore.computeRemittanceSavings({
    amountUsd: amount,
    fxVnd: rate,
    offrampPct: Number(document.getElementById("offrampPct")?.value) || 0
  });

  // Số ước tính nên làm tròn tới nghìn đồng, tránh tạo cảm giác chính xác giả.
  const round = (vnd) => fmtVnd(Math.round(vnd / 1000) * 1000);
  const gross = r.grossUsd * r.fxVnd;
  const routes = [
    { id: "Swift", key: "swift", name: "chuyển khoản SWIFT", net: r.swiftNetVnd },
    { id: "Payo", key: "payo", name: "Payoneer hoặc Wise", net: r.wiseNetVnd },
    { id: "Sol", key: "sol", name: "USDC qua Solana", net: r.solanaNetVnd }
  ];
  const ranked = [...routes].sort((a, b) => b.net - a.net);
  for (const route of routes) {
    const share = gross > 0 ? route.net / gross : 0;
    document.getElementById(`${route.key}Net`).textContent = gross > 0 ? round(route.net) : "–";
    document.getElementById(`${route.key}Fee`).textContent = gross > 0 ? `Mất ${round(gross - route.net)} (${((1 - share) * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 })}%)` : "–";
    tearSlip(document.getElementById(`${route.key}Bar`), gross > 0 ? share : 1);
    document.getElementById(`route${route.id}`).classList.toggle("best", gross > 0 && route === ranked[0]);
  }
  document.getElementById("savedVnd").textContent = gross > 0
    ? `Với ${r.grossUsd.toLocaleString("vi-VN")} USD, ${ranked[0].name} lợi nhất: hơn ${ranked[1].name} khoảng ${round(ranked[0].net - ranked[1].net)} mỗi lần nhận.`
    : "Nhập số tiền khách trả để so sánh.";
  renderSolanaPayQr();
}
