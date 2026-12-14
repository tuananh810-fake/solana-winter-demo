# SolCheck VN — Solana Remittance Calculator, Live Mainnet Inspector & Privacy Audit

Built for **Superteam Vietnam — Build Station: Winter Challenge | Race Updates (`#WinterChallenge` `#RaceUpdates`)**.

- **Live Zero-Backend Web App (GitHub Pages):** https://tuananh810-fake.github.io/solana-winter-demo/
- **Workshop Connection:** Designed around *Privacy on Solana with Helius* — illustrating both the massive fee advantage of Solana USDC for Vietnamese freelancers and why **Token-2022 Confidential Transfers** matter for real-world salary/bounty privacy.

## Key Features (v2.1)
1. **3-Way Payout Comparison for Vietnamese Freelancers (VND):** Compares **SWIFT bank wire** (~30 USD, 2–5 days), **Payoneer/Wise** (~2.5%, 1–2 days), and **Solana USDC** (~0.0005 USD, ~0.4s finality) with per-payout and annual (12-cycle) VND savings plus 1-click FX presets.
2. **Zero-Cost Solana Pay USDC Invoice & Offline SVG QR Generator:** Generates standards-compliant `solana:<wallet>?amount=...&spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` URIs and crisp browser-only SVG QR codes (scannable in Phantom/Solflare with zero external API calls) plus 1-click **EN/VI Invoice Message Copy** & SVG download.
3. **Live Solana Mainnet Wallet Inspector & Multi-Factor Privacy Breakdown:** Queries real SOL balance, USDC SPL / live Mainnet slot, and recent transactions with Solscan links using multi-RPC fallback, Enter-to-search, `?wallet=&amount=` shareable links, Phantom Wallet connection, and a 3-factor **On-Chain Exposure Breakdown**.
4. **SPL Token vs. Token-2022 Confidential Transfers Comparison:** Maps out why ElGamal encryption + ZK proofs + optional auditor keys are critical for real payroll/freelance privacy.

## Run Locally
Zero dependencies, zero build step — open `index.html` directly in any modern browser or serve statically:
```bash
npx serve .
```
