import { useState } from 'react';
import { Copy } from 'lucide-react';
import escrowContractSource from '../../../contracts/AevumInvoiceEscrow.sol?raw';
import {
  AEVUM_CHAIN_ID,
  AEVUM_CHAIN_ID_HEX,
  AEVUM_EXPLORER_URL,
  AEVUM_FAUCET_URL,
  AEVUM_INVOICE_ESCROW_ABI,
  AEVUM_RPC_URL,
  TUSD8_CONTRACT,
} from '../../core/constants';

const RPC_CONFIG_JSON = JSON.stringify(
  {
    networkName: 'QDay Aevum Testnet',
    chainId: AEVUM_CHAIN_ID,
    chainIdHex: AEVUM_CHAIN_ID_HEX,
    rpcUrl: AEVUM_RPC_URL,
    explorerUrl: AEVUM_EXPLORER_URL,
    faucetUrl: AEVUM_FAUCET_URL,
    nativeToken: { symbol: 'tQDAY', decimals: 18 },
    tUsd8: { address: TUSD8_CONTRACT, decimals: 6 },
  },
  null,
  2,
);

const ABI_JSON = JSON.stringify(AEVUM_INVOICE_ESCROW_ABI, null, 2);

const DEPLOY_SNIPPET = `forge create contracts/AevumInvoiceEscrow.sol:AevumInvoiceEscrow \\
  --rpc-url ${AEVUM_RPC_URL} \\
  --private-key $DEPLOYER_PRIVATE_KEY \\
  --constructor-args ${TUSD8_CONTRACT} $FEE_COLLECTOR_ADDRESS`;

export function SoliditySpecsView() {
  const [copied, setCopied] = useState<string | null>(null);

  async function handleCopy(tag: string, content: string) {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(tag);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      setCopied(null);
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <section className="card" aria-labelledby="sol-heading">
        <div className="card-header">
          <div>
            <h2 id="sol-heading" className="card-title">
              contracts/AevumInvoiceEscrow.sol
            </h2>
            <p className="card-subtitle">
              Non-reentrant tUSD8 B2B invoice escrow with Confirmation-of-Payee hash verification and
              expiry refund protection
            </p>
          </div>
          <button
            type="button"
            className="btn btn-compact"
            onClick={() => void handleCopy('sol', escrowContractSource)}
          >
            <Copy size={13} aria-hidden="true" />
            <span>{copied === 'sol' ? 'Copied Solidity' : 'Copy Contract'}</span>
          </button>
        </div>

        <pre className="code-block">{escrowContractSource}</pre>
      </section>

      <div className="grid-two">
        <section className="card" aria-labelledby="rpc-spec-heading">
          <div className="card-header">
            <div>
              <h2 id="rpc-spec-heading" className="card-title">
                QDay Aevum RPC &amp; Deployment Specs
              </h2>
              <p className="card-subtitle">Foundry forge create command &amp; canonical JSON config</p>
            </div>
            <button
              type="button"
              className="btn btn-compact"
              onClick={() => void handleCopy('rpc', RPC_CONFIG_JSON)}
            >
              <Copy size={13} aria-hidden="true" />
              <span>{copied === 'rpc' ? 'Copied RPC Config' : 'Copy RPC Config'}</span>
            </button>
          </div>

          <pre className="code-block">{DEPLOY_SNIPPET}</pre>
          <pre className="code-block">{RPC_CONFIG_JSON}</pre>
        </section>

        <section className="card" aria-labelledby="abi-spec-heading">
          <div className="card-header">
            <div>
              <h2 id="abi-spec-heading" className="card-title">
                AevumInvoiceEscrow ABI
              </h2>
              <p className="card-subtitle">Full JSON ABI for viem, ethers, and Foundry cast</p>
            </div>
            <button
              type="button"
              className="btn btn-compact"
              onClick={() => void handleCopy('abi', ABI_JSON)}
            >
              <Copy size={13} aria-hidden="true" />
              <span>{copied === 'abi' ? 'Copied ABI' : 'Copy ABI JSON'}</span>
            </button>
          </div>

          <pre className="code-block">{ABI_JSON}</pre>
        </section>
      </div>
    </div>
  );
}
