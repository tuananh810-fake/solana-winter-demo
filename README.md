# SolCheck VN v2.3 — Solana Remittance Calculator, Offline Solana Pay QR, Zero-Key ATA PDA Inspector & Token-2022 Privacy Audit

Built for **Superteam Vietnam — Build Station: Winter Challenge | Race Updates (`#WinterChallenge` `#RaceUpdates`)**.

- **Live Zero-Backend Web App (GitHub Pages):** https://tuananh810-fake.github.io/solana-winter-demo/
- **Demo Video (Race Update #1, 2m19s Vietnamese Walkthrough):** https://github.com/tuananh810-fake/solana-winter-demo/releases/download/v2.3.0/solcheck_vn_final.mp4
- **Automated Unit, Ed25519 PDA & Parity Tests (`10/10 PASS` + GitHub Actions CI):** `node --test test/solcheck.test.js`
- **Workshop Connection:** Inspired by *Privacy on Solana with Helius* — combining practical Vietnamese freelancer remittance savings with a live Mainnet privacy & **Token-2022 Confidential Transfers** interactive demo.

## Architectural Breakthrough in v2.3 — Zero-API-Key Browser ATA PDA Derivation
Public browser-accessible Solana RPCs block indexed scans (`getTokenAccountsByOwner` → HTTP `403 Indexed requests require a personal token`). Instead of requiring a backend server or leaking an API key in frontend code, **SolCheck VN v2.3** ships a **pure 130-LOC zero-dependency Ed25519 off-curve PDA engine (`js/solana-pda.js`)** using native WebCrypto SHA-256 + `BigInt` twisted Edwards arithmetic:

```text
Wallet Pubkey + Mint (USDC / USDT / PYUSD Token-2022)
        │
        ▼  [Browser WebCrypto SHA-256 + Ed25519 Off-Curve Check]
Deterministic Associated Token Account (ATA PDA)
        │
        ▼  [1 Batched Non-Indexed getMultipleAccounts Call · HTTP 200 CORS]
Live Mainnet USDC + USDT + PYUSD (Token-2022) Balances + Delegate Audit (0 API Key)
```

## Key Features (v2.3 — Modular & CI-Verified)
1. **3-Way Payout Comparison for Vietnamese Freelancers (VND):** Compares **SWIFT bank wire** (~\$30, 2–5 days), **Payoneer/Wise** (~2.5%, 1–2 days), and **Solana USDC** (~\$0.0005, ~0.4s finality) with per-payout and annual (12-cycle) VND savings plus 1-click FX presets (`25.5k / 26k / 26.5k`).
2. **Zero-Cost Solana Pay USDC Invoice & Offline SVG QR Generator:** Features a two-way synced `Số tiền (USDC)` + `Nội dung thanh toán` form, generates RFC-3986-compliant `solana:<wallet>?amount=...&spl-token=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&label=...&message=...&memo=...` URIs and offline SVG QR codes scannable in Phantom/Solflare, plus 1-click **EN/VI Invoice Copy (`Copy Invoice (EN)` / `Copy Hóa đơn (VI)`)**, SVG download, and shareable `?wallet=&amount=&memo=` links.
3. **Live Mainnet Wallet Inspector (Zero-Key ATA PDA) & 0–100 Privacy Audit:**
   - Queries real Mainnet **SOL** balance, **USDC (SPL)**, **USDT (SPL)**, and **PYUSD (Token-2022)** via deterministic ATA PDA derivation + `getMultipleAccounts` (`30s` TTL cache).
   - Computes a real **UTC+7 Vietnam Timezone Activity Fingerprint** from the last 20 Mainnet `blockTime` timestamps and checks all 3 stablecoin ATAs for active spending `delegate` approvals.
   - **1-Click Token-2022 Confidential View Toggle:** Instantly switches the live Mainnet wallet view between **SPL công khai** (plaintext balances & amounts) and **Token-2022 Confidential Transfers** (`ElGamal Ciphertext + ZK Proof` + optional Auditor Key).
   - Optional local-only **Helius RPC API Key** input (memory-only, never stored or sent elsewhere) for power users.
4. **Clean Anti-Monolith Architecture (All Files `<= 350 LOC`):** Single source of truth in `js/solcheck-core.js` + `js/solana-pda.js`, zero build step, zero runtime/test drift, backed by **10 automated Node tests** and GitHub Actions CI.

## What Actually Runs & Known Limits
| Component | Status | Notes |
|---|---|---|
| VND Remittance Math + Offline Solana Pay SVG QR + EN/VI Invoice Copy | **100% Live & Tested** | Pure client-side; zero backend cost; covered by `test/solcheck.test.js`. |
| Live Mainnet SOL, USDC, USDT & PYUSD (Token-2022) Balances + Delegate Check | **100% Live (Zero API Key)** | Derived client-side via Ed25519 PDA (`js/solana-pda.js`) and queried via non-indexed `getMultipleAccounts`. |
| UTC+7 Activity Fingerprint + 0–100 Privacy Score + Confidential View Toggle | **100% Live on Real TXs** | Analyzes real `getSignaturesForAddress(limit=20)` timestamps; Confidential toggle visualizes ElGamal masking on live data. |
| Arbitrary Long-Tail SPL Token / NFT Spam Discovery | **Optional Helius RPC / v3 Instagrant** | Non-indexed PDA covers major stablecoins (USDC/USDT/PYUSD); scanning all unknown mints requires an indexed Helius DAS key. |

## Run & Test Locally
```bash
# Run automated unit, Ed25519 PDA, anti-monolith & parity tests (10/10 PASS, zero npm install)
node --test test/solcheck.test.js

# Serve locally
npx serve .
```
