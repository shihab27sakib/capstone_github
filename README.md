# VeriLedger

**Blockchain-Based Secure Academic Certificate Verification System Using QR Code Technology**

VeriLedger is a full-stack web application for issuing and verifying academic certificates. It combines SHA-256 document fingerprinting, QR-code-based lookup, role-based access, and a Solidity smart contract to help institutions publish verifiable certificate records and detect document tampering.

> This repository contains the application source code. Blockchain deployment, MongoDB, IPFS pinning, and production hosting require separate configuration. The local development EVM is not a production blockchain network.

## Key features

- **Certificate issuance:** institution users can create certificate records and generate or upload PDF certificates.
- **Tamper detection:** the backend calculates a SHA-256 fingerprint for a certificate document and checks it during verification.
- **QR verification:** users can verify a certificate using its ID or by scanning a QR code with a camera or uploaded image.
- **Blockchain records:** the Solidity contract supports issuer authorization, certificate issuance, public verification, and revocation.
- **Role-based access:** separate administrator, institution, and student workflows.
- **Institution management:** administrators can review and approve institution registrations.
- **Wallet integration:** the frontend includes MetaMask wallet connection support.
- **Optional decentralized storage:** the backend includes an IPFS/Pinata integration point.

## Technology stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router, Lucide React |
| Backend | Node.js, Express, TypeScript, `tsx` |
| Authentication and security | JWT, bcryptjs, Helmet, CORS, express-rate-limit |
| Database | Mongoose / MongoDB (optional); schema-validated local JSON store for development |
| Blockchain | Solidity, Hardhat, ethers.js, solc, EthereumJS VM |
| Documents and QR | pdf-lib, qrcode, html5-qrcode, SHA-256 |
| Wallet | MetaMask via ethers.js |

## Repository structure

```text
VeriLedger/
├── backend/
│   ├── blockchain/       # Solidity compilation and EVM integration
│   ├── config/           # Environment and database configuration
│   ├── controllers/      # Authentication, admin, institution, certificate APIs
│   ├── data/             # Runtime local-store data (not committed)
│   ├── middleware/       # Authentication and upload validation
│   ├── models/           # Mongoose data models
│   ├── routes/           # Express API routes
│   ├── services/         # Hashing, QR, PDF, IPFS and storage services
│   └── uploads/          # Runtime certificate uploads (not committed)
├── blockchain/
│   ├── smart-contracts/  # DocumentVerification.sol
│   ├── scripts/          # Deployment script
│   └── test/             # Hardhat contract tests
├── docs/                 # Architecture and project documentation
├── src/
│   ├── components/       # Shared React components
│   ├── context/          # Authentication and toast contexts
│   ├── pages/            # Public pages and role-based dashboards
│   ├── services/         # Frontend API and wallet clients
│   └── types/            # Frontend TypeScript types
├── tests/                # Backend/system integration tests
├── server.ts             # Express server and Vite integration
├── package.json
└── .env.example
```

## Requirements

- Node.js (use a current LTS release)
- npm or Bun
- Git
- MongoDB only if you want persistent MongoDB-backed storage
- MetaMask only for wallet-connected flows

## Getting started

1. Clone the repository and enter the project directory:

   ```bash
   git clone https://github.com/<your-username>/veriledger.git
   cd veriledger
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

   Or, if you use Bun:

   ```bash
   bun install
   ```

3. Create your local environment file:

   ```bash
   cp .env.example .env
   ```

   On Windows PowerShell, use:

   ```powershell
   Copy-Item .env.example .env
   ```

4. Review `.env` and configure only the services you need. The local JSON store and embedded development EVM can be used without MongoDB or an external blockchain RPC. Never commit `.env` or real credentials.

5. Start the development server:

   ```bash
   npm run dev
   ```

6. Open [http://localhost:3000](http://localhost:3000).

## Environment variables

| Variable | Required? | Purpose |
|---|---|---|
| `PORT` | No | HTTP port; defaults to `3000`. |
| `APP_URL` | No | Canonical application URL; defaults to `http://localhost:3000`. |
| `JWT_SECRET` | Recommended for persistent deployments | Secret used to sign authentication tokens. A random runtime fallback is used when omitted, so tokens will not survive a restart. |
| `MONGODB_URI` | No | MongoDB connection string. If omitted or unavailable, the app uses its local development store. |
| `ADMIN_PASSCODE` | No | Optional passcode for administrator setup/login. Keep it private. |
| `BLOCKCHAIN_RPC_URL` | No | External Ethereum-compatible JSON-RPC endpoint. |
| `CONTRACT_ADDRESS` | No | Deployed `DocumentVerification` contract address. |
| `BLOCKCHAIN_PRIVATE_KEY` | No | Wallet key for an external blockchain configuration. Use a dedicated test/deployment wallet; never expose a real key. |
| `BLOCKCHAIN_CHAIN_ID` | No | Chain ID; the local Hardhat default is `31337`. |
| `BLOCKCHAIN_NETWORK_NAME` | No | Display name for the configured network. |
| `IPFS_PINATA_JWT` | No | Pinata JWT for optional IPFS pinning. Treat as a secret. |
| `IPFS_GATEWAY_URL` | No | IPFS gateway base URL. |
| `GEMINI_API_KEY` | Feature-dependent | Gemini API key if the AI-backed functionality is enabled. |

See `.env.example` for the full template. Do not put real API keys, passwords, private keys, or production database credentials in source control.

## Build and run

Build the frontend bundle:

```bash
npm run build
```

Run the production server on macOS/Linux:

```bash
NODE_ENV=production npm start
```

Run the production server in Windows PowerShell:

```powershell
npm run start:windows
```

The server listens on `PORT` (default `3000`).

## Tests

Run the system/API integration tests:

```bash
npm test
```

Run the Solidity smart-contract tests:

```bash
npm run test:contract
```

Run the TypeScript check:

```bash
npm run lint
```

Tests may use local development/test keys and accounts. Never reuse those keys for funds or production deployments.

## Optional: run a local Hardhat node

In terminal 1:

```bash
npx hardhat --config blockchain/hardhat.config.cjs node
```

In terminal 2, deploy the contract:

```bash
npx hardhat --config blockchain/hardhat.config.cjs run blockchain/scripts/deploy.cjs --network localhost
```

Set the resulting contract address, local RPC URL, and a local development private key in your `.env` file as needed. Keep this configuration local and do not publish private keys.

## Typical application workflow

1. A public visitor opens the certificate verification page and searches by certificate ID or scans a QR code.
2. An administrator signs in and reviews institution registrations.
3. An approved institution signs in and issues a certificate.
4. The backend creates a document fingerprint and stores the certificate record; blockchain integration records the on-chain credential operation when configured.
5. A student can access the student portal and retrieve their certificate.
6. A verifier checks the certificate record and document fingerprint. A changed PDF should produce a hash mismatch.

The exact workflow and available routes are implemented in `src/pages/`, `backend/routes/`, and `backend/controllers/`.

## Security notes

- `.env` and runtime data are intentionally excluded from Git.
- Do not commit real student information, uploaded certificates, database dumps, JWT secrets, API keys, or wallet private keys.
- The deterministic private keys used by local development/test EVM code are public test fixtures only. They must never be used on a public network or with real funds.
- Review authentication, deployment configuration, CORS origins, rate limits, storage, and key management before any public production deployment.
- A local EVM or local JSON store is for development/demo use, not a production trust or availability guarantee.

## Screenshots

Add your own application screenshots under `docs/screenshots/` and embed them here. Avoid including real student details, credentials, or private information in screenshots.

## Project status

Academic/capstone project. See the source code and tests for the current implementation; deployment and external-service integrations depend on local configuration.

## Contributors

Add the verified names and GitHub profile links of your project team here.

## License

No license has been selected yet. If you intend to make this repository public, choose a license that matches your team's ownership and distribution preferences before adding one.
