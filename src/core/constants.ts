export const AEVUM_CHAIN_ID = 44005;
export const AEVUM_CHAIN_ID_HEX = '0xabe5' as const;
export const AEVUM_NETWORK_NAME = 'QDay Aevum Testnet' as const;
export const AEVUM_RPC_URL = 'https://rpc-test.qday.info' as const;
export const AEVUM_EXPLORER_URL = 'https://explorer-test.qday.info' as const;
export const AEVUM_FAUCET_URL = 'https://faucet.qday.info' as const;

export const TUSD8_CONTRACT = '0x456569838f1d43009A91ebA4263147Afd7233483' as const;
export const TUSD8_DECIMALS = 6;
export const TQDAY_DECIMALS = 18;

export const ESCROW_FEE_BPS = 15; // 0.15%
export const BPS_DENOMINATOR = 10_000;

export const NULL_AI_GATEWAY_URL = 'https://null-ai-gateway.admin-null0.workers.dev' as const;

export const ALLOWED_OUTBOUND_HOSTS = new Set<string>(['rpc-test.qday.info']);

export const AEVUM_INVOICE_ESCROW_ABI = [
  {
    type: 'constructor',
    inputs: [
      { name: '_tUsd8', type: 'address' },
      { name: '_feeCollector', type: 'address' },
    ],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'FEE_BPS',
    inputs: [],
    outputs: [{ name: '', type: 'uint16' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'tUsd8',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'feeCollector',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
    stateMutability: 'view',
  },
  {
    type: 'function',
    name: 'createInvoice',
    inputs: [
      { name: 'invoiceId', type: 'bytes32' },
      { name: 'payee', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'expiresAt', type: 'uint64' },
      { name: 'payeeVerificationHash', type: 'bytes32' },
      { name: 'invoiceRefHash', type: 'bytes32' },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'fundInvoice',
    inputs: [
      { name: 'invoiceId', type: 'bytes32' },
      { name: 'expectedPayeeVerificationHash', type: 'bytes32' },
    ],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'releaseEscrow',
    inputs: [{ name: 'invoiceId', type: 'bytes32' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'refundExpired',
    inputs: [{ name: 'invoiceId', type: 'bytes32' }],
    outputs: [],
    stateMutability: 'nonpayable',
  },
  {
    type: 'function',
    name: 'invoices',
    inputs: [{ name: '', type: 'bytes32' }],
    outputs: [
      { name: 'payer', type: 'address' },
      { name: 'payee', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'feeAmount', type: 'uint256' },
      { name: 'expiresAt', type: 'uint64' },
      { name: 'payeeVerificationHash', type: 'bytes32' },
      { name: 'invoiceRefHash', type: 'bytes32' },
      { name: 'status', type: 'uint8' },
    ],
    stateMutability: 'view',
  },
  {
    type: 'event',
    name: 'InvoiceCreated',
    inputs: [
      { name: 'invoiceId', type: 'bytes32', indexed: true },
      { name: 'payer', type: 'address', indexed: true },
      { name: 'payee', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'expiresAt', type: 'uint64', indexed: false },
      { name: 'payeeVerificationHash', type: 'bytes32', indexed: false },
    ],
    anonymous: false,
  },
  {
    type: 'event',
    name: 'EscrowFunded',
    inputs: [
      { name: 'invoiceId', type: 'bytes32', indexed: true },
      { name: 'payer', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
    ],
    anonymous: false,
  },
  {
    type: 'event',
    name: 'EscrowReleased',
    inputs: [
      { name: 'invoiceId', type: 'bytes32', indexed: true },
      { name: 'payee', type: 'address', indexed: true },
      { name: 'netAmount', type: 'uint256', indexed: false },
      { name: 'feeAmount', type: 'uint256', indexed: false },
    ],
    anonymous: false,
  },
  {
    type: 'event',
    name: 'EscrowRefunded',
    inputs: [
      { name: 'invoiceId', type: 'bytes32', indexed: true },
      { name: 'payer', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
    ],
    anonymous: false,
  },
] as const;

export const ERC20_APPROVE_ABI = [
  {
    type: 'function',
    name: 'approve',
    inputs: [
      { name: 'spender', type: 'address' },
      { name: 'value', type: 'uint256' },
    ],
    outputs: [{ name: '', type: 'bool' }],
    stateMutability: 'nonpayable',
  },
] as const;

export const AEVUM_DEFAULT_PAYER = '0x1111111111111111111111111111111111111111' as const;
export const AEVUM_DEFAULT_PAYEE = '0x2222222222222222222222222222222222222222' as const;
