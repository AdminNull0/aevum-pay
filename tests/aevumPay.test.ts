import { describe, expect, it } from 'vitest';
import {
  AEVUM_CHAIN_ID,
  AEVUM_CHAIN_ID_HEX,
  AEVUM_DEFAULT_PAYEE,
  AEVUM_DEFAULT_PAYER,
  TUSD8_CONTRACT,
} from '../src/core/constants';
import {
  assertAllowedRpcUrl,
  formatUnitsFromBigInt,
  getAevumNetworkSnapshot,
  inspectAevumAccount,
  isEvmAddress,
  isTxHash,
  verifyAevumReceipt,
} from '../src/core/aevumRpc';
import {
  computeConfirmationOfPayee,
  computeInvoiceEscrowPayload,
  computeRailComparison,
  normalizeLegalName,
} from '../src/core/invoiceEngine';
import worker from '../worker/index';

describe('AevumPay Confirmation-of-Payee & Escrow Engine', () => {
  it('normalizes payee legal names deterministically', () => {
    expect(normalizeLegalName('  Meridian Freight, LLC.  ')).toBe('MERIDIAN FREIGHT LLC');
    expect(normalizeLegalName('Café & Co. S.A.')).toBe('CAFE CO S A');
  });

  it('produces identical SHA-256 CoP digest regardless of address case or punctuation', async () => {
    const a = await computeConfirmationOfPayee(
      'Meridian Freight, LLC.',
      '0x456569838f1d43009a91eba4263147afd7233483',
    );
    const b = await computeConfirmationOfPayee(
      'meridian freight llc',
      '0x456569838f1d43009A91ebA4263147Afd7233483',
    );
    expect(a.sha256Digest).toBe(b.sha256Digest);
    expect(a.payeeVerificationHash).toBe(b.payeeVerificationHash);
    expect(a.sha256Digest).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('computes 6-decimal tUSD8 atomic escrow amounts, 15 bps fee, and ABI calldata', async () => {
    const payload = await computeInvoiceEscrowPayload({
      payeeLegalName: 'Apex Semiconductor Corp',
      payeeAddress: AEVUM_DEFAULT_PAYEE,
      payerAddress: AEVUM_DEFAULT_PAYER,
      invoiceRef: 'INV-2026-9001',
      amountUsd: 10_000,
      expiryHours: 48,
      nowUnixSec: 1_796_000_000,
    });

    expect(payload.chainId).toBe(AEVUM_CHAIN_ID);
    expect(payload.grossAmountAtomic).toBe('10000000000');
    expect(payload.feeAmountAtomic).toBe('15000000');
    expect(payload.feeAmountFormatted).toBe('15');
    expect(payload.netPayeeAtomic).toBe('9985000000');
    expect(payload.netPayeeFormatted).toBe('9985');
    expect(payload.expiresAtUnix).toBe(1_796_000_000 + 48 * 3600);
    expect(payload.calldata.createInvoice).toMatch(/^0x[0-9a-f]+$/);
    expect(payload.calldata.fundInvoice).toMatch(/^0x[0-9a-f]+$/);
    expect(payload.calldata.approveTUsd8).toMatch(/^0x095ea7b3/);
  });

  it('computes deterministic rail fee savings vs SWIFT and Card', () => {
    const table = computeRailComparison([10_000]);
    expect(table[0]?.aevumFeeUsd).toBe(15);
    expect(table[0]?.swiftFeeUsd).toBe(295);
    expect(table[0]?.savingsVsSwiftUsd).toBe(280);
  });

  it('rejects non-allowlisted outbound RPC hosts (anti-SSRF)', () => {
    expect(() => assertAllowedRpcUrl('http://169.254.169.254/latest/meta-data')).toThrow();
    expect(() => assertAllowedRpcUrl('https://evil.example.com')).toThrow();
    expect(assertAllowedRpcUrl('https://rpc-test.qday.info').hostname).toBe('rpc-test.qday.info');
  });

  it('validates EVM addresses, tx hashes, and bigint unit formatting', () => {
    expect(isEvmAddress(TUSD8_CONTRACT)).toBe(true);
    expect(isEvmAddress('0x123')).toBe(false);
    expect(isTxHash(`0x${'a'.repeat(64)}`)).toBe(true);
    expect(isTxHash('0xdeadbeef')).toBe(false);
    expect(formatUnitsFromBigInt(1_500_000_000n, 9, 4)).toBe('1.5');
  });
});

describe('Worker Security & Fail-Closed Boundaries', () => {
  const mockEnv = {
    ASSETS: {
      fetch: async () => new Response('ok', { status: 200 }),
    } as unknown as Fetcher,
  };

  it('fails closed HTTP 503 on /api/ai/risk-brief when GATEWAY_TOKEN is unset', async () => {
    const req = new Request('https://aevumpay.admin-null0.workers.dev/api/ai/risk-brief', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        payeeLegalName: 'Meridian Freight LLC',
        payeeAddress: AEVUM_DEFAULT_PAYEE,
        invoiceRef: 'INV-1001',
        amountUsd: 5000,
        expiryHours: 24,
      }),
    });
    const res = await worker.fetch(req, mockEnv);
    expect(res.status).toBe(503);
    expect(res.headers.get('Vary')).toBe('Origin');
    expect(res.headers.get('X-Frame-Options')).toBe('DENY');
  });

  it('rejects unknown properties with Zod .strict() HTTP 400', async () => {
    const req = new Request('https://aevumpay.admin-null0.workers.dev/api/account/inspect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        address: TUSD8_CONTRACT,
        role: 'admin',
      }),
    });
    const res = await worker.fetch(req, mockEnv);
    expect(res.status).toBe(400);
  });

  it('enforces exact CORS origin allowlist without wildcard reflection', async () => {
    const req = new Request('https://aevumpay.admin-null0.workers.dev/api/invoice/verify-payee', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://untrusted.example.org',
      },
      body: JSON.stringify({
        payeeLegalName: 'Meridian Freight LLC',
        payeeAddress: AEVUM_DEFAULT_PAYEE,
        payerAddress: AEVUM_DEFAULT_PAYER,
        invoiceRef: 'INV-1002',
        amountUsd: 1000,
        expiryHours: 24,
      }),
    });
    const res = await worker.fetch(req, mockEnv);
    expect(res.status).toBe(200);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});

describe('Live QDay Aevum Testnet RPC (https://rpc-test.qday.info)', () => {
  it(
    'fetches live chainId 44005 (0xabe5), blockNumber, gasPrice, and tUSD8 bytecode',
    async () => {
      const snap = await getAevumNetworkSnapshot();
      expect(snap.chainIdHex).toBe(AEVUM_CHAIN_ID_HEX);
      expect(snap.chainIdDecimal).toBe(AEVUM_CHAIN_ID);
      expect(snap.chainMatchesAevum).toBe(true);
      expect(snap.blockNumber).toBeGreaterThan(4_000_000);
      expect(BigInt(snap.gasPriceWei)).toBeGreaterThan(0n);
      expect(snap.tUsd8Deployed).toBe(true);
      expect(snap.tUsd8CodeBytes).toBeGreaterThan(50);
    },
    15_000,
  );

  it(
    'inspects official tUSD8 contract account state live on Aevum Testnet',
    async () => {
      const account = await inspectAevumAccount(TUSD8_CONTRACT);
      expect(account.isContract).toBe(true);
      expect(account.codeBytes).toBeGreaterThan(50);
      expect(account.nonce).toBeGreaterThanOrEqual(0);
    },
    15_000,
  );

  it(
    'queries eth_getTransactionReceipt cleanly for an unindexed hash',
    async () => {
      const receipt = await verifyAevumReceipt(`0x${'0'.repeat(64)}`);
      expect(receipt.found).toBe(false);
      expect(receipt.status).toBe('not_found');
    },
    15_000,
  );
});

import compiledEscrow from '../contracts/AevumInvoiceEscrow.compiled.json';

describe('Solidity Contract Compilation Artifact', () => {
  it('verifies AevumInvoiceEscrow.compiled.json has valid bytecode and escrow ABI', () => {
    const artifact = compiledEscrow as {
      contractName: string;
      bytecode: string;
      bytecodeBytes: number;
      abi: Array<{ name?: string; type: string }>;
    };
    expect(artifact.contractName).toBe('AevumInvoiceEscrow');
    expect(artifact.bytecode.startsWith('0x')).toBe(true);
    expect(artifact.bytecodeBytes).toBeGreaterThan(1500);
    const fnNames = new Set(artifact.abi.map((item) => item.name).filter(Boolean));
    expect(fnNames.has('createInvoice')).toBe(true);
    expect(fnNames.has('fundInvoice')).toBe(true);
    expect(fnNames.has('releaseEscrow')).toBe(true);
    expect(fnNames.has('refundExpired')).toBe(true);
  });
});
