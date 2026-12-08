# AevumPay — QDay Aevum B2B `tUSD8` Invoice Escrow & Confirmation-of-Payee Terminal

Built for **Aevum Builder Challenge #1 (DoraHacks)** on **QDay Aevum Testnet (Chain ID `44005` / `0xabe5`)**.

- **Live Deployment:** https://aevumpay.admin-null0.workers.dev
- **Repository:** https://github.com/AdminNull0/aevum-pay
- **Target Network:** QDay Aevum Testnet (`https://rpc-test.qday.info`, Chain ID `44005`)
- **Settlement Token:** Official `tUSD8` (`0x456569838f1d43009A91ebA4263147Afd7233483`, 6 decimals)

## Architecture

1. **Solidity Escrow Contract (`contracts/AevumInvoiceEscrow.sol`):**
   - `createInvoice`, `fundInvoice`, `releaseEscrow`, and `refundExpired`
   - Cryptographic `payeeVerificationHash` (`keccak256(abi.encodePacked(normalizedPayeeName, payee))`) binding before `tUSD8` funds lock
   - Non-reentrant state transitions and `0.15%` (`15 bps`) protocol fee calculation
2. **Core Engine (`src/core/`):**
   - `aevumRpc.ts`: Live JSON-RPC 2.0 telemetry (`eth_chainId`, `eth_blockNumber`, `eth_gasPrice`, `eth_getBalance`, `eth_getTransactionCount`, `eth_getCode`, `eth_getTransactionReceipt`) with strict outbound host allowlist (`rpc-test.qday.info`)
   - `invoiceEngine.ts`: Deterministic Confirmation-of-Payee `SHA-256` + `keccak256` digests, 6-decimal `tUSD8` fee splits, and `viem` ABI calldata encoding
3. **Edge Worker (`worker/index.ts`):**
   - `GET /api/health`
   - `POST /api/account/inspect`
   - `POST /api/invoice/verify-payee`
   - `POST /api/receipt/verify`
   - `POST /api/ai/risk-brief` (Cloudflare Service Binding `NULL_AI_GATEWAY` -> `null-ai-gateway`, fail-closed `503` if `GATEWAY_TOKEN` unset)
4. **Institutional 4-View Terminal UI (`src/web/`):**
   - Deep Obsidian + Copper + Emerald OKLCH 3-tier tokens (`styles/tokens.css`) and 100% CSS Logical Properties (`styles/app.css`)
   - `Overview`, `Invoice & CoP Desk`, `Testnet Inspector`, `Solidity & Specs`, plus `⌘K` Command Palette (`Escape`-closable)

## Local Setup & Verification

```bash
cd app
npm install
npm test
npm run build
```

Set Worker secrets via `wrangler secret put GATEWAY_TOKEN` (never commit secrets).
