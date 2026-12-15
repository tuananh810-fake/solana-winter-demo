# SolCheck VN v2.4 — Solana Remittance Calculator, Offline Solana Pay QR, Zero-Key ATA PDA Inspector & Helius DAS Risk Proxy

Built for **Superteam Vietnam — Build Station: Winter Challenge (`#WinterChallenge` `#RaceUpdates`)** and prepared for **Superteam Vietnam Instagrant** (Grant Stacking).

- **Live Zero-Backend Web App (GitHub Pages):** https://tuananh810-fake.github.io/solana-winter-demo/
- **Demo Video (Race Update #1, 2m19s Vietnamese Walkthrough):** https://github.com/tuananh810-fake/solana-winter-demo/releases/download/v2.3.0/solcheck_vn_final.mp4
- **Automated Unit, Ed25519 PDA, Risk, Worker Security & Parity Tests (`20/20 PASS` + GitHub Actions CI):** `node --test test/solcheck.test.js test/helius-proxy.test.js`
- **Project Memory Bank:** [`AGENTS.md`](./AGENTS.md)

## Dual-Layer Architecture (v2.4 — Helius Free DAS Worker Proxy + 100% Browser RPC Fallback)
Public browser-accessible Solana RPCs block indexed scans (`getTokenAccountsByOwner` → HTTP `403`). **SolCheck VN v2.4** combines two zero-cost layers so it works **100% out of the box on static GitHub Pages** while unlocking **full SPL spam & delegate risk scanning** through an optional free-tier Cloudflare Worker proxy that never leaks an API key to the browser:

```text
Browser UI (GitHub Pages Static · Zero Secrets)
  ├── Always-On Layer (100% Browser RPC Fallback, 0 API Key):
  │     Wallet + Mint ──► Ed25519 Off-Curve ATA PDA (js/solana-pda.js)
  │                   ──► Batched getMultipleAccounts (USDC / USDT / PYUSD)
  │                   ──► Stablecoin Balances + Delegate Risk + UTC+7 Privacy Audit
  └── Optional Production Layer (Cloudflare Worker Free Tier · <= 200 LOC):
        POST /api/v1/wallet-risk ──► worker/helius-das-proxy.js (CORS allowlist + Rate Limit)
                                 ──► Helius Free DAS (getAssetsByOwner + getTokenAccounts)
                                 ──► js/risk-analyzer.js (SPL Spam, Spoofing & Delegate Risk)
                                 ──► Auto-falls back 100% to Browser RPC if proxy is unset/offline
```

## Key Features (v2.4 — Modular, Hardened & CI-Verified)
1. **3-Way Payout Comparison for Vietnamese Freelancers (VND):** Compares **SWIFT bank wire** (~\$30, 2–5 days), **Payoneer/Wise** (~2.5%, 1–2 days), and **Solana USDC** (~\$0.0005, ~0.4s finality) with per-payout and annual (12-cycle) VND savings plus 1-click FX presets (`25.5k / 26k / 26.5k`).
2. **Zero-Cost Solana Pay USDC Invoice & Offline SVG QR Generator:** Two-way synced `Số tiền (USDC)` + `Nội dung thanh toán` form, RFC-3986 `solana:<wallet>?amount=...&spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v...` URIs, offline SVG QR, 1-click **EN/VI Invoice Copy**, SVG download, and shareable `?wallet=&amount=&memo=` links.
3. **Live Mainnet Wallet Inspector (Zero-Key ATA PDA) & 0–100 Privacy Audit:**
   - Reads live Mainnet **SOL**, **USDC (SPL)**, **USDT (SPL)**, and **PYUSD (Token-2022)** via client-side Ed25519 PDA + `getMultipleAccounts` (`30s` TTL cache).
   - Computes real **UTC+7 Vietnam Timezone Activity Fingerprint** from the last 20 Mainnet `blockTime` timestamps + **1-Click Token-2022 Confidential View Toggle** (`ElGamal Ciphertext + ZK Proof`).
4. **Hardened Cloudflare Worker Proxy (`worker/helius-das-proxy.js`, `<= 200 LOC`) + SPL Spam & Risky Delegate Engine (`js/risk-analyzer.js`):**
   - Server-side `env.HELIUS_API_KEY` (never shipped to frontend), strict `Origin` CORS allowlist (never `*`), `Base58` input validation, `1 KB` body cap, `7s` upstream timeout, per-IP rate limiting (`429`), security headers (`CSP`, `X-Frame-Options: DENY`, `nosniff`), `60s` edge cache, and redacted `502` error responses.
   - Detects phishing/lure SPL tokens, spoofed `USDC`/`USDT`/`PYUSD`/`SOL`/`JUP` mints, metadata XSS markup, frozen honeypot accounts, and `CRITICAL`/`HIGH`/`MEDIUM` SPL spending delegates.
   - Ships with an offline **"Xem mẫu cảnh báo DAS"** preview toggle on static GitHub Pages and guarantees **0 unconfigured `/api/*` network errors** when no Worker URL is set.
5. **Clean Anti-Monolith Architecture:** Every first-party source file is `<= 350 LOC` (`worker/helius-das-proxy.js` `<= 200 LOC`), zero npm build dependencies, backed by **20 automated Node.js tests** and GitHub Actions CI.

## What Actually Runs & Known Limits
| Component | Status | Notes |
|---|---|---|
| VND Remittance Math + Offline Solana Pay SVG QR + EN/VI Invoice Copy | **100% Live & Tested** | Pure client-side; zero backend cost; covered by `test/solcheck.test.js`. |
| Live Mainnet SOL, USDC, USDT & PYUSD (Token-2022) Balances + Delegate Check | **100% Live (Zero API Key)** | Browser RPC fallback via Ed25519 PDA (`js/solana-pda.js`) + `getMultipleAccounts`. |
| UTC+7 Activity Fingerprint + 0–100 Privacy Score + Confidential View Toggle | **100% Live on Real TXs** | Analyzes real `getSignaturesForAddress(limit=20)` timestamps; Confidential toggle visualizes ElGamal masking. |
| Cloudflare Worker Helius Free DAS Proxy (`worker/helius-das-proxy.js`) | **Code Ready & Unit-Tested (`<= 200 LOC`)** | Ready for free-tier `wrangler deploy` with `HELIUS_API_KEY` secret; live GitHub Pages runs 100% Browser RPC fallback by default unless `?proxy=<worker-url>` or Proxy URL input is set. |
| On-Chain SPL `Revoke` Transaction Signing & Community Traction (50–100 checks) | **Planned (Instagrant M1–M3)** | Current build is read-only audit; wallet signing for one-click delegate revoke is scoped to Instagrant Milestone 1. |

## Run, Test & Deploy Worker Locally
```bash
# Run all 20 unit, Ed25519 PDA, risk, Worker security, anti-monolith & parity tests (zero npm install)
node --test test/solcheck.test.js test/helius-proxy.test.js

# Serve static site locally
npx serve .

# Deploy optional Cloudflare Worker Free Tier proxy (keeps HELIUS_API_KEY off frontend)
npx wrangler secret put HELIUS_API_KEY --config worker/wrangler.toml
npx wrangler deploy --config worker/wrangler.toml
```
