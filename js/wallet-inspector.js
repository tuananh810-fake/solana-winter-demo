    function loadPresetWallet(key, btn) {
      document.getElementById("pubkey").value = PRESET_WALLETS[key];
      document.querySelectorAll("#walletPresets .chip").forEach(b => b.classList.remove("active"));
      if (btn) btn.classList.add("active");
      inspectWallet();
    }

    async function copyAddress() {
      const val = document.getElementById("pubkey").value.trim();
      if (!val) return;
      try {
        await navigator.clipboard.writeText(val);
        showToast("Đã copy địa chỉ ví Solana vào bộ nhớ tạm.", "ok");
      } catch {
        showToast("Địa chỉ ví: " + val, "ok");
      }
    }

    async function connectPhantom() {
      if (window.solana && window.solana.isPhantom) {
        try {
          const resp = await window.solana.connect();
          document.getElementById("pubkey").value = resp.publicKey.toString();
          document.querySelectorAll("#walletPresets .chip").forEach(b => b.classList.remove("active"));
          showToast("Đã kết nối ví Phantom thành công!", "ok");
          inspectWallet();
        } catch {
          setStatus("error", "Đã hủy kết nối Phantom");
          showToast("Bạn đã hủy yêu cầu kết nối ví Phantom.", "err");
        }
      } else {
        showToast("Trình duyệt chưa cài tiện ích Phantom — bạn vẫn có thể dán địa chỉ ví Solana bất kỳ ở ô bên cạnh để kiểm tra.", "err");
      }
    }

    function setStatus(state, text) {
      const dot = document.getElementById("liveDot");
      dot.className = "live-dot" + (state === "ok" ? "" : " " + state);
      document.getElementById("rpcStatus").textContent = text;
    }

    async function rpcFetch(method, params, timeoutMs = 8000) {
      let lastErr = null;
      for (const url of RPC_ENDPOINTS) {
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
          return data.result;
        } catch (err) {
          clearTimeout(timer);
          lastErr = err;
        }
      }
      throw lastErr || new Error("RPC tạm thời quá tải");
    }

    async function fetchUsdcBalanceSafe(pubkey) {
      try {
        const res = await rpcFetch("getParsedTokenAccountsByOwner", [
          pubkey,
          { mint: USDC_MINT },
          { encoding: "jsonParsed" }
        ], 6000);
        const accounts = res?.value || [];
        const total = accounts.reduce(
          (sum, acc) => sum + Number(acc?.account?.data?.parsed?.info?.tokenAmount?.uiAmount || 0),
          0
        );
        return { ok: true, amount: total };
      } catch {
        return { ok: false, amount: null };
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

    async function inspectWallet() {
      const pubkey = document.getElementById("pubkey").value.trim();
      const txBox = document.getElementById("txContainer");
      if (!BASE58_RE.test(pubkey)) {
        setStatus("error", "Địa chỉ ví Base58 không hợp lệ");
        showToast("Địa chỉ ví Solana không đúng định dạng Base58 (32–44 ký tự).", "err");
        return;
      }

      setStatus("loading", "Đang tra cứu Solana Mainnet...");
      const t0 = performance.now();

      try {
        const [balRes, sigRes, slotRes, usdcRes] = await Promise.all([
          rpcFetch("getBalance", [pubkey]),
          rpcFetch("getSignaturesForAddress", [pubkey, { limit: 5 }]),
          rpcFetch("getSlot", []),
          fetchUsdcBalanceSafe(pubkey)
        ]);

        const ms = Math.round(performance.now() - t0);
        setStatus("ok", `Mainnet • ${ms} ms`);

        const sol = (balRes.value / 1e9);
        document.getElementById("solBalance").textContent =
          (sol >= 1 ? sol.toFixed(3) : sol.toFixed(5)) + " SOL";

        if (usdcRes.ok) {
          document.getElementById("metric2Label").textContent = "Số dư USDC (SPL)";
          document.getElementById("usdcBalance").textContent =
            usdcRes.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " USDC";
        } else {
          document.getElementById("metric2Label").textContent = "Mainnet Slot Live";
          document.getElementById("usdcBalance").textContent = "#" + Number(slotRes || 0).toLocaleString("en-US");
        }

        const sigs = sigRes || [];
        const expBox = document.getElementById("exposureBox");
        renderSolanaPayQr();
        if (sigs.length === 0) {
          document.getElementById("lastTxAge").textContent = "Chưa có";
          document.getElementById("privacyLevel").textContent = "Thấp (ví mới)";
          document.getElementById("privacyLevel").style.color = "var(--green)";
          txBox.innerHTML = `<div class="empty-state">Ví này chưa có giao dịch nào trên Solana Mainnet (ví mới tạo). Thử bấm <strong>"Ví mẫu có giao dịch thật"</strong> ở trên để xem lịch sử giao dịch thực tế.</div>`;
          if (expBox) {
            expBox.innerHTML = `
              <div class="exposure-grid">
                <div class="exp-item"><strong>1. Số dư &amp; Tài sản</strong>Hiện đang trống (0 SOL) — chưa lộ nguồn tiền.</div>
                <div class="exp-item"><strong>2. Dấu vết thời gian</strong>Chưa phát sinh lịch sử giờ giao dịch công khai.</div>
                <div class="exp-item"><strong>3. Khuyến nghị</strong>Tách riêng ví nhận freelance và ví lưu trữ chính để giảm liên kết địa chỉ.</div>
              </div>`;
          }
          return;
        }

        document.getElementById("lastTxAge").textContent = formatRelativeTime(sigs[0].blockTime);
        document.getElementById("privacyLevel").textContent = "Cao · Lộ 3/3 chỉ số";
        document.getElementById("privacyLevel").style.color = "var(--red)";
        txBox.innerHTML = `
          <div class="table-wrap">
          <table class="tx-table">
            <thead>
              <tr>
                <th>Mã giao dịch (Solscan)</th>
                <th>Thời gian</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              ${sigs.map(s => {
                const sig = String(s.signature || "");
                const shortSig = sig.slice(0, 14) + "…" + sig.slice(-10);
                const badge = s.err ? `<span class="pill-err">Thất bại</span>` : `<span class="pill-ok">Thành công</span>`;
                return `
                  <tr>
                    <td><a class="tx-hash" target="_blank" rel="noopener" href="https://solscan.io/tx/${encodeURIComponent(sig)}">${esc(shortSig)} ↗</a></td>
                    <td>${esc(formatRelativeTime(s.blockTime))}</td>
                    <td>${badge}</td>
                  </tr>`;
              }).join("")}
            </tbody>
          </table>
          </div>`;
        if (expBox) {
          expBox.innerHTML = `
            <div class="exposure-grid">
              <div class="exp-item"><strong>1. Số dư công khai</strong>Bất kỳ ai cũng đọc trực tiếp ${(sol >= 1 ? sol.toFixed(3) : sol.toFixed(5))} SOL trên Mainnet.</div>
              <div class="exp-item"><strong>2. Khung giờ &amp; tần suất</strong>Đã ghi nhận ${sigs.length}+ giao dịch gần nhất (mới nhất: ${esc(formatRelativeTime(sigs[0].blockTime))}).</div>
              <div class="exp-item"><strong>3. Giải pháp riêng tư</strong>Tách ví nhận bounty/lương và hướng tới chuẩn <strong>Token-2022 Confidential Transfers</strong>.</div>
            </div>`;
        }
      } catch (e) {
        setStatus("error", "Không kết nối được Mainnet");
        txBox.innerHTML = `<div class="empty-state">Tạm thời không truy vấn được dữ liệu mạng Solana (${esc(e.message)}). <button type="button" class="btn" style="margin-left:8px;padding:4px 10px;font-size:12.5px;" onclick="inspectWallet()">Thử lại</button></div>`;
      }
    }

    (function bootFromQuery() {
      const qs = new URLSearchParams(window.location.search);
      const qWallet = (qs.get("wallet") || "").trim();
      const qAmt = Number(qs.get("amount"));
      if (Number.isFinite(qAmt) && qAmt > 0) {
        document.getElementById("amountUsd").value = qAmt;
        document.querySelectorAll("#amountPresets .chip").forEach(b => b.classList.remove("active"));
      }
      if (BASE58_RE.test(qWallet)) {
        document.getElementById("pubkey").value = qWallet;
        document.querySelectorAll("#walletPresets .chip").forEach(b => b.classList.remove("active"));
      }
      calcFees();
      inspectWallet();
    })();
