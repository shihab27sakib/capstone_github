# VeriLedger Architecture

## High-level components

```text
Browser (React + TypeScript)
        |
        | HTTP / JSON API
        v
Express application (server.ts)
        |
        +--> Authentication and role-based middleware
        |
        +--> Controllers and REST routes
        |       +--> Admin
        |       +--> Institution
        |       +--> Certificate
        |       +--> Public verification
        |
        +--> Services
        |       +--> SHA-256 document hashing
        |       +--> PDF generation and validation
        |       +--> QR code generation
        |       +--> Local store / MongoDB
        |       +--> IPFS integration
        |       +--> EVM / smart-contract interaction
        |
        v
DocumentVerification.sol (Ethereum-compatible EVM)
```

## Frontend

The React application is organized around reusable components, authentication/toast contexts, page-level views, and API/wallet service modules. Public pages support browsing and certificate verification; authenticated areas provide administrator, institution, and student workflows.

## Backend

`server.ts` initializes the database adapter and blockchain service, configures Express security middleware and rate limiting, mounts API routes, and serves the Vite frontend in development or the built `dist/` directory in production.

Controllers implement the application use cases. Middleware handles authentication/authorization and uploaded PDF validation. Services encapsulate document hashing, QR generation, PDF processing, storage, IPFS pinning, and blockchain calls.

## Data storage

Mongoose models define the user, institution, certificate, and activity-log records. When MongoDB is not connected, the application uses a schema-validated JSON store for local development. Runtime JSON data and uploaded certificate PDFs are excluded from this repository because they may contain private or identifying information.

## Blockchain

`blockchain/smart-contracts/DocumentVerification.sol` contains the certificate-verification contract. Hardhat configuration, deployment scripts, and contract tests are located in `blockchain/`. The backend EVM service compiles and interacts with the contract, using a configured RPC/contract when provided or an embedded local development EVM otherwise.

## Certificate verification concept

1. The backend processes a certificate PDF and computes its SHA-256 fingerprint.
2. The certificate record and verification metadata are stored by the backend.
3. Blockchain integration can anchor the certificate identifier and fingerprint in the smart contract.
4. A QR code provides a convenient route to the public verification page.
5. During verification, the submitted document can be hashed again and compared with the stored fingerprint to detect changes.

## Trust and deployment boundary

The repository's local JSON store and embedded EVM are intended for development and demonstration. A production deployment needs persistent database configuration, secure secret management, a deliberately selected blockchain network, a funded and protected deployment/issuer wallet, HTTPS, deployment-specific CORS settings, monitoring, backups, and a security review.
