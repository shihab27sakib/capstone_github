import fs from 'fs';
import path from 'path';
import solc from 'solc';

export interface CompiledContract {
  contractName: string;
  abi: any[];
  bytecode: string;
}

let cachedArtifact: CompiledContract | null = null;

export function compileDocumentVerificationContract(): CompiledContract {
  if (cachedArtifact) {
    return cachedArtifact;
  }

  const contractPath = path.resolve(
    process.cwd(),
    'blockchain',
    'smart-contracts',
    'DocumentVerification.sol'
  );
  const source = fs.readFileSync(contractPath, 'utf8');

  const input = {
    language: 'Solidity',
    sources: {
      'DocumentVerification.sol': {
        content: source,
      },
    },
    settings: {
      evmVersion: 'paris',
      optimizer: {
        enabled: true,
        runs: 200,
      },
      outputSelection: {
        '*': {
          '*': ['abi', 'evm.bytecode.object'],
        },
      },
    },
  };

  const rawOutput = solc.compile(JSON.stringify(input));
  const output = JSON.parse(rawOutput);

  if (output.errors && Array.isArray(output.errors)) {
    const fatalErrors = output.errors.filter((err: { severity: string }) => err.severity === 'error');
    if (fatalErrors.length > 0) {
      throw new Error(
        `Solidity compilation failed: ${fatalErrors.map((e: { formattedMessage: string }) => e.formattedMessage).join('\n')}`
      );
    }
  }

  const contractOutput = output.contracts['DocumentVerification.sol']['DocumentVerification'];
  if (!contractOutput || !contractOutput.evm?.bytecode?.object) {
    throw new Error('DocumentVerification compiled artifact missing bytecode');
  }

  cachedArtifact = {
    contractName: 'DocumentVerification',
    abi: contractOutput.abi,
    bytecode: '0x' + contractOutput.evm.bytecode.object,
  };

  return cachedArtifact;
}
