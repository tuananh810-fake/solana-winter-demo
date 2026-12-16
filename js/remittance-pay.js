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

function syncWalletInputs(val, sourceId) {
  const payEl = document.getElementById("payWallet");
  const pubEl = document.getElementById("pubkey");
  if (payEl && sourceId !== "payWallet" && document.activeElement !== payEl) {
    payEl.value = val;
  }
  if (pubEl && sourceId !== "pubkey" && document.activeElement !== pubEl) {
    pubEl.value = val;
  }
  const hintEl = document.getElementById("payWalletHint");
  if (hintEl && window.SolCheckCore) {
    const trimmed = String(val || "").trim();
    hintEl.textContent = trimmed && !window.SolCheckCore.isValidSolanaAddress(trimmed)
      ? "Nhập đủ 32–44 ký tự địa chỉ Solana Base58 hợp lệ để cập nhật mã QR."
      : "";
  }
}

function onPayWalletChange() {
  const payEl = document.getElementById("payWallet");
  if (!payEl) return;
  syncWalletInputs(payEl.value, "payWallet");
  document.querySelectorAll("#walletPresets .chip").forEach((b) => b.classList.remove("active"));
  renderSolanaPayQr();
}

function setFx(rate) {
  document.getElementById("vndRate").value = rate;
  calcFees();
}

function getSolanaPayInfo() {
  const core = window.SolCheckCore;
  const wallet = (document.getElementById("pubkey").value || "").trim();
  const amount = Math.max(0.01, Number(document.getElementById("amountUsd").value) || 0);
  const memo = (document.getElementById("invoiceMemo")?.value || "").trim();
  const targetWallet = core.isValidSolanaAddress(wallet) ? wallet : PRESET_WALLETS.mine;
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

function renderSolanaPayQr() {
  const info = getSolanaPayInfo();
  const uriEl = document.getElementById("solanaPayUri");
  const amtEl = document.getElementById("qrSummaryAmt");
  const walEl = document.getElementById("qrSummaryWallet");
  const box = document.getElementById("solanaPayQr");
  if (uriEl) uriEl.textContent = info.uri;
  if (amtEl) amtEl.textContent = `${info.amount.toLocaleString("en-US")} USDC`;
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
  const { uri } = getSolanaPayInfo();
  await copyTextSafe(uri, "Đã copy liên kết Solana Pay USDC chuẩn mở trực tiếp bằng Phantom / Solflare.");
}

async function copyClientInvoice(lang) {
  const { wallet, amount, memo, uri } = getSolanaPayInfo();
  const rate = Math.max(1, Number(document.getElementById("vndRate").value) || 26500);
  const vndEst = fmtVnd(amount * rate);
  const text = lang === "en"
    ? `Hi! Here are my USDC (Solana) payment details for "${memo || "Milestone"}":\n• Amount: ${amount} USDC (SPL on Solana — ~$0.0005 network fee, ~0.4s finality)\n• Wallet: ${wallet}\n• Solana Pay URI (scan/open in Phantom or Solflare): ${uri}\nThank you!`
    : `Chào bạn, gửi bạn thông tin thanh toán USDC trên mạng Solana cho "${memo || "Milestone"}":\n• Số tiền: ${amount} USDC (~${vndEst}, phí mạng < 15 đ)\n• Địa chỉ ví Solana: ${wallet}\n• Link Solana Pay: ${uri}\nCảm ơn bạn!`;
  await copyTextSafe(
    text,
    lang === "en" ? "Đã copy mẫu Invoice tiếng Anh sẵn sàng gửi khách quốc tế!" : "Đã copy mẫu yêu cầu thanh toán tiếng Việt!"
  );
}

function downloadQrSvg() {
  const svg = document.querySelector("#solanaPayQr svg");
  if (!svg) return;
  const blob = new Blob([svg.outerHTML], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "solcheck-solana-pay-usdc-qr.svg";
  a.click();
  URL.revokeObjectURL(url);
  showToast("Đã tải mã QR thanh toán USDC (.svg).", "ok");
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
  await copyTextSafe(url, "Đã copy link chia sẻ SolCheck VN (kèm địa chỉ ví, số tiền & ghi chú).");
}

function calcFees() {
  const mainEl = document.getElementById("amountUsd");
  const payEl = document.getElementById("payAmountUsd");
  if (payEl && document.activeElement !== payEl && mainEl) {
    payEl.value = mainEl.value;
  }
  const amount = Math.max(0, Number(mainEl.value) || 0);
  const rate = Math.max(1, Number(document.getElementById("vndRate").value) || 26500);
  const r = window.SolCheckCore.computeRemittanceSavings({ amountUsd: amount, fxVnd: rate });

  document.getElementById("swiftNet").textContent = fmtVnd(r.swiftNetVnd);
  document.getElementById("swiftFee").textContent = `~${r.swiftFeeUsd.toFixed(0)} USD`;
  document.getElementById("payoNet").textContent = fmtVnd(r.wiseNetVnd);
  document.getElementById("payoFee").textContent = `~${r.wiseFeeUsd.toFixed(1)} USD`;
  document.getElementById("solNet").textContent = fmtVnd(r.solanaNetVnd);
  document.getElementById("solFee").textContent = "< 15 đ (~$0.0005)";
  document.getElementById("savedVnd").textContent =
    `+${fmtVnd(r.savedVsSwiftVnd)} / lần (${r.pctSavedVsSwift.toFixed(1)}%) · +${fmtVnd(r.annualSavedVsSwiftVnd)} / năm`;
  renderSolanaPayQr();
}
