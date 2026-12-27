# SolCheck VN v2.4 — Solana Remittance Calculator, Offline Solana Pay QR, Zero-Key ATA PDA Inspector & Helius DAS Risk Proxy

Built for **Superteam Vietnam — Build Station: Winter Challenge (`#WinterChallenge` `#RaceUpdates`)** and prepared for **Superteam Vietnam Instagrant** (Grant Stacking).

- **Live Zero-Backend Web App (GitHub Pages):** https://tuananh810-fake.github.io/solana-winter-demo/
- **Demo Video (Race Update #1, 2m19s Vietnamese Walkthrough):** https://github.com/tuananh810-fake/solana-winter-demo/releases/download/v2.3.0/solcheck_vn_final.mp4
- **Race Update #2 Script & Instagrant Pitch (v2.4):** [`VIDEO_SCRIPT_RACE2_VI.md`](./VIDEO_SCRIPT_RACE2_VI.md)
- **Automated Unit, Ed25519 PDA, Risk, Worker Security & Parity Tests (`26/26 PASS` + GitHub Actions CI):** `node --test test/solcheck.test.js test/helius-proxy.test.js`
- **Project Memory Bank:** [`AGENTS.md`](./AGENTS.md)

## Dual-Layer Architecture (v2.4 — Helius Free DAS Worker Proxy + 100% Browser RPC Fallback)
Public browser-accessible Solana RPCs block indexed scans (`getTokenAccountsByOwner` → HTTP `403`). **SolCheck VN v2.4** combines two zero-cost layers so it works **100% out of the box on static GitHub Pages** while unlocking **full SPL spam & delegate risk scanning** through an optional free-tier Cloudflare Worker proxy that never leaks an API key to the browser:

```mermaid
flowchart TD
    UI["SolCheck VN v2.4 Browser UI (GitHub Pages Static · Zero Secrets)"]
    UI --> L1_PDA["js/solana-pda.js (Ed25519 Off-Curve ATA PDA · 0 API Key)"]
    L1_PDA --> L1_RPC["Public Solana Mainnet RPC (getBalance · getSignatures · getMultipleAccounts)"]
    L1_RPC --> CORE["js/solcheck-core.js (SOL/USDC/USDT/PYUSD · UTC+7 Privacy · Confidential Toggle)"]
    CORE --> RISK["js/risk-analyzer.js (SPL Spam, Spoofing & Delegate Risk Engine)"]

    UI -. "Optional ?proxy= or Worker URL" .-> CF["worker/helius-das-proxy.js (Cloudflare Worker Free Tier · 177 LOC)"]
    CF --> SEC["Hardened Boundary (CORS Allowlist · Base58 · 1 KB Cap · Rate Limit · 60s Cache)"]
    SEC --> HELIUS["Helius Free DAS API (getAssetsByOwner + getTokenAccounts · Server Secret Only)"]
    HELIUS --> RISK
    CF -. "Unset or Offline: 0 /api/* Errors" .-> FALLBACK["100% Browser RPC Fallback (3 Stablecoin ATAs + Offline DAS Preview)"]
    FALLBACK --> RISK
```

## Key Features (v2.4 — Modular, Hardened & CI-Verified)
1. **3-Way Payout Comparison for Vietnamese Freelancers (VND):** Compares **SWIFT bank wire** (~\$30, 2–5 days), **Payoneer/Wise** (~2.5%, 1–2 days), and **Solana USDC** (network fee ~\$0.0005 plus an editable USDC→VND off-ramp cost, default assumption 1%) with per-payout and annual (12-cycle) VND difference, which can be negative for large transfers, plus 1-click FX presets (`25.5k / 26k / 26.5k`).
2. **Zero-Cost Solana Pay USDC Invoice & Offline SVG QR Generator:** Two-way synced `Số tiền (USDC)` + `Nội dung thanh toán` form, RFC-3986 `solana:<wallet>?amount=...&spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v...` URIs, offline SVG QR, 1-click **EN/VI Invoice Copy**, SVG download, and shareable `?wallet=&amount=&memo=` links.
3. **Live Mainnet Wallet Inspector (Zero-Key ATA PDA) & 0–100 Privacy Audit:**
   - Reads live Mainnet **SOL**, **USDC (SPL)**, **USDT (SPL)**, and **PYUSD (Token-2022)** via client-side Ed25519 PDA + `getMultipleAccounts` (`30s` TTL cache).
   - Computes real **UTC+7 Vietnam Timezone Activity Fingerprint** from the last 20 Mainnet `blockTime` timestamps + **1-Click Token-2022 Confidential View Toggle** (`ElGamal Ciphertext + ZK Proof`).
4. **Hardened Cloudflare Worker Proxy (`worker/helius-das-proxy.js`, `<= 200 LOC`) + SPL Spam & Risky Delegate Engine (`js/risk-analyzer.js`):**
   - Server-side `env.HELIUS_API_KEY` (never shipped to frontend), strict `Origin` CORS allowlist (never `*`), `Base58` input validation, `1 KB` body cap, `7s` upstream timeout, per-IP rate limiting (`429`), security headers (`CSP`, `X-Frame-Options: DENY`, `nosniff`), `60s` edge cache, and redacted `502` error responses.
   - Detects phishing/lure SPL tokens, spoofed `USDC`/`USDT`/`PYUSD`/`SOL`/`JUP` mints, metadata XSS markup, frozen honeypot accounts, and `CRITICAL`/`HIGH`/`MEDIUM` SPL spending delegates.
   - Ships with an offline **"Xem thử một ví có vấn đề"** preview toggle on static GitHub Pages and guarantees **0 unconfigured `/api/*` network errors** when no Worker URL is set.
5. **Clean Anti-Monolith Architecture:** Every first-party source file is `<= 350 LOC` (`worker/helius-das-proxy.js` `<= 200 LOC`), zero npm build dependencies, backed by **26 automated Node.js tests** and GitHub Actions CI.

## What Actually Runs & Known Limits
| Component | Status | Notes |
|---|---|---|
| VND Remittance Math + Offline Solana Pay SVG QR + EN/VI Invoice Copy | **100% Live & Tested** | Pure client-side (`js/solcheck-core.js`, `js/remittance-pay.js`); zero backend cost; verified by `test/solcheck.test.js`. |
| Live Mainnet SOL, USDC, USDT & PYUSD (Token-2022) Balances + Delegate Check | **100% Live (Zero API Key)** | Browser RPC fallback via Ed25519 ATA PDA (`js/solana-pda.js`) + `getMultipleAccounts` (`30s` TTL cache). |
| UTC+7 Activity Fingerprint + 0–100 Privacy Score + Confidential View Toggle | **100% Live on Real TXs** | Analyzes real `getSignaturesForAddress(limit=20)` timestamps; Confidential toggle visualizes ElGamal masking on live balances & TXs. |
| SPL Spam / Spoofing & Delegate Risk Analyzer (`js/risk-analyzer.js`) | **100% Live & Tested** | Runs Browser RPC fallback on 3 stablecoin ATAs by default on GitHub Pages + 1-click offline `"Xem thử một ví có vấn đề"` preview; scans all SPL mints when connected to a deployed Worker URL. |
| Cloudflare Worker Helius Free DAS Proxy (`worker/helius-das-proxy.js`, `177 LOC`) | **Code Ready & Unit-Tested (Not Yet Deployed Publicly)** | Verified in `test/helius-proxy.test.js` (CORS allowlist, Base58 check, 1 KB cap, rate limit, secret redaction); requires `wrangler secret put HELIUS_API_KEY` + `wrangler deploy` on a free Cloudflare account. Live GitHub Pages sends `0` unconfigured `/api/*` requests. |
| On-Chain SPL `Revoke` Signing & Community Traction (50–100 verified checks) | **Planned (Instagrant M1–M3)** | Current build is read-only audit with zero fabricated usage claims; Phantom/Solflare `Revoke` signing and community onboarding are scoped to Superteam VN Instagrant milestones. |

## Run, Test & Deploy Worker Locally
```bash
# Run all 21 unit, Ed25519 PDA, risk, Worker security, anti-monolith & parity tests (zero npm install)
node --test test/solcheck.test.js test/helius-proxy.test.js

# Serve static site locally
npx serve .

# Deploy optional Cloudflare Worker Free Tier proxy (keeps HELIUS_API_KEY off frontend)
npx wrangler secret put HELIUS_API_KEY --config worker/wrangler.toml
npx wrangler deploy --config worker/wrangler.toml
```
