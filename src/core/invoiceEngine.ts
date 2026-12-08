import { encodeFunctionData, encodePacked, getAddress, keccak256, toBytes } from 'viem';
import {
  AEVUM_CHAIN_ID,
  AEVUM_INVOICE_ESCROW_ABI,
  BPS_DENOMINATOR,
  ERC20_APPROVE_ABI,
  ESCROW_FEE_BPS,
  TUSD8_CONTRACT,
  TUSD8_DECIMALS,
} from './constants';
import { formatUnitsFromBigInt, isEvmAddress } from './aevumRpc';

export interface ConfirmationOfPayeeResult {
  normalizedLegalName: string;
  checksumPayeeAddress: `0x${string}`;
  canonicalInput: string;
  sha256Digest: string;
  payeeVerificationHash: `0x${string}`;
  matchState: 'EXACT_BOUND_READY';
}

export interface InvoiceEscrowInput {
  payeeLegalName: string;
  payeeAddress: string;
  payerAddress: string;
  invoiceRef: string;
  amountUsd: number;
  expiryHours: number;
  nowUnixSec?: number;
}

export interface InvoiceEscrowPayload {
  chainId: number;
  tokenSymbol: 'tUSD8';
  tokenAddress: string;
  tokenDecimals: number;
  invoiceRef: string;
  invoiceRefHash: `0x${string}`;
  invoiceId: `0x${string}`;
  payerAddress: `0x${string}`;
  payeeAddress: `0x${string}`;
  cop: ConfirmationOfPayeeResult;
  grossAmountUsd: number;
  grossAmountAtomic: string;
  feeBps: number;
  feeAmountAtomic: string;
  feeAmountFormatted: string;
  netPayeeAtomic: string;
  netPayeeFormatted: string;
  expiresAtUnix: number;
  expiresAtIso: string;
  escrowStatus: 'COP_VERIFIED_READY';
  calldata: {
    approveTUsd8: `0x${string}`;
    createInvoice: `0x${string}`;
    fundInvoice: `0x${string}`;
    releaseEscrow: `0x${string}`;
  };
}

export interface RailFeePoint {
  tierLabel: string;
  amountUsd: number;
  aevumFeeUsd: number;
  swiftFeeUsd: number;
  cardFeeUsd: number;
  savingsVsSwiftUsd: number;
}

export function normalizeLegalName(rawName: string): string {
  const cleaned = rawName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

  if (cleaned.length < 2) {
    throw new Error('Payee legal name must contain at least 2 alphanumeric characters');
  }
  return cleaned;
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digestBuffer = await crypto.subtle.digest('SHA-256', bytes);
  const view = new Uint8Array(digestBuffer);
  return `0x${Array.from(view, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

export async function computeConfirmationOfPayee(
  payeeLegalName: string,
  payeeAddress: string,
): Promise<ConfirmationOfPayeeResult> {
  if (!isEvmAddress(payeeAddress)) {
    throw new Error('Invalid payee EVM address');
  }
  const normalizedLegalName = normalizeLegalName(payeeLegalName);
  const checksumPayeeAddress = getAddress(payeeAddress);
  const canonicalInput = `AEVUM_COP_V1|${AEVUM_CHAIN_ID}|${normalizedLegalName}|${checksumPayeeAddress.toLowerCase()}`;
  const sha256Digest = await sha256Hex(canonicalInput);
  const payeeVerificationHash = keccak256(
    encodePacked(['string', 'address'], [normalizedLegalName, checksumPayeeAddress]),
  );

  return {
    normalizedLegalName,
    checksumPayeeAddress,
    canonicalInput,
    sha256Digest,
    payeeVerificationHash,
    matchState: 'EXACT_BOUND_READY',
  };
}

export async function computeInvoiceEscrowPayload(
  input: InvoiceEscrowInput,
): Promise<InvoiceEscrowPayload> {
  if (!isEvmAddress(input.payerAddress)) {
    throw new Error('Invalid payer EVM address');
  }
  if (!Number.isFinite(input.amountUsd) || input.amountUsd < 1 || input.amountUsd > 10_000_000) {
    throw new Error('Invoice amount must be between $1 and $10,000,000 tUSD8');
  }
  if (!Number.isFinite(input.expiryHours) || input.expiryHours < 1 || input.expiryHours > 2160) {
    throw new Error('Expiry window must be between 1 and 2,160 hours');
  }

  const trimmedRef = input.invoiceRef.trim();
  if (trimmedRef.length < 3 || trimmedRef.length > 64) {
    throw new Error('Invoice reference must be 3 to 64 characters');
  }

  const cop = await computeConfirmationOfPayee(input.payeeLegalName, input.payeeAddress);
  const payerChecksum = getAddress(input.payerAddress);

  const grossAtomic = BigInt(Math.round(input.amountUsd * 10 ** TUSD8_DECIMALS));
  const feeAtomic = (grossAtomic * BigInt(ESCROW_FEE_BPS)) / BigInt(BPS_DENOMINATOR);
  const netAtomic = grossAtomic - feeAtomic;

  const nowSec = input.nowUnixSec ?? Math.floor(Date.now() / 1000);
  const expiresAtUnix = nowSec + Math.round(input.expiryHours * 3600);
  const expiresAtIso = new Date(expiresAtUnix * 1000).toISOString();

  const invoiceRefHash = keccak256(toBytes(trimmedRef));
  const invoiceId = keccak256(
    encodePacked(
      ['bytes32', 'address', 'address', 'uint256'],
      [invoiceRefHash, payerChecksum, cop.checksumPayeeAddress, grossAtomic],
    ),
  );

  const approveTUsd8 = encodeFunctionData({
    abi: ERC20_APPROVE_ABI,
    functionName: 'approve',
    args: [TUSD8_CONTRACT, grossAtomic],
  });

  const createInvoice = encodeFunctionData({
    abi: AEVUM_INVOICE_ESCROW_ABI,
    functionName: 'createInvoice',
    args: [
      invoiceId,
      cop.checksumPayeeAddress,
      grossAtomic,
      BigInt(expiresAtUnix),
      cop.payeeVerificationHash,
      invoiceRefHash,
    ],
  });

  const fundInvoice = encodeFunctionData({
    abi: AEVUM_INVOICE_ESCROW_ABI,
    functionName: 'fundInvoice',
    args: [invoiceId, cop.payeeVerificationHash],
  });

  const releaseEscrow = encodeFunctionData({
    abi: AEVUM_INVOICE_ESCROW_ABI,
    functionName: 'releaseEscrow',
    args: [invoiceId],
  });

  return {
    chainId: AEVUM_CHAIN_ID,
    tokenSymbol: 'tUSD8',
    tokenAddress: TUSD8_CONTRACT,
    tokenDecimals: TUSD8_DECIMALS,
    invoiceRef: trimmedRef,
    invoiceRefHash,
    invoiceId,
    payerAddress: payerChecksum,
    payeeAddress: cop.checksumPayeeAddress,
    cop,
    grossAmountUsd: Number(input.amountUsd.toFixed(2)),
    grossAmountAtomic: grossAtomic.toString(),
    feeBps: ESCROW_FEE_BPS,
    feeAmountAtomic: feeAtomic.toString(),
    feeAmountFormatted: formatUnitsFromBigInt(feeAtomic, TUSD8_DECIMALS, 4),
    netPayeeAtomic: netAtomic.toString(),
    netPayeeFormatted: formatUnitsFromBigInt(netAtomic, TUSD8_DECIMALS, 4),
    expiresAtUnix,
    expiresAtIso,
    escrowStatus: 'COP_VERIFIED_READY',
    calldata: {
      approveTUsd8,
      createInvoice,
      fundInvoice,
      releaseEscrow,
    },
  };
}

export function computeRailComparison(
  tiers: readonly number[] = [1_000, 10_000, 50_000, 100_000],
): RailFeePoint[] {
  return tiers.map((amountUsd) => {
    const aevumFeeUsd = Number(((amountUsd * ESCROW_FEE_BPS) / BPS_DENOMINATOR).toFixed(2));
    const swiftFeeUsd = Number((amountUsd * 0.026 + 35).toFixed(2));
    const cardFeeUsd = Number((amountUsd * 0.029 + 0.3).toFixed(2));
    const savingsVsSwiftUsd = Number((swiftFeeUsd - aevumFeeUsd).toFixed(2));
    const tierLabel = amountUsd >= 1000 ? `$${Math.round(amountUsd / 1000)}k` : `$${amountUsd}`;
    return {
      tierLabel,
      amountUsd,
      aevumFeeUsd,
      swiftFeeUsd,
      cardFeeUsd,
      savingsVsSwiftUsd,
    };
  });
}
