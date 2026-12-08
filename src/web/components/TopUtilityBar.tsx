import { Command, PlusCircle, RefreshCw, Wallet } from 'lucide-react';
import type { ConnectedWalletState, WorkspaceView } from '../types';

interface TopUtilityBarProps {
  activeView: WorkspaceView;
  refreshing: boolean;
  rpcLatencyMs: number | null;
  wallet: ConnectedWalletState | null;
  onRefresh: () => void;
  onOpenPalette: () => void;
  onConnectWallet: () => void;
  onAddAevumNetwork: () => void;
}

const VIEW_LABELS: Record<WorkspaceView, string> = {
  overview: 'Overview',
  'invoice-cop': 'Invoice & CoP Desk',
  inspector: 'Testnet Inspector',
  specs: 'Solidity & Specs',
};

export function TopUtilityBar({
  activeView,
  refreshing,
  rpcLatencyMs,
  wallet,
  onRefresh,
  onOpenPalette,
  onConnectWallet,
  onAddAevumNetwork,
}: TopUtilityBarProps) {
  return (
    <header className="topbar">
      <div className="topbar-breadcrumb">
        <span>AevumPay</span>
        <span aria-hidden="true">/</span>
        <strong>{VIEW_LABELS[activeView]}</strong>
        {rpcLatencyMs !== null ? (
          <span className="badge badge-verified num">{rpcLatencyMs} ms RPC</span>
        ) : null}
      </div>

      <div className="topbar-actions">
        <button
          type="button"
          className="btn btn-compact"
          aria-label="Open command palette (Ctrl+K)"
          onClick={onOpenPalette}
        >
          <Command size={14} aria-hidden="true" />
          <span>Commands</span>
          <span className="kbd-hint">⌘K</span>
        </button>

        <button
          type="button"
          className="btn btn-compact"
          onClick={onRefresh}
          disabled={refreshing}
        >
          <RefreshCw size={14} aria-hidden="true" />
          <span>{refreshing ? 'Syncing…' : 'Refresh RPC'}</span>
        </button>

        <button type="button" className="btn btn-compact" onClick={onAddAevumNetwork}>
          <PlusCircle size={14} aria-hidden="true" />
          <span>Add Aevum 44005</span>
        </button>

        <button type="button" className="btn btn-primary btn-compact" onClick={onConnectWallet}>
          <Wallet size={14} aria-hidden="true" />
          <span className="mono">
            {wallet
              ? `${wallet.address.slice(0, 6)}…${wallet.address.slice(-4)}`
              : 'Connect Wallet'}
          </span>
        </button>
      </div>
    </header>
  );
}
