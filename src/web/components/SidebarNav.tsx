import { Activity, FileCheck2, FileCode2, LayoutDashboard, Search } from 'lucide-react';
import type { HealthResponse, WorkspaceView } from '../types';

interface SidebarNavProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  health: HealthResponse | null;
}

const NAV_ITEMS: Array<{ id: WorkspaceView; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'invoice-cop', label: 'Invoice & CoP Desk', icon: FileCheck2 },
  { id: 'inspector', label: 'Testnet Inspector', icon: Search },
  { id: 'specs', label: 'Solidity & Specs', icon: FileCode2 },
];

export function SidebarNav({ activeView, onSelectView, health }: SidebarNavProps) {
  return (
    <aside className="sidebar" aria-label="Workspace navigation">
      <div>
        <div className="brand-lockup">
          <img className="brand-mark" src="/logo.svg" alt="AevumPay brand emblem" />
          <div>
            <div className="brand-title">AevumPay</div>
            <div className="brand-sub">tUSD8 · Chain 44005</div>
          </div>
        </div>

        <div className="nav-section-label">Settlement Terminal</div>
        <nav className="nav-list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className="nav-item"
                aria-current={activeView === item.id ? 'page' : undefined}
                onClick={() => onSelectView(item.id)}
              >
                <Icon size={16} aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="sidebar-footer">
        <div className="sidebar-footer-row">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <span
              className={`status-dot ${health?.chainMatchesAevum ? '' : 'status-dot-warn'}`}
              aria-hidden="true"
            />
            <strong>QDay Aevum</strong>
          </span>
          <span className="mono">{health ? health.chainId : '0xabe5'}</span>
        </div>
        <div className="sidebar-footer-row">
          <span>Block Height</span>
          <span className="mono num">
            {health ? `#${health.blockNumber.toLocaleString()}` : 'Syncing…'}
          </span>
        </div>
        <div className="sidebar-footer-row">
          <span>Gas Price</span>
          <span className="mono num">{health ? `${health.gasPriceGwei} Gwei` : '—'}</span>
        </div>
        <div className="sidebar-footer-row">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Activity size={12} aria-hidden="true" />
            <span>tUSD8 Bytecode</span>
          </span>
          <span className="mono">{health?.tUsd8Deployed ? 'Verified' : 'Checking'}</span>
        </div>
      </div>
    </aside>
  );
}
