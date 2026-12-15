    const RPC_ENDPOINTS = [
      "https://solana-rpc.publicnode.com",
      "https://api.mainnet-beta.solana.com"
    ];
    const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
    const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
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
      el.innerHTML = `<span>${esc(msg)}</span><button type="button" class="btn" style="padding:3px 9px;font-size:12px;" onclick="this.parentElement.className='toast'">Đóng</button>`;
      el.className = "toast show " + type;
    }

    function fmtVnd(n) {
      return Math.round(n).toLocaleString("vi-VN") + " đ";
    }

    function setPreset(val, btn) {
      document.getElementById("amountUsd").value = val;
      document.querySelectorAll("#amountPresets .chip").forEach(b => b.classList.remove("active"));
      if (btn) btn.classList.add("active");
      calcFees();
    }

    function onCustomAmount() {
      document.querySelectorAll("#amountPresets .chip").forEach(b => b.classList.remove("active"));
      calcFees();
    }

    function setFx(rate) {
      document.getElementById("vndRate").value = rate;
      calcFees();
    }

    function buildSolanaPayUri() {
      const wallet = (document.getElementById("pubkey").value || "").trim();
      const amount = Math.max(0.01, Number(document.getElementById("amountUsd").value) || 0);
      const memo = (document.getElementById("invoiceMemo")?.value || "").trim();
      const valid = BASE58_RE.test(wallet);
      const targetWallet = valid ? wallet : PRESET_WALLETS.mine;
      const params = new URLSearchParams();
      params.set("amount", String(Number(amount.toFixed(2))));
      params.set("spl-token", USDC_MINT);
      params.set("label", "SolCheck VN");
      if (memo) params.set("memo", memo);
      return {
        wallet: targetWallet,
        amount: Number(amount.toFixed(2)),
        memo,
        uri: `solana:${targetWallet}?${params.toString().replace(/\+/g, "%20")}`
      };
    }

    function renderSolanaPayQr() {
      const info = buildSolanaPayUri();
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

    async function copySolanaPayUri() {
      const { uri } = buildSolanaPayUri();
      try {
        await navigator.clipboard.writeText(uri);
        showToast("Đã copy liên kết Solana Pay USDC chuẩn mở trực tiếp bằng Phantom / Solflare.", "ok");
      } catch {
        showToast(uri, "ok");
      }
    }

    async function copyClientInvoice(lang) {
      const { wallet, amount, memo, uri } = buildSolanaPayUri();
      const rate = Math.max(1, Number(document.getElementById("vndRate").value) || 26500);
      const vndEst = fmtVnd(amount * rate);
      const text = lang === "en"
        ? `Hi! Here are my USDC (Solana) payment details for "${memo || "Milestone"}":\n• Amount: ${amount} USDC (SPL on Solana — ~$0.0005 network fee, ~0.4s finality)\n• Wallet: ${wallet}\n• Solana Pay URI (scan/open in Phantom or Solflare): ${uri}\nThank you!`
        : `Chào bạn, gửi bạn thông tin thanh toán USDC trên mạng Solana cho "${memo || "Milestone"}":\n• Số tiền: ${amount} USDC (~${vndEst}, phí mạng < 15 đ)\n• Địa chỉ ví Solana: ${wallet}\n• Link Solana Pay: ${uri}\nCảm ơn bạn!`;
      try {
        await navigator.clipboard.writeText(text);
        showToast(lang === "en" ? "Đã copy mẫu Invoice tiếng Anh sẵn sàng gửi khách quốc tế!" : "Đã copy mẫu yêu cầu thanh toán tiếng Việt!", "ok");
      } catch {
        showToast(text, "ok");
      }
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
      const url = `${window.location.origin}${window.location.pathname}?wallet=${encodeURIComponent(wallet)}&amount=${encodeURIComponent(amount)}`;
      try {
        await navigator.clipboard.writeText(url);
        showToast("Đã copy link chia sẻ SolCheck VN (kèm địa chỉ ví & số tiền).", "ok");
      } catch {
        showToast(url, "ok");
      }
    }

    function calcFees() {
      const amount = Math.max(0, Number(document.getElementById("amountUsd").value) || 0);
      const rate = Math.max(1, Number(document.getElementById("vndRate").value) || 26500);
      const swiftFeeUsd = amount > 0 ? Math.min(amount, 30) : 0;
      const payoFeeUsd = amount > 0 ? amount * 0.025 : 0;
      const solFeeUsd = amount > 0 ? 0.0005 : 0;

      const swiftNetVnd = Math.max(0, (amount - swiftFeeUsd) * rate);
      const payoNetVnd = Math.max(0, (amount - payoFeeUsd) * rate);
      const solNetVnd = Math.max(0, (amount - solFeeUsd) * rate);
      const savedVnd = Math.max(0, solNetVnd - swiftNetVnd);
      const yearlySavedVnd = savedVnd * 12;
      const pctSaved = amount > 0 ? ((swiftFeeUsd - solFeeUsd) / amount * 100).toFixed(1) : "0.0";

      document.getElementById("swiftNet").textContent = fmtVnd(swiftNetVnd);
      document.getElementById("swiftFee").textContent = `~${swiftFeeUsd.toFixed(0)} USD`;
      document.getElementById("payoNet").textContent = fmtVnd(payoNetVnd);
      document.getElementById("payoFee").textContent = `~${payoFeeUsd.toFixed(1)} USD`;
      document.getElementById("solNet").textContent = fmtVnd(solNetVnd);
      document.getElementById("solFee").textContent = "< 15 đ (~$0.0005)";
      document.getElementById("savedVnd").textContent = `+${fmtVnd(savedVnd)} / lần (${pctSaved}%) · +${fmtVnd(yearlySavedVnd)} / năm`;
      renderSolanaPayQr();
    }

