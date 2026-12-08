import {
  AEVUM_CHAIN_ID,
  AEVUM_EXPLORER_URL,
  AEVUM_RPC_URL,
  ALLOWED_OUTBOUND_HOSTS,
  TQDAY_DECIMALS,
  TUSD8_CONTRACT,
} from './constants';

export interface AevumNetworkSnapshot {
  chainIdHex: string;
  chainIdDecimal: number;
  chainMatchesAevum: boolean;
  blockNumber: number;
  blockHex: string;
  gasPriceWei: string;
  gasPriceGwei: string;
  tUsd8Address: string;
  tUsd8Deployed: boolean;
  tUsd8CodeBytes: number;
  rpcUrl: string;
  explorerUrl: string;
  checkedAtIso: string;
}

export interface AevumAccountInspection {
  address: string;
  balanceWei: string;
  balanceTqday: string;
  nonce: number;
  isContract: boolean;
  codeBytes: number;
  explorerUrl: string;
  checkedAtIso: string;
}

export interface AevumReceiptVerification {
  found: boolean;
  txHash: string;
  status: 'confirmed' | 'reverted' | 'not_found';
  blockNumber: number | null;
  gasUsed: string | null;
  effectiveGasPriceWei: string | null;
  from: string | null;
  to: string | null;
  contractAddress: string | null;
  logsCount: number;
  explorerUrl: string;
  checkedAtIso: string;
}

interface JsonRpcResponse<T> {
  jsonrpc: string;
  id: number;
  result?: T;
  error?: { code: number; message: string };
}

interface RawReceipt {
  status?: string;
  blockNumber?: string;
  gasUsed?: string;
  effectiveGasPrice?: string;
  from?: string;
  to?: string | null;
  contractAddress?: string | null;
  logs?: unknown[];
}

interface RawTransaction {
  from?: string;
  to?: string | null;
}

export function isEvmAddress(value: string): value is `0x${string}` {
  return /^0x[0-9a-fA-F]{40}$/.test(value);
}

export function isTxHash(value: string): value is `0x${string}` {
  return /^0x[0-9a-fA-F]{64}$/.test(value);
}

export function assertAllowedRpcUrl(candidateUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(candidateUrl);
  } catch {
    throw new Error('Invalid outbound RPC URL');
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_OUTBOUND_HOSTS.has(parsed.hostname)) {
    throw new Error(`Outbound host rejected by allowlist: ${parsed.hostname}`);
  }
  return parsed;
}

export function formatUnitsFromBigInt(value: bigint, decimals: number, maxFraction = 6): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  const rem = abs % base;
  if (rem === 0n) {
    return `${negative ? '-' : ''}${whole.toString()}`;
  }
  const padded = rem.toString().padStart(decimals, '0').slice(0, maxFraction).replace(/0+$/, '');
  return padded.length > 0
    ? `${negative ? '-' : ''}${whole.toString()}.${padded}`
    : `${negative ? '-' : ''}${whole.toString()}`;
}

export async function rpcCall<T>(
  method: string,
  params: unknown[],
  rpcUrl: string = AEVUM_RPC_URL,
): Promise<T> {
  const validatedUrl = assertAllowedRpcUrl(rpcUrl);
  const response = await fetch(validatedUrl.toString(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method,
      params,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    throw new Error(`Aevum RPC HTTP ${response.status}`);
  }

  const payload = (await response.json()) as JsonRpcResponse<T>;
  if (payload.error) {
    throw new Error(`Aevum RPC error ${payload.error.code}: ${payload.error.message}`);
  }
  if (payload.result === undefined) {
    throw new Error(`Aevum RPC returned empty result for ${method}`);
  }
  return payload.result;
}

export async function getAevumNetworkSnapshot(
  rpcUrl: string = AEVUM_RPC_URL,
): Promise<AevumNetworkSnapshot> {
  const [chainIdHex, blockHex, gasPriceHex, tUsd8Code] = await Promise.all([
    rpcCall<string>('eth_chainId', [], rpcUrl),
    rpcCall<string>('eth_blockNumber', [], rpcUrl),
    rpcCall<string>('eth_gasPrice', [], rpcUrl),
    rpcCall<string>('eth_getCode', [TUSD8_CONTRACT, 'latest'], rpcUrl),
  ]);

  const chainIdDecimal = Number.parseInt(chainIdHex, 16);
  const blockNumber = Number.parseInt(blockHex, 16);
  const gasPriceWei = BigInt(gasPriceHex);
  const codeHex = tUsd8Code.startsWith('0x') ? tUsd8Code.slice(2) : tUsd8Code;
  const tUsd8CodeBytes = codeHex.length / 2;

  return {
    chainIdHex: chainIdHex.toLowerCase(),
    chainIdDecimal,
    chainMatchesAevum: chainIdDecimal === AEVUM_CHAIN_ID,
    blockNumber,
    blockHex: blockHex.toLowerCase(),
    gasPriceWei: gasPriceWei.toString(),
    gasPriceGwei: formatUnitsFromBigInt(gasPriceWei, 9, 4),
    tUsd8Address: TUSD8_CONTRACT,
    tUsd8Deployed: tUsd8CodeBytes > 0,
    tUsd8CodeBytes,
    rpcUrl,
    explorerUrl: AEVUM_EXPLORER_URL,
    checkedAtIso: new Date().toISOString(),
  };
}

export async function inspectAevumAccount(
  address: string,
  rpcUrl: string = AEVUM_RPC_URL,
): Promise<AevumAccountInspection> {
  if (!isEvmAddress(address)) {
    throw new Error('Invalid EVM address format');
  }

  const [balanceHex, nonceHex, code] = await Promise.all([
    rpcCall<string>('eth_getBalance', [address, 'latest'], rpcUrl),
    rpcCall<string>('eth_getTransactionCount', [address, 'latest'], rpcUrl),
    rpcCall<string>('eth_getCode', [address, 'latest'], rpcUrl),
  ]);

  const balanceWei = BigInt(balanceHex);
  const nonce = Number.parseInt(nonceHex, 16);
  const codeBytes = (code.startsWith('0x') ? code.slice(2) : code).length / 2;

  return {
    address,
    balanceWei: balanceWei.toString(),
    balanceTqday: formatUnitsFromBigInt(balanceWei, TQDAY_DECIMALS, 6),
    nonce,
    isContract: codeBytes > 0,
    codeBytes,
    explorerUrl: `${AEVUM_EXPLORER_URL}/address/${address}`,
    checkedAtIso: new Date().toISOString(),
  };
}

export async function verifyAevumReceipt(
  txHash: string,
  rpcUrl: string = AEVUM_RPC_URL,
): Promise<AevumReceiptVerification> {
  if (!isTxHash(txHash)) {
    throw new Error('Invalid EVM transaction hash format');
  }

  const [receipt, tx] = await Promise.all([
    rpcCall<RawReceipt | null>('eth_getTransactionReceipt', [txHash], rpcUrl),
    rpcCall<RawTransaction | null>('eth_getTransactionByHash', [txHash], rpcUrl),
  ]);

  const explorerUrl = `${AEVUM_EXPLORER_URL}/tx/${txHash}`;
  const checkedAtIso = new Date().toISOString();

  if (!receipt) {
    return {
      found: false,
      txHash,
      status: 'not_found',
      blockNumber: null,
      gasUsed: null,
      effectiveGasPriceWei: null,
      from: tx?.from ?? null,
      to: tx?.to ?? null,
      contractAddress: null,
      logsCount: 0,
      explorerUrl,
      checkedAtIso,
    };
  }

  const statusHex = receipt.status?.toLowerCase();
  const status: 'confirmed' | 'reverted' = statusHex === '0x1' ? 'confirmed' : 'reverted';

  return {
    found: true,
    txHash,
    status,
    blockNumber: receipt.blockNumber ? Number.parseInt(receipt.blockNumber, 16) : null,
    gasUsed: receipt.gasUsed ? BigInt(receipt.gasUsed).toString() : null,
    effectiveGasPriceWei: receipt.effectiveGasPrice
      ? BigInt(receipt.effectiveGasPrice).toString()
      : null,
    from: receipt.from ?? tx?.from ?? null,
    to: receipt.to ?? tx?.to ?? null,
    contractAddress: receipt.contractAddress ?? null,
    logsCount: Array.isArray(receipt.logs) ? receipt.logs.length : 0,
    explorerUrl,
    checkedAtIso,
  };
}
