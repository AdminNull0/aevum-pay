import { useCallback, useEffect, useState } from 'react';
import {
  AEVUM_CHAIN_ID_HEX,
  AEVUM_DEFAULT_PAYEE,
  AEVUM_DEFAULT_PAYER,
  AEVUM_EXPLORER_URL,
  AEVUM_NETWORK_NAME,
  AEVUM_RPC_URL,
} from '../core/constants';
import type { InvoiceEscrowPayload } from '../core/invoiceEngine';
import { SidebarNav } from './components/SidebarNav';
import { TopUtilityBar } from './components/TopUtilityBar';
import { CommandPalette } from './components/CommandPalette';
import { OverviewView } from './components/OverviewView';
import { InvoiceCopDeskView } from './components/InvoiceCopDeskView';
import { TestnetInspectorView } from './components/TestnetInspectorView';
import { SoliditySpecsView } from './components/SoliditySpecsView';
import type {
  AiRiskBriefResponse,
  ConnectedWalletState,
  HealthResponse,
  WorkspaceView,
} from './types';

type EthereumProvider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

function getEthereum(): EthereumProvider | undefined {
  return (window as unknown as { ethereum?: EthereumProvider }).ethereum;
}

export function App() {
  const [activeView, setActiveView] = useState<WorkspaceView>('overview');
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [rpcLatencyMs, setRpcLatencyMs] = useState<number | null>(null);
  const [cmdOpen, setCmdOpen] = useState(false);

  const [payeeLegalName, setPayeeLegalName] = useState('Meridian Freight Logistics LLC');
  const [payeeAddress, setPayeeAddress] = useState<string>(AEVUM_DEFAULT_PAYEE);
  const [payerAddress, setPayerAddress] = useState<string>(AEVUM_DEFAULT_PAYER);
  const [invoiceRef, setInvoiceRef] = useState('INV-2026-1042');
  const [amountUsd, setAmountUsd] = useState('12500');
  const [expiryHours, setExpiryHours] = useState('72');

  const [escrowPayload, setEscrowPayload] = useState<InvoiceEscrowPayload | null>(null);
  const [escrowBusy, setEscrowBusy] = useState(false);
  const [escrowError, setEscrowError] = useState<string | null>(null);

  const [aiBrief, setAiBrief] = useState<AiRiskBriefResponse | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [wallet, setWallet] = useState<ConnectedWalletState | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);

  const fetchHealth = useCallback(async () => {
    setRefreshing(true);
    setHealthError(null);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/health');
      const data = await res.json();
      setRpcLatencyMs(Math.round(performance.now() - t0));
      if (!res.ok) {
        setHealthError((data as { message?: string }).message ?? `HTTP ${res.status}`);
      } else {
        setHealth(data as HealthResponse);
      }
    } catch (err) {
      setHealthError(err instanceof Error ? err.message : 'Unable to reach /api/health');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchHealth();
  }, [fetchHealth]);

  useEffect(() => {
    function onShortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  const runAiScreen = useCallback(async () => {
    setAiBusy(true);
    setAiError(null);
    try {
      const parsedAmount = Number(amountUsd) || 12500;
      const parsedHours = Number(expiryHours) || 72;
      const res = await fetch('/api/ai/risk-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payeeLegalName,
          payeeAddress,
          invoiceRef,
          amountUsd: parsedAmount,
          expiryHours: parsedHours,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError((data as { message?: string }).message ?? `AI Gateway HTTP ${res.status}`);
      } else {
        setAiBrief(data as AiRiskBriefResponse);
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Null AI Gateway request failed');
    } finally {
      setAiBusy(false);
    }
  }, [payeeLegalName, payeeAddress, invoiceRef, amountUsd, expiryHours]);

  const buildEscrow = useCallback(async () => {
    setEscrowBusy(true);
    setEscrowError(null);
    try {
      const res = await fetch('/api/invoice/verify-payee', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payeeLegalName,
          payeeAddress,
          payerAddress,
          invoiceRef,
          amountUsd: Number(amountUsd),
          expiryHours: Number(expiryHours),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg =
          (data as { issues?: string[]; message?: string }).issues?.[0] ??
          (data as { message?: string }).message ??
          `HTTP ${res.status}`;
        setEscrowError(msg);
      } else {
        setEscrowPayload(data as InvoiceEscrowPayload);
      }
    } catch (err) {
      setEscrowError(err instanceof Error ? err.message : 'Invoice verification failed');
    } finally {
      setEscrowBusy(false);
    }
  }, [payeeLegalName, payeeAddress, payerAddress, invoiceRef, amountUsd, expiryHours]);

  const connectWallet = useCallback(async () => {
    setWalletError(null);
    const eth = getEthereum();
    if (!eth) {
      setWalletError('No EIP-1193 browser wallet detected. Install MetaMask or Rabby.');
      return;
    }
    try {
      const accounts = (await eth.request({ method: 'eth_requestAccounts' })) as string[];
      const chainIdHex = (await eth.request({ method: 'eth_chainId' })) as string;
      const primary = accounts[0];
      if (!primary) {
        setWalletError('Wallet returned no active account.');
        return;
      }
      setWallet({ address: primary, chainIdHex });
      setPayerAddress(primary);
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : 'Wallet connection rejected');
    }
  }, []);

  const addAevumNetwork = useCallback(async () => {
    setWalletError(null);
    const eth = getEthereum();
    if (!eth) {
      setWalletError('No EIP-1193 browser wallet detected to add Chain ID 44005.');
      return;
    }
    try {
      await eth.request({
        method: 'wallet_addEthereumChain',
        params: [
          {
            chainId: AEVUM_CHAIN_ID_HEX,
            chainName: AEVUM_NETWORK_NAME,
            nativeCurrency: { name: 'tQDAY', symbol: 'tQDAY', decimals: 18 },
            rpcUrls: [AEVUM_RPC_URL],
            blockExplorerUrls: [AEVUM_EXPLORER_URL],
          },
        ],
      });
    } catch (err) {
      setWalletError(err instanceof Error ? err.message : 'Failed to add QDay Aevum network');
    }
  }, []);

  function handleFieldChange(
    field:
      | 'payeeLegalName'
      | 'payeeAddress'
      | 'payerAddress'
      | 'invoiceRef'
      | 'amountUsd'
      | 'expiryHours',
    value: string,
  ) {
    if (field === 'payeeLegalName') setPayeeLegalName(value);
    if (field === 'payeeAddress') setPayeeAddress(value);
    if (field === 'payerAddress') setPayerAddress(value);
    if (field === 'invoiceRef') setInvoiceRef(value);
    if (field === 'amountUsd') setAmountUsd(value);
    if (field === 'expiryHours') setExpiryHours(value);
  }

  return (
    <div className="app-shell">
      <SidebarNav activeView={activeView} onSelectView={setActiveView} health={health} />

      <div className="workspace-main">
        <TopUtilityBar
          activeView={activeView}
          refreshing={refreshing}
          rpcLatencyMs={rpcLatencyMs}
          wallet={wallet}
          onRefresh={() => void fetchHealth()}
          onOpenPalette={() => setCmdOpen(true)}
          onConnectWallet={() => void connectWallet()}
          onAddAevumNetwork={() => void addAevumNetwork()}
        />

        <main className="workspace-content">
          {activeView === 'overview' ? (
            <OverviewView
              health={health}
              healthError={healthError}
              aiBrief={aiBrief}
              aiBusy={aiBusy}
              aiError={aiError}
              onRunAiScreen={() => void runAiScreen()}
              onNavigate={setActiveView}
            />
          ) : null}

          {activeView === 'invoice-cop' ? (
            <InvoiceCopDeskView
              payeeLegalName={payeeLegalName}
              payeeAddress={payeeAddress}
              payerAddress={payerAddress}
              invoiceRef={invoiceRef}
              amountUsd={amountUsd}
              expiryHours={expiryHours}
              onChangeField={handleFieldChange}
              escrowPayload={escrowPayload}
              escrowBusy={escrowBusy}
              escrowError={escrowError}
              onBuildEscrow={() => void buildEscrow()}
              wallet={wallet}
              walletError={walletError}
              onConnectWallet={() => void connectWallet()}
              onAddAevumNetwork={() => void addAevumNetwork()}
            />
          ) : null}

          {activeView === 'inspector' ? <TestnetInspectorView wallet={wallet} /> : null}

          {activeView === 'specs' ? <SoliditySpecsView /> : null}
        </main>
      </div>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onNavigate={setActiveView}
        onRunAiScreen={() => void runAiScreen()}
        onRefreshRpc={() => void fetchHealth()}
        onAddAevumChain={() => void addAevumNetwork()}
      />
    </div>
  );
}
