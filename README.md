# SolCheck VN — Solana Remittance Calculator, Live Mainnet Inspector & Privacy Audit

Built for **Superteam Vietnam — Build Station: Winter Challenge | Race Updates (`#WinterChallenge` `#RaceUpdates`)**.

- **Live Zero-Backend Web App (GitHub Pages):** https://tuananh810-fake.github.io/solana-winter-demo/
- **Workshop Connection:** Designed around *Privacy on Solana with Helius* — illustrating both the massive fee advantage of Solana USDC for Vietnamese freelancers and why **Token-2022 Confidential Transfers** matter for real-world salary/bounty privacy.

## Key Features
1. **3-Way Payout Comparison for Vietnamese Freelancers (VND):** Compares **SWIFT bank wire** (~30 USD, 2–5 days), **Payoneer/Wise** (~2.5%, 1–2 days), and **Solana USDC** (~0.0005 USD, ~0.4s finality) with per-payout and annual (12-cycle) VND savings.
2. **Live Solana Mainnet Wallet & USDC SPL Inspector:** Queries real SOL balance, USDC SPL balance (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`), and the 5 most recent confirmed transactions with direct Solscan links using multi-RPC fallback (`solana-rpc.publicnode.com` + `api.mainnet-beta.solana.com`) and optional **Phantom Wallet** connection.
3. **On-Chain Privacy Audit & Token-2022 Confidential Transfers Comparison:** Demonstrates how any public wallet immediately reveals balance, activity cadence, and transaction history—and maps out how **Token-2022 Confidential Transfers** (ElGamal encryption + ZK proofs + optional auditor key) protect real payroll/freelance privacy.

## Run Locally
Zero dependencies, zero build step — open `index.html` directly in any modern browser or serve statically:
```bash
npx serve .
```
