import type { RailFeePoint } from '../core/invoiceEngine';

export type WorkspaceView = 'overview' | 'invoice-cop' | 'inspector' | 'specs';

export interface HealthResponse {
  ok: boolean;
  service: string;
  chainId: string;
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
  faucetUrl: string;
  aiGatewayConfigured: boolean;
  railComparison: RailFeePoint[];
  checkedAtIso: string;
}

export interface AiRiskBriefResponse {
  invoiceRef: string;
  normalizedLegalName: string;
  payeeAddress: string;
  sha256Digest: string;
  payeeVerificationHash: string;
  accountNonce: number;
  accountBalanceTqday: string;
  verdict: string;
  advisory: string;
  model: string;
  provider: string;
  route: string;
  generatedAtIso: string;
}

export interface ConnectedWalletState {
  address: string;
  chainIdHex: string;
}
