# AGENTS.md — SolCheck VN v2.4

## Purpose
Zero-backend Vietnamese Solana remittance comparator, offline Solana Pay USDC SVG QR generator, and live Mainnet wallet privacy/risk auditor (GitHub Pages + optional Cloudflare Worker Helius Free DAS proxy). Vanilla HTML/CSS/JS, zero npm build deps, Node 22+ built-in test runner.

## Key Files
- `index.html` / `styles.css` — Single-page UI in plain Vietnamese: fees, USDC invoice, wallet check (Desktop + Mobile 375px, `?v=2.4.3`).
- `js/solcheck-core.js` — UMD deterministic math: VND remittance savings, RFC-3986 Solana Pay URI, stablecoin parser, UTC+7 timezone & privacy scoring.
- `js/solana-pda.js` — Zero-dependency Ed25519 off-curve ATA PDA derivation (WebCrypto SHA-256 + BigInt).
- `js/risk-analyzer.js` — UMD SPL spam/phishing token & risky delegate classifier (Helius DAS + browser RPC fallback).
- `js/remittance-pay.js` — Section 1–2 controller (VND calculator, EN/VI invoice copy, offline SVG QR).
- `js/wallet-inspector.js` — Section 3 Mainnet inspector: optional Worker DAS proxy with 100% browser RPC fallback + Token-2022 Confidential simulator.
- `worker/helius-das-proxy.js` — Hardened Cloudflare Worker proxy (`<= 200 LOC`, free tier) calling Helius Free DAS (`getAssetsByOwner` + `getTokenAccounts`) without exposing keys.
- `worker/wrangler.toml` / `worker/.dev.vars.example` — Cloudflare Workers config & secret placeholder.
- `test/solcheck.test.js` & `test/helius-proxy.test.js` — Unit, PDA, risk, Worker security, anti-monolith & parity tests.
- `.github/workflows/ci.yml` — GitHub Actions CI (`node --test test/*.test.js`).

## Run / Test / Deploy Commands (PowerShell / Cross-Platform)
- Test all: `node --test test/solcheck.test.js test/helius-proxy.test.js`
- Preview static site locally: `npx serve .`
- Run Worker locally: `npx wrangler dev --config worker/wrangler.toml`
- Set Worker secret & deploy: `npx wrangler secret put HELIUS_API_KEY --config worker/wrangler.toml` then `npx wrangler deploy --config worker/wrangler.toml`

## Gotchas & Constraints
- **Anti-monolith:** Every first-party source file MUST stay `<= 350 LOC`; `worker/helius-das-proxy.js` MUST stay `<= 200 LOC`.
- **Zero Secrets & Zero `/api/*` Noise:** Never put `HELIUS_API_KEY` in frontend or git. Default `proxyUrl` is empty on `*.github.io` so static Pages makes 0 unconfigured proxy calls and falls back 100% to browser RPC.
- **CDN Cache & Parity:** Bump `?v=X.Y.Z` on modified CSS/JS in `index.html` (`max-age=600` on GitHub Pages) and keep `APP_VERSION` synced across `js/solcheck-core.js`, `index.html`, `README.md`, `AGENTS.md`, and `.github/workflows/ci.yml`.
