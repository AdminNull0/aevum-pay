/**
 * Compiles contracts/AevumInvoiceEscrow.sol using solc Standard JSON Input
 * and emits contracts/AevumInvoiceEscrow.compiled.json with ABI + EVM bytecode.
 */
import fs from 'node:fs';
import path from 'node:path';
import solc from 'solc';

const APP_DIR = path.resolve(import.meta.dirname, '..');
const SOL_PATH = path.join(APP_DIR, 'contracts', 'AevumInvoiceEscrow.sol');
const OUT_PATH = path.join(APP_DIR, 'contracts', 'AevumInvoiceEscrow.compiled.json');

const source = fs.readFileSync(SOL_PATH, 'utf8');
const input = {
  language: 'Solidity',
  sources: {
    'AevumInvoiceEscrow.sol': { content: source },
  },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    outputSelection: {
      '*': {
        '*': ['abi', 'evm.bytecode.object'],
      },
    },
  },
};

const output = JSON.parse(solc.compile(JSON.stringify(input)));
const errors = (output.errors || []).filter((e) => e.severity === 'error');
if (errors.length > 0) {
  console.error(errors.map((e) => e.formattedMessage).join('\n'));
  process.exit(1);
}

const contract = output.contracts?.['AevumInvoiceEscrow.sol']?.AevumInvoiceEscrow;
if (!contract?.evm?.bytecode?.object) {
  throw new Error('Compilation produced empty bytecode');
}

const artifact = {
  contractName: 'AevumInvoiceEscrow',
  compilerVersion: solc.version(),
  abi: contract.abi,
  bytecode: `0x${contract.evm.bytecode.object}`,
  bytecodeBytes: contract.evm.bytecode.object.length / 2,
};

fs.writeFileSync(OUT_PATH, `${JSON.stringify(artifact, null, 2)}\n`, 'utf8');
console.log(
  JSON.stringify({
    ok: true,
    contractName: artifact.contractName,
    compilerVersion: artifact.compilerVersion,
    bytecodeBytes: artifact.bytecodeBytes,
    abiCount: artifact.abi.length,
    out: OUT_PATH,
  }),
);
