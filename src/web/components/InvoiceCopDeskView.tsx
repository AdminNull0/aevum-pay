import { useState, type FormEvent } from 'react';
import { CheckCircle2, Copy, ExternalLink, FileCheck2, ShieldAlert, Wallet } from 'lucide-react';
import type { AevumReceiptVerification } from '../../core/aevumRpc';
import type { InvoiceEscrowPayload } from '../../core/invoiceEngine';
import type { ConnectedWalletState } from '../types';

interface InvoiceCopDeskViewProps {
  payeeLegalName: string;
  payeeAddress: string;
  payerAddress: string;
  invoiceRef: string;
  amountUsd: string;
  expiryHours: string;
  onChangeField: (
    field: 'payeeLegalName' | 'payeeAddress' | 'payerAddress' | 'invoiceRef' | 'amountUsd' | 'expiryHours',
    value: string,
  ) => void;
  escrowPayload: InvoiceEscrowPayload | null;
  escrowBusy: boolean;
  escrowError: string | null;
  onBuildEscrow: () => void;
  wallet: ConnectedWalletState | null;
  walletError: string | null;
  onConnectWallet: () => void;
  onAddAevumNetwork: () => void;
}

export function InvoiceCopDeskView({
  payeeLegalName,
  payeeAddress,
  payerAddress,
  invoiceRef,
  amountUsd,
  expiryHours,
  onChangeField,
  escrowPayload,
  escrowBusy,
  escrowError,
  onBuildEscrow,
  wallet,
  walletError,
  onConnectWallet,
  onAddAevumNetwork,
}: InvoiceCopDeskViewProps) {
  const [txHashInput, setTxHashInput] = useState('');
  const [receipt, setReceipt] = useState<AevumReceiptVerification | null>(null);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  async function copyValue(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      setCopiedKey(null);
    }
  }

  function handleSubmitEscrow(e: FormEvent) {
    e.preventDefault();
    onBuildEscrow();
  }

  async function handleVerifyReceipt(e: FormEvent) {
    e.preventDefault();
    setReceiptBusy(true);
    setReceiptError(null);
    try {
      const res = await fetch('/api/receipt/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ txHash: txHashInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg =
          (data as { issues?: string[]; message?: string }).issues?.[0] ??
          (data as { message?: string }).message ??
          `HTTP ${res.status}`;
        setReceiptError(msg);
      } else {
        setReceipt(data as AevumReceiptVerification);
      }
    } catch (err) {
      setReceiptError(err instanceof Error ? err.message : 'Receipt verification failed');
    } finally {
      setReceiptBusy(false);
    }
  }

  return (
    <div className="grid-two">
      <section className="card" aria-labelledby="cop-desk-heading">
        <div className="card-header">
          <div>
            <h2 id="cop-desk-heading" className="card-title">
              Confirmation-of-Payee &amp; tUSD8 Escrow Builder
            </h2>
            <p className="card-subtitle">
              Bind payee legal entity to EVM settlement address before generating AevumInvoiceEscrow
              calldata
            </p>
          </div>
          <span className="badge badge-copper">6 Decimals · 15 bps</span>
        </div>

        <form className="form-grid" onSubmit={handleSubmitEscrow}>
          <div className="field field-full">
            <label htmlFor="cop-legal-name">Payee Legal Entity Name</label>
            <input
              id="cop-legal-name"
              className="input"
              type="text"
              value={payeeLegalName}
              onChange={(e) => onChangeField('payeeLegalName', e.target.value)}
              placeholder="Acme Logistics LLC"
              required
            />
          </div>

          <div className="field field-full">
            <label htmlFor="cop-payee-addr">Payee Settlement EVM Address</label>
            <input
              id="cop-payee-addr"
              className="input mono"
              type="text"
              value={payeeAddress}
              onChange={(e) => onChangeField('payeeAddress', e.target.value)}
              placeholder="0x…"
              required
            />
          </div>

          <div className="field field-full">
            <label htmlFor="cop-payer-addr">Payer Treasury Address</label>
            <input
              id="cop-payer-addr"
              className="input mono"
              type="text"
              value={payerAddress}
              onChange={(e) => onChangeField('payerAddress', e.target.value)}
              placeholder="0x…"
              required
            />
          </div>

          <div className="field">
            <label htmlFor="cop-invoice-ref">Invoice Reference</label>
            <input
              id="cop-invoice-ref"
              className="input mono"
              type="text"
              value={invoiceRef}
              onChange={(e) => onChangeField('invoiceRef', e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label htmlFor="cop-amount">Gross Amount (tUSD8)</label>
            <input
              id="cop-amount"
              className="input mono num"
              type="number"
              min="1"
              max="10000000"
              step="0.01"
              value={amountUsd}
              onChange={(e) => onChangeField('amountUsd', e.target.value)}
              required
            />
          </div>

          <div className="field field-full">
            <label htmlFor="cop-expiry">Escrow Expiry Window (Hours)</label>
            <input
              id="cop-expiry"
              className="input mono num"
              type="number"
              min="1"
              max="2160"
              value={expiryHours}
              onChange={(e) => onChangeField('expiryHours', e.target.value)}
              required
            />
          </div>

          <div className="field-full" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary" disabled={escrowBusy}>
              <FileCheck2 size={15} aria-hidden="true" />
              <span>{escrowBusy ? 'Computing Digest…' : 'Verify Payee & Build Escrow'}</span>
            </button>
          </div>
        </form>

        {escrowError ? (
          <div className="alert-box" role="alert">
            {escrowError}
          </div>
        ) : null}

        {escrowPayload ? (
          <div className="subcard">
            <div className="card-header">
              <span className="badge badge-verified">
                <CheckCircle2 size={12} aria-hidden="true" />
                <span>{escrowPayload.escrowStatus}</span>
              </span>
              <span className="mono num" style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Net Payee: {escrowPayload.netPayeeFormatted} tUSD8
              </span>
            </div>

            <div className="kv-list">
              <div className="kv-row">
                <span className="kv-key">Normalized Payee</span>
                <span className="kv-val mono">{escrowPayload.cop.normalizedLegalName}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">CoP SHA-256 Digest</span>
                <span className="kv-val mono">{escrowPayload.cop.sha256Digest}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">payeeVerificationHash (keccak256)</span>
                <span className="kv-val mono">{escrowPayload.cop.payeeVerificationHash}</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Protocol Fee (15 bps)</span>
                <span className="kv-val mono num">{escrowPayload.feeAmountFormatted} tUSD8</span>
              </div>
              <div className="kv-row">
                <span className="kv-key">Escrow Expiry</span>
                <span className="kv-val mono">{escrowPayload.expiresAtIso}</span>
              </div>
            </div>

            <details className="disclosure">
              <summary>Encoded ABI Calldata (createInvoice · fundInvoice · approve)</summary>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBlockStart: '10px' }}>
                <button
                  type="button"
                  className="btn btn-compact"
                  onClick={() => void copyValue('create', escrowPayload.calldata.createInvoice)}
                >
                  <Copy size={13} aria-hidden="true" />
                  <span>{copiedKey === 'create' ? 'Copied createInvoice' : 'Copy createInvoice'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-compact"
                  onClick={() => void copyValue('fund', escrowPayload.calldata.fundInvoice)}
                >
                  <Copy size={13} aria-hidden="true" />
                  <span>{copiedKey === 'fund' ? 'Copied fundInvoice' : 'Copy fundInvoice'}</span>
                </button>
              </div>
              <pre className="code-block">
                {JSON.stringify(
                  {
                    invoiceId: escrowPayload.invoiceId,
                    tUsd8Approve: escrowPayload.calldata.approveTUsd8,
                    createInvoice: escrowPayload.calldata.createInvoice,
                    fundInvoice: escrowPayload.calldata.fundInvoice,
                  },
                  null,
                  2,
                )}
              </pre>
            </details>
          </div>
        ) : null}
      </section>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <section className="card" aria-labelledby="wallet-card-heading">
          <div className="card-header">
            <div>
              <h2 id="wallet-card-heading" className="card-title">
                EIP-1193 Aevum Wallet &amp; Chain Switcher
              </h2>
              <p className="card-subtitle">
                Configure QDay Aevum Testnet (Chain ID 44005 / 0xabe5) directly in MetaMask or Rabby
              </p>
            </div>
            <span className="badge badge-copper">EIP-3085</span>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={onConnectWallet}>
              <Wallet size={15} aria-hidden="true" />
              <span>{wallet ? 'Reconnect Wallet' : 'Connect Browser Wallet'}</span>
            </button>
            <button type="button" className="btn" onClick={onAddAevumNetwork}>
              <span>Add QDay Aevum (44005)</span>
            </button>
          </div>

          {walletError ? (
            <div className="alert-box" role="alert">
              {walletError}
            </div>
          ) : null}

          <div className="subcard">
            <div className="kv-row">
              <span className="kv-key">Connected Account</span>
              <span className="kv-val mono">{wallet ? wallet.address : 'Not connected'}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Active Chain ID</span>
              <span className="kv-val mono">{wallet ? wallet.chainIdHex : '—'}</span>
            </div>
          </div>
        </section>

        <section className="card" aria-labelledby="receipt-verifier-heading">
          <div className="card-header">
            <div>
              <h2 id="receipt-verifier-heading" className="card-title">
                Live Aevum Transaction Receipt Verifier
              </h2>
              <p className="card-subtitle">
                Queries eth_getTransactionReceipt live on https://rpc-test.qday.info
              </p>
            </div>
            <span className="badge badge-verified">Live RPC</span>
          </div>

          <form onSubmit={(e) => void handleVerifyReceipt(e)} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <label htmlFor="receipt-tx-input" style={{ position: 'absolute', inlineSize: '1px', blockSize: '1px', overflow: 'hidden' }}>
              Transaction hash
            </label>
            <input
              id="receipt-tx-input"
              className="input mono"
              style={{ flex: '1 1 260px' }}
              type="text"
              value={txHashInput}
              onChange={(e) => setTxHashInput(e.target.value)}
              placeholder="0x… (64-hex QDay Aevum transaction hash)"
              required
            />
            <button type="submit" className="btn btn-primary" disabled={receiptBusy}>
              {receiptBusy ? 'Querying…' : 'Verify Receipt'}
            </button>
          </form>

          {receiptError ? (
            <div className="alert-box" role="alert">
              {receiptError}
            </div>
          ) : null}

          {receipt ? (
            <div className="subcard">
              <div className="card-header">
                <span
                  className={`badge ${
                    receipt.status === 'confirmed'
                      ? 'badge-verified'
                      : receipt.status === 'reverted'
                        ? 'badge-danger'
                        : 'badge-warn'
                  }`}
                >
                  {receipt.status === 'not_found' ? (
                    <ShieldAlert size={12} aria-hidden="true" />
                  ) : (
                    <CheckCircle2 size={12} aria-hidden="true" />
                  )}
                  <span>{receipt.status.toUpperCase()}</span>
                </span>
                <a className="inline-link" href={receipt.explorerUrl} target="_blank" rel="noreferrer">
                  <span>Explorer</span>
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
              </div>
              <div className="kv-list">
                <div className="kv-row">
                  <span className="kv-key">Block Number</span>
                  <span className="kv-val mono num">
                    {receipt.blockNumber !== null ? `#${receipt.blockNumber.toLocaleString()}` : 'Not indexed'}
                  </span>
                </div>
                <div className="kv-row">
                  <span className="kv-key">Gas Used</span>
                  <span className="kv-val mono num">{receipt.gasUsed ?? '—'}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-key">From</span>
                  <span className="kv-val mono">{receipt.from ?? '—'}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-key">To / Logs</span>
                  <span className="kv-val mono">
                    {receipt.to ?? 'Contract creation'} · {receipt.logsCount} logs
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="info-box">
              Submit any 32-byte transaction hash from QDay Aevum Testnet to inspect live finality,
              gas consumed, log count, and block height.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
