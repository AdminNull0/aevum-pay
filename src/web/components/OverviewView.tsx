import { useState } from 'react';
import { ExternalLink, ShieldCheck, Sparkles } from 'lucide-react';
import {
  AEVUM_CHAIN_ID,
  AEVUM_EXPLORER_URL,
  AEVUM_FAUCET_URL,
  AEVUM_RPC_URL,
  TUSD8_CONTRACT,
} from '../../core/constants';
import type { AiRiskBriefResponse, HealthResponse, WorkspaceView } from '../types';

interface OverviewViewProps {
  health: HealthResponse | null;
  healthError: string | null;
  aiBrief: AiRiskBriefResponse | null;
  aiBusy: boolean;
  aiError: string | null;
  onRunAiScreen: () => void;
  onNavigate: (view: WorkspaceView) => void;
}

export function OverviewView({
  health,
  healthError,
  aiBrief,
  aiBusy,
  aiError,
  onRunAiScreen,
  onNavigate,
}: OverviewViewProps) {
  const [railView, setRailView] = useState<'chart' | 'ledger'>('chart');
  const comparison = health?.railComparison ?? [];
  const maxSwiftFee = comparison.reduce((acc, p) => Math.max(acc, p.swiftFeeUsd), 2700);

  return (
    <>
      <div className="editorial-lead">
        <p className="editorial-thesis">
          Institutional Confirmation-of-Payee settlement ledger.{' '}
          <span className="editorial-thesis-muted">
            Cryptographic payee binding paired with 15 bps tUSD8 escrow on QDay Aevum.
          </span>
        </p>
        <span className="editorial-tag">[LEDGER v1.0 · CHAIN 44005]</span>
      </div>

      {healthError ? (
        <div className="alert-box" role="alert">
          QDay Aevum RPC telemetry error: {healthError}
        </div>
      ) : null}

      <section className="kpi-strip" aria-label="Live QDay Aevum Testnet metrics">
        <div className="kpi-cell">
          <span className="kpi-label">Aevum Block Height</span>
          <span className="kpi-value mono num">
            {health ? `#${health.blockNumber.toLocaleString()}` : 'Loading…'}
          </span>
          <span className="kpi-meta mono">{health ? health.blockHex : 'rpc-test.qday.info'}</span>
        </div>

        <div className="kpi-cell">
          <span className="kpi-label">Chain ID</span>
          <span className="kpi-value mono num">
            {health ? `${health.chainIdDecimal}` : String(AEVUM_CHAIN_ID)}
          </span>
          <span className="kpi-meta mono">
            {health ? `${health.chainId} · QDay Aevum` : '0xabe5 · QDay Aevum'}
          </span>
        </div>

        <div className="kpi-cell">
          <span className="kpi-label">Live Gas Price</span>
          <span className="kpi-value mono num">
            {health ? `${health.gasPriceGwei} Gwei` : '—'}
          </span>
          <span className="kpi-meta mono num">
            {health ? `${health.gasPriceWei} wei` : 'eth_gasPrice'}
          </span>
        </div>

        <div className="kpi-cell">
          <span className="kpi-label">Escrow Readiness</span>
          <span className="kpi-value" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ShieldCheck size={20} aria-hidden="true" />
            <span>{health?.tUsd8Deployed ? 'tUSD8 Active' : 'Checking'}</span>
          </span>
          <span className="kpi-meta mono num">
            {health ? `${health.tUsd8CodeBytes}B verified bytecode` : '6 decimals · CoP bound'}
          </span>
        </div>
      </section>

      <div className="overview-split">
        <section className="card" aria-labelledby="ai-brief-heading">
          <div className="card-header">
            <div>
              <h2 id="ai-brief-heading" className="card-title">
                Null AI Counterparty Risk Brief
              </h2>
              <p className="card-subtitle">
                Pre-flight Confirmation-of-Payee &amp; escrow telemetry audit via Null AI Gateway
              </p>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onRunAiScreen}
              disabled={aiBusy}
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>{aiBusy ? 'Screening…' : 'Run AI Screen'}</span>
            </button>
          </div>

          {aiError ? (
            <div className="alert-box" role="alert">
              {aiError}
            </div>
          ) : null}

          {aiBrief ? (
            <div className="subcard">
              <div className="card-header">
                <span className="badge badge-verified">{aiBrief.verdict}</span>
                <span className="mono" style={{ fontSize: '11.5px', color: 'var(--text-muted)' }}>
                  {aiBrief.provider} · {aiBrief.model}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '13.5px', color: 'var(--text-primary)' }}>
                {aiBrief.advisory}
              </p>
              <div className="kv-list" style={{ marginBlockStart: '6px' }}>
                <div className="kv-row">
                  <span className="kv-key">Normalized Payee</span>
                  <span className="kv-val mono">{aiBrief.normalizedLegalName}</span>
                </div>
                <div className="kv-row">
                  <span className="kv-key">CoP SHA-256 Digest</span>
                  <span className="kv-val mono">{aiBrief.sha256Digest}</span>
                </div>
              </div>
            </div>
          ) : (
            <div className="info-box">
              Click <strong>Run AI Screen</strong> to evaluate the active invoice counterparty,
              on-chain nonce, tQDAY gas posture, and Confirmation-of-Payee SHA-256 digest through
              the fail-closed Null AI Gateway service binding.
            </div>
          )}
        </section>

        <section className="card" aria-labelledby="coords-heading">
          <div className="card-header">
            <div>
              <h2 id="coords-heading" className="card-title">
                Live QDay Aevum Coordinates
              </h2>
              <p className="card-subtitle">
                Strict allowlisted upstream RPC &amp; canonical tUSD8 contract coordinates
              </p>
            </div>
            <span className="badge badge-copper">EVM 44005</span>
          </div>

          <div className="kv-list">
            <div className="kv-row">
              <span className="kv-key">JSON-RPC Endpoint</span>
              <span className="kv-val mono">{AEVUM_RPC_URL}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">tUSD8 Stablecoin (6 dec)</span>
              <span className="kv-val mono">{TUSD8_CONTRACT}</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Escrow Fee Tier</span>
              <span className="kv-val mono num">15 bps (0.15%)</span>
            </div>
            <div className="kv-row">
              <span className="kv-key">Faucet &amp; Explorer</span>
              <span className="kv-val" style={{ display: 'inline-flex', gap: '12px', flexWrap: 'wrap' }}>
                <a
                  className="inline-link"
                  href={AEVUM_FAUCET_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>tQDAY Faucet</span>
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
                <a
                  className="inline-link"
                  href={AEVUM_EXPLORER_URL}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>Block Explorer</span>
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
              </span>
            </div>
          </div>
        </section>
      </div>

      <section className="card" aria-labelledby="pipeline-heading">
        <div className="card-header">
          <div>
            <h2 id="pipeline-heading" className="card-title">
              Confirmation-of-Payee Escrow Pipeline
            </h2>
            <p className="card-subtitle">
              End-to-end B2B tUSD8 settlement flow enforced by AevumInvoiceEscrow.sol
            </p>
          </div>
          <button
            type="button"
            className="btn btn-compact"
            onClick={() => onNavigate('invoice-cop')}
          >
            Open Invoice &amp; CoP Desk
          </button>
        </div>

        <div className="grid-three">
          <div className="pipeline-step">
            <span className="pipeline-num">01 · Bind Payee CoP</span>
            <span className="pipeline-title">Verify Legal Entity Digest</span>
            <p className="pipeline-desc">
              Normalize legal entity name and checksum address into a deterministic SHA-256 audit
              digest and keccak256 payeeVerificationHash.
            </p>
          </div>
          <div className="pipeline-step">
            <span className="pipeline-num">02 · Lock tUSD8 Escrow</span>
            <span className="pipeline-title">Guard Deposit with CoP Hash</span>
            <p className="pipeline-desc">
              fundInvoice reverts with PayeeVerificationMismatch unless the deposit matches the
              bound recipient hash prior to expiry.
            </p>
          </div>
          <div className="pipeline-step">
            <span className="pipeline-num">03 · Settle or Refund</span>
            <span className="pipeline-title">Release Net Payout or Reclaim</span>
            <p className="pipeline-desc">
              Payer releases 99.85% net tUSD8 to the verified payee on delivery attestation, or
              reclaims 100% via refundExpired after deadline.
            </p>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="chart-heading">
        <div className="card-header">
          <div>
            <h2 id="chart-heading" className="card-title">
              Settlement Cost Comparison (AevumPay tUSD8 vs Legacy Rails)
            </h2>
            <p className="card-subtitle">
              Deterministic fee model across B2B invoice tiers (0.15% AevumPay vs 2.6%+$35 SWIFT vs
              2.9%+$0.30 Card)
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div className="seg-group" role="group" aria-label="Settlement comparison view">
              <button
                type="button"
                className="seg-btn"
                aria-pressed={railView === 'chart'}
                onClick={() => setRailView('chart')}
              >
                Fee Chart
              </button>
              <button
                type="button"
                className="seg-btn"
                aria-pressed={railView === 'ledger'}
                onClick={() => setRailView('ledger')}
              >
                Savings Ledger
              </button>
            </div>
            <span className="badge badge-verified">Up to $2,485 saved per $100k</span>
          </div>
        </div>

        {railView === 'chart' ? (
          <svg
            className="chart-svg"
            viewBox="0 0 760 186"
            role="img"
            aria-label="Fee comparison chart between AevumPay tUSD8 Escrow, SWIFT Wire, and Commercial Card across invoice sizes"
          >
            <title>AevumPay tUSD8 Escrow vs Legacy B2B Settlement Fees</title>
            <line x1="56" y1="22" x2="56" y2="152" stroke="var(--border-subtle)" strokeWidth="1" />
            <line x1="56" y1="152" x2="736" y2="152" stroke="var(--border-subtle)" strokeWidth="1" />
            <line
              x1="56"
              y1="87"
              x2="736"
              y2="87"
              stroke="var(--border-subtle)"
              strokeDasharray="4 4"
              strokeWidth="1"
            />

            <text x="12" y="156" fill="var(--text-muted)" fontSize="11">
              $0
            </text>
            <text x="8" y="91" fill="var(--text-muted)" fontSize="11">
              $1.4k
            </text>
            <text x="8" y="28" fill="var(--text-muted)" fontSize="11">
              $2.9k
            </text>

            {comparison.map((point, index) => {
              const groupX = 95 + index * 162;
              const maxBarHeight = 114;
              const aevumH = Math.max(4, (point.aevumFeeUsd / maxSwiftFee) * maxBarHeight);
              const swiftH = Math.max(6, (point.swiftFeeUsd / maxSwiftFee) * maxBarHeight);
              const cardH = Math.max(6, (point.cardFeeUsd / maxSwiftFee) * maxBarHeight);

              return (
                <g key={point.tierLabel}>
                  <rect
                    x={groupX}
                    y={152 - aevumH}
                    width="26"
                    height={aevumH}
                    rx="2"
                    fill="var(--status-verified-fg)"
                  />
                  <rect
                    x={groupX + 34}
                    y={152 - swiftH}
                    width="26"
                    height={swiftH}
                    rx="2"
                    fill="var(--accent-primary)"
                  />
                  <rect
                    x={groupX + 68}
                    y={152 - cardH}
                    width="26"
                    height={cardH}
                    rx="2"
                    fill="var(--border-strong)"
                  />
                  <text
                    x={groupX + 47}
                    y="172"
                    textAnchor="middle"
                    fill="var(--text-secondary)"
                    fontSize="12"
                  >
                    {point.tierLabel}
                  </text>
                  <text
                    x={groupX + 13}
                    y={145 - aevumH}
                    textAnchor="middle"
                    fill="var(--status-verified-fg)"
                    fontSize="10"
                  >
                    ${point.aevumFeeUsd}
                  </text>
                </g>
              );
            })}

            <rect x="440" y="14" width="10" height="10" rx="2" fill="var(--status-verified-fg)" />
            <text x="456" y="23" fill="var(--text-secondary)" fontSize="11">
              AevumPay (0.15%)
            </text>
            <rect x="560" y="14" width="10" height="10" rx="2" fill="var(--accent-primary)" />
            <text x="576" y="23" fill="var(--text-secondary)" fontSize="11">
              SWIFT Wire
            </text>
            <rect x="652" y="14" width="10" height="10" rx="2" fill="var(--border-strong)" />
            <text x="668" y="23" fill="var(--text-secondary)" fontSize="11">
              Card Rail
            </text>
          </svg>
        ) : (
          <table className="ledger-table" aria-label="Settlement cost savings ledger">
            <thead>
              <tr>
                <th>Invoice Tier</th>
                <th className="num">AevumPay (0.15%)</th>
                <th className="num">SWIFT Wire</th>
                <th className="num">Commercial Card</th>
                <th className="num">Net Savings vs SWIFT</th>
              </tr>
            </thead>
            <tbody>
              {comparison.map((point) => (
                <tr key={point.tierLabel}>
                  <td className="mono">{point.tierLabel}</td>
                  <td className="num mono" style={{ color: 'var(--status-verified-fg)' }}>
                    ${point.aevumFeeUsd.toLocaleString()}
                  </td>
                  <td className="num mono">${point.swiftFeeUsd.toLocaleString()}</td>
                  <td className="num mono">${point.cardFeeUsd.toLocaleString()}</td>
                  <td className="num mono" style={{ color: 'var(--accent-primary)' }}>
                    +${point.savingsVsSwiftUsd.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
