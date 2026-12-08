import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import type { WorkspaceView } from '../types';

export interface PaletteCommand {
  id: string;
  label: string;
  group: string;
  hint: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (view: WorkspaceView) => void;
  onRunAiScreen: () => void;
  onRefreshRpc: () => void;
  onAddAevumChain: () => void;
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  onRunAiScreen,
  onRefreshRpc,
  onAddAevumChain,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const commands: PaletteCommand[] = useMemo(
    () => [
      {
        id: 'nav-overview',
        label: 'Go to Overview & Live Telemetry',
        group: 'Navigate',
        hint: 'View 1',
        run: () => onNavigate('overview'),
      },
      {
        id: 'nav-invoice',
        label: 'Go to Invoice & CoP Desk',
        group: 'Navigate',
        hint: 'View 2',
        run: () => onNavigate('invoice-cop'),
      },
      {
        id: 'nav-inspector',
        label: 'Go to Testnet Inspector',
        group: 'Navigate',
        hint: 'View 3',
        run: () => onNavigate('inspector'),
      },
      {
        id: 'nav-specs',
        label: 'Go to Solidity & Specs',
        group: 'Navigate',
        hint: 'View 4',
        run: () => onNavigate('specs'),
      },
      {
        id: 'act-ai',
        label: 'Run AI Screen via Null AI Gateway',
        group: 'Action',
        hint: 'POST /api/ai/risk-brief',
        run: () => {
          onNavigate('overview');
          onRunAiScreen();
        },
      },
      {
        id: 'act-rpc',
        label: 'Refresh Live QDay Aevum RPC Snapshot',
        group: 'Action',
        hint: 'rpc-test.qday.info',
        run: onRefreshRpc,
      },
      {
        id: 'act-chain',
        label: 'Add QDay Aevum Testnet (44005) to Wallet',
        group: 'Wallet',
        hint: 'EIP-1193',
        run: onAddAevumChain,
      },
    ],
    [onNavigate, onRunAiScreen, onRefreshRpc, onAddAevumChain],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (c) =>
        c.label.toLowerCase().includes(q) ||
        c.group.toLowerCase().includes(q) ||
        c.hint.toLowerCase().includes(q),
    );
  }, [commands, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 10);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((idx) => (filtered.length > 0 ? (idx + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((idx) =>
          filtered.length > 0 ? (idx - 1 + filtered.length) % filtered.length : 0,
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].run();
        onClose();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="cmd-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="cmd-modal">
        <div className="cmd-header">
          <Search size={16} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            className="cmd-input"
            placeholder="Jump to view or run QDay Aevum action…"
            value={query}
            aria-label="Filter commands"
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
          />
          <button
            type="button"
            className="btn btn-compact"
            aria-label="Close command palette"
            onClick={onClose}
          >
            <X size={14} aria-hidden="true" />
            <span>Esc</span>
          </button>
        </div>

        <div className="cmd-list" role="listbox" aria-label="Available commands">
          {filtered.length === 0 ? (
            <div className="info-box">No matching commands found.</div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                data-active={idx === activeIndex ? 'true' : 'false'}
                className="cmd-item"
                onClick={() => {
                  item.run();
                  onClose();
                }}
              >
                <span>
                  <strong style={{ marginInlineEnd: '8px' }}>{item.group}</strong>
                  {item.label}
                </span>
                <span className="kbd-hint">{item.hint}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
