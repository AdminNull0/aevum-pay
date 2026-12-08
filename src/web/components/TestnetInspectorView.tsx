import { useState, type FormEvent } from 'react';
import { ExternalLink, Search } from 'lucide-react';
import type { AevumAccountInspection } from '../../core/aevumRpc';
import { AEVUM_EXPLORER_URL, AEVUM_FAUCET_URL, TUSD8_CONTRACT } from '../../core/constants';
import type { ConnectedWalletState } from '../types';

interface TestnetInspectorViewProps {
  wallet: ConnectedWalletState | null;
}

export function TestnetInspectorView({ wallet }: TestnetInspectorViewProps) {
  const [addressInput, setAddressInput] = useState<string>(TUSD8_CONTRACT);
  const [inspection, setInspection] = useState<AevumAccountInspection | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function inspectAddress(target: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/account/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address: target.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg =
          (data as { issues?: string[]; message?: string }).issues?.[0] ??
          (data as { message?: string }).message ??
          `HTTP ${res.status}`;
        setError(msg);
      } else {
        setInspection(data as AevumAccountInspection);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Account inspection failed');
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void inspectAddress(addressInput);
  }

  return (
    <div className="grid-two">
      <section className="card" aria-labelledby="inspector-heading">
        <div className="card-header">
          <div>
            <h2 id="inspector-heading" className="card-title">
              Live Aevum Testnet Account Inspector
            </h2>
            <p className="card-subtitle">
              Queries eth_getBalance (tQDAY), eth_getTransactionCount, and eth_getCode against
              rpc-test.qday.info
            </p>
          </div>
          <span className="badge badge-verified">Live State</span>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <label htmlFor="inspect-addr" style={{ position: 'absolute', inlineSize: '1px', blockSize: '1px', overflow: 'hidden' }}>
            EVM address to inspect
          </label>
          <input
            id="inspect-addr"
            className="input mono"
            style={{ flex: '1 1 260px' }}
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            placeholder="0x…"
            required
          />
          <button type="submit" className="btn btn-primary" disabled={busy}>
            <Search size={15} aria-hidden="true" />
            <span>{busy ? 'Inspecting…' : 'Inspect Account'}</span>
          </button>
        </form>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-compact"
            onClick={() => {
              setAddressInput(TUSD8_CONTRACT);
              void inspectAddress(TUSD8_CONTRACT);
            }}
          >
            Inspect Official tUSD8 Contract
          </button>
          {wallet ? (
            <button
              type="button"
              className="btn btn-compact"
              onClick={() => {
                setAddressInput(wallet.address);
                void inspectAddress(wallet.address);
              }}
            >
              Inspect Connected Wallet
            </button>
          ) : null}
        </div>

        {error ? (
          <div className="alert-box" role="alert">
            {error}
          </div>
        ) : null}

        {inspection ? (
          <div className="subcard">
            <div className="card-header">
              <span className={`badge ${inspection.isContract ? 'badge-copper' : 'badge-verified'}`}>
                {inspection.isContract ? 'SMART CONTRACT' : 'EOA WALLET'}
              </span>
              <a className="inline-link" href={inspection.explorerUrl} target="_blank" rel="noreferrer">
                <span>View on Explorer</span>
                <ExternalLink size={13} aria-hidden="true" />
              </a>
            </div>
            <div className="kv-list">
              <div className="kv-row">
                <span className="kv-key">Address</span>
                <span className="kv-val mono">{inspection.address}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">tQDAY Balance</span>
                <span className="kv-val mono num">{inspection.balanceTqday} tQDAY</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Transaction Nonce</span>
                <span className="kv-val mono num">{inspection.nonce}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Bytecode Size</span>
                <span className="kv-val mono num">{inspection.codeBytes.toLocaleString()} bytes</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="info-box">
            Enter any EVM address or click <strong>Inspect Official tUSD8 Contract</strong> to pull
            live QDay Aevum Testnet state.
          </div>
        )}
      </section>

      <section className="card" aria-labelledby="faucet-heading">
        <div className="card-header">
          <div>
            <h2 id="faucet-heading" className="card-title">
              QDay Aevum Developer Resources
            </h2>
            <p className="card-subtitle">
              Official testnet faucet and block explorer links for tQDAY gas and tUSD8 settlement
            </p>
          </div>
          <span className="badge badge-copper">Chain 44005</span>
        </div>

        <div className="kv-list">
          <div className="kv-row">
            <span className="kv-key">tQDAY Gas Faucet</span>
            <a className="inline-link" href={AEVUM_FAUCET_URL} target="_blank" rel="noreferrer">
              <span>{AEVUM_FAUCET_URL}</span>
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          </div>
          <div className="kv-row">
            <span className="kv-key">Block Explorer</span>
            <a className="inline-link" href={AEVUM_EXPLORER_URL} target="_blank" rel="noreferrer">
              <span>{AEVUM_EXPLORER_URL}</span>
              <ExternalLink size={13} aria-hidden="true" />
            </a>
          </div>
          <div className="kv-row">
            <span className="kv-key">tUSD8 Token Contract</span>
            <span className="kv-val mono">{TUSD8_CONTRACT}</span>
          </div>
          <div className="kv-row">
            <span className="kv-key">tUSD8 Precision</span>
            <span className="kv-val mono num">6 decimals (1,000,000 units = $1.00)</span>
          </div>
        </div>
      </section>
    </div>
  );
}
