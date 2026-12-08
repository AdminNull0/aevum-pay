/**
 * Zero-Mock QDay Aevum Testnet Deployer & tUSD8 Settlement Prover.
 * 1. Ensures a dedicated Aevum testnet keypair exists in data/vault.db (`aevum_testnet_wallet`).
 * 2. Probes live tQDAY (native gas) and official tUSD8 balances on Chain 44005 (rpc-test.qday.info).
 * 3. If funded, deploys AevumInvoiceEscrow.sol and executes createInvoice -> approve -> fundInvoice -> releaseEscrow.
 * 4. If unfunded (0 tQDAY / 0 tUSD8), exits cleanly with exact Discord /faucet command (NEVER fakes hashes).
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  formatEther,
  formatUnits,
  http,
  keccak256,
  encodePacked,
  parseAbi,
} from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const APP_DIR = path.resolve(import.meta.dirname, '..');
const ROOT_DIR = path.resolve(APP_DIR, '..', '..', '..');
const VAULT_DB = path.join(ROOT_DIR, 'data', 'vault.db');
const ARTIFACT_PATH = path.join(APP_DIR, 'contracts', 'AevumInvoiceEscrow.compiled.json');
const PROOF_PATH = path.join(APP_DIR, 'src', 'core', 'deploymentProof.json');

const RPC_URL = 'https://rpc-test.qday.info';
const EXPLORER_URL = 'https://explorer-test.qday.info';
const TUSD8_ADDRESS = '0x456569838f1d43009A91ebA4263147Afd7233483';

const qdayAevumChain = defineChain({
  id: 44005,
  name: 'QDay Aevum Testnet',
  nativeCurrency: { name: 'tQDAY', symbol: 'tQDAY', decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
  blockExplorers: { default: { name: 'QDay Explorer', url: EXPLORER_URL } },
});

const ERC20_ABI = parseAbi([
  'function balanceOf(address owner) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
]);

function getOrCreateVaultWallet() {
  const pyRead = `import sqlite3; c=sqlite3.connect(r'${VAULT_DB.replace(/\\/g, '\\\\')}'); r=c.execute("SELECT api_key FROM api_keys WHERE provider='aevum_testnet_wallet'").fetchone(); print(r[0] if r else '')`;
  let pk = execFileSync('python', ['-c', pyRead], { encoding: 'utf8' }).trim();
  if (!pk) {
    pk = generatePrivateKey();
    const account = privateKeyToAccount(pk);
    const pyWrite = `import os, sqlite3, datetime; c=sqlite3.connect(r'${VAULT_DB.replace(/\\/g, '\\\\')}'); now=datetime.datetime.now(datetime.timezone.utc).isoformat(); c.execute("INSERT OR REPLACE INTO api_keys(provider, category, env_var, api_key, updated_at) VALUES(?,?,?,?,?)", ('aevum_testnet_wallet', 'web3', 'AEVUM_TESTNET_PRIVATE_KEY', os.environ['V_PK'], now)); c.execute("INSERT OR REPLACE INTO api_keys(provider, category, env_var, api_key, updated_at) VALUES(?,?,?,?,?)", ('aevum_testnet_address', 'web3', 'AEVUM_TESTNET_ADDRESS', os.environ['V_ADDR'], now)); c.commit()`;
    execFileSync('python', ['-c', pyWrite], {
      encoding: 'utf8',
      env: { ...process.env, V_PK: pk, V_ADDR: account.address },
    });
    return account;
  }
  return privateKeyToAccount(pk);
}

async function main() {
  if (!fs.existsSync(ARTIFACT_PATH)) {
    throw new Error('Run scripts/compile_contract.mjs first to compile AevumInvoiceEscrow.sol');
  }
  const artifact = JSON.parse(fs.readFileSync(ARTIFACT_PATH, 'utf8'));
  const account = getOrCreateVaultWallet();

  const publicClient = createPublicClient({
    chain: qdayAevumChain,
    transport: http(RPC_URL),
  });

  const [chainId, nativeWei, tUsd8Units] = await Promise.all([
    publicClient.getChainId(),
    publicClient.getBalance({ address: account.address }),
    publicClient.readContract({
      address: TUSD8_ADDRESS,
      abi: ERC20_ABI,
      functionName: 'balanceOf',
      args: [account.address],
    }),
  ]);

  if (nativeWei === 0n || tUsd8Units < 100_000n) {
    console.log(
      JSON.stringify({
        ok: false,
        needsFaucet: true,
        chainId,
        address: account.address,
        tQdayBalance: formatEther(nativeWei),
        tUsd8Balance: formatUnits(tUsd8Units, 6),
        faucetAction: `Run Discord command "/faucet ${account.address}" in QDay Discord to receive 1 tQDAY + 5 tUSD8, then re-run deploy_and_prove_aevum.mjs`,
      }),
    );
    return;
  }

  const walletClient = createWalletClient({
    account,
    chain: qdayAevumChain,
    transport: http(RPC_URL),
  });
  const feeOpts = { maxPriorityFeePerGas: 10_000_000n, maxFeePerGas: 11_000_000n };

  const deployHash = await walletClient.deployContract({
    abi: artifact.abi,
    bytecode: artifact.bytecode,
    args: [TUSD8_ADDRESS, account.address],
    ...feeOpts,
  });
  const deployReceipt = await publicClient.waitForTransactionReceipt({ hash: deployHash });
  const escrowAddress = deployReceipt.contractAddress;
  if (!escrowAddress) {
    throw new Error('Contract deployment receipt missing contractAddress');
  }

  const invoiceId = keccak256(encodePacked(['string', 'address'], ['INV-2026-AEVUM-001', account.address]));
  const payeeVerificationHash = keccak256(encodePacked(['string', 'address'], ['MERIDIAN FREIGHT LOGISTICS LLC', account.address]));
  const invoiceRefHash = keccak256(encodePacked(['string'], ['INV-2026-AEVUM-001']));
  const expiresAt = BigInt(Math.floor(Date.now() / 1000) + 86_400);
  const amountUnits = 100_000n; // 0.10 tUSD8 (6 decimals)

  const createHash = await walletClient.writeContract({
    address: escrowAddress,
    abi: artifact.abi,
    functionName: 'createInvoice',
    args: [invoiceId, account.address, amountUnits, expiresAt, payeeVerificationHash, invoiceRefHash],
    ...feeOpts,
  });
  await publicClient.waitForTransactionReceipt({ hash: createHash });

  const approveHash = await walletClient.writeContract({
    address: TUSD8_ADDRESS,
    abi: ERC20_ABI,
    functionName: 'approve',
    args: [escrowAddress, amountUnits],
    ...feeOpts,
  });
  await publicClient.waitForTransactionReceipt({ hash: approveHash });

  const fundHash = await walletClient.writeContract({
    address: escrowAddress,
    abi: artifact.abi,
    functionName: 'fundInvoice',
    args: [invoiceId, payeeVerificationHash],
    ...feeOpts,
  });
  await publicClient.waitForTransactionReceipt({ hash: fundHash });

  const releaseHash = await walletClient.writeContract({
    address: escrowAddress,
    abi: artifact.abi,
    functionName: 'releaseEscrow',
    args: [invoiceId],
    ...feeOpts,
  });
  await publicClient.waitForTransactionReceipt({ hash: releaseHash });

  const proof = {
    deployedAt: new Date().toISOString(),
    chainId,
    deployer: account.address,
    escrowAddress,
    tUsd8Address: TUSD8_ADDRESS,
    transactions: {
      deploy: `${EXPLORER_URL}/tx/${deployHash}`,
      createInvoice: `${EXPLORER_URL}/tx/${createHash}`,
      approve: `${EXPLORER_URL}/tx/${approveHash}`,
      fundInvoice: `${EXPLORER_URL}/tx/${fundHash}`,
      releaseEscrow: `${EXPLORER_URL}/tx/${releaseHash}`,
    },
  };
  fs.writeFileSync(PROOF_PATH, `${JSON.stringify(proof, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ ok: true, proof }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
