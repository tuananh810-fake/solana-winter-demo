# SolCheck VN v2.2 — Solana Remittance Calculator, Solana Pay QR, Live Mainnet Inspector & Privacy Audit

Built for **Superteam Vietnam — Build Station: Winter Challenge | Race Updates (`#WinterChallenge` `#RaceUpdates`)**.

- **Live Zero-Backend Web App (GitHub Pages):** https://tuananh810-fake.github.io/solana-winter-demo/
- **Automated Unit & Asset Tests (`4/4 PASS` + GitHub Actions CI):** `node --test test/solcheck.test.js`
- **Workshop Connection:** Inspired by *Privacy on Solana with Helius* — illustrating both the massive fee advantage of Solana USDC for Vietnamese freelancers and why **Token-2022 Confidential Transfers** (ElGamal + ZK proofs) matter for real-world salary/bounty privacy.

## Key Features (v2.2 — Modular & CI-Verified)
1. **3-Way Payout Comparison for Vietnamese Freelancers (VND):** Compares **SWIFT bank wire** (~\$30, 2–5 days), **Payoneer/Wise** (~2.5%, 1–2 days), and **Solana USDC** (~\$0.0005, ~0.4s finality) with per-payout and annual (12-cycle) VND savings plus 1-click FX presets.
2. **Zero-Cost Solana Pay USDC Invoice & Offline SVG QR Generator:** Generates RFC-compliant `solana:<wallet>?amount=...&spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` URIs and crisp browser-only SVG QR codes (scannable in Phantom/Solflare with zero external API calls) plus 1-click **EN/VI Invoice Message Copy** & SVG download.
3. **Live Solana Mainnet Wallet Inspector & Multi-Factor Privacy Breakdown:** Queries real SOL balance, USDC SPL / live Mainnet slot, and recent transactions with Solscan links using multi-RPC fallback, `?wallet=&amount=` shareable links, Phantom Wallet connection, and a 3-factor **On-Chain Exposure Breakdown**.
4. **SPL Token vs. Token-2022 Confidential Transfers Comparison:** Maps out why ElGamal encryption + ZK proofs + optional auditor keys are critical for real payroll/freelance privacy.
5. **Clean Modular Architecture (New in v2.2):** Split cleanly into `index.html` (245 LOC), `styles.css`, `js/solcheck-core.js`, `js/remittance-pay.js`, and `js/wallet-inspector.js` — zero build step, backed by automated Node tests and `.github/workflows/ci.yml`.

## What Actually Runs & Known Limits
| Component | Status | Notes |
|---|---|---|
| VND Remittance Math + Solana Pay SVG QR + EN/VI Invoice Copy | **100% Live & Tested** | Runs offline in browser; core math & URI RFC encoding covered by `test/solcheck.test.js`. |
| Live Solana Mainnet SOL Balance, Slot & Recent TXs | **100% Live via Multi-RPC Fallback** | Uses public Mainnet RPCs with graceful CORS/403 fallback directly on GitHub Pages. |
| Full SPL Token / Malicious Delegate Scanner | **Planned for v3 (Helius DAS Instagrant)** | Public browser RPCs rate-limit `getTokenAccountsByOwner`; v3 will proxy Helius DAS API via a lightweight Worker. |

## Run & Test Locally
```bash
# Run automated unit & modular asset tests (4/4 PASS, zero npm install required)
node --test test/solcheck.test.js

# Serve locally
npx serve .
```
