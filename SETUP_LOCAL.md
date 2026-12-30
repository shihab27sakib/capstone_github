# VeriLedger — Local Setup (VS Code)

## Requirements

- Node.js 18+ (LTS recommended)
- npm

## Steps

1. Unzip this folder and open it in VS Code.

2. Install dependencies:

   ```bash
   npm install --legacy-peer-deps
   ```

3. Create your environment file:

   ```bash
   cp .env.example .env
   ```

   You can leave defaults. MongoDB and external RPC are **optional** — the app uses a local JSON store and an embedded EVM for development.

4. Start the app:

   ```bash
   npm run dev
   ```

5. Open [http://localhost:3000](http://localhost:3000).

## Useful commands

| Command | Purpose |
|--------|---------|
| `npm run dev` | Development server (API + Vite frontend) |
| `npm test` | End-to-end API / issuance / verification tests |
| `npm run test:contract` | Solidity unit tests (Hardhat) |
| `npm run lint` | TypeScript check |
| `npm run build` | Production frontend build |
| `npm start` | Production server (after `npm run build`) |

## Demo verification IDs

- `CERT-2026-0001` — Authentic
- `CERT-2026-0002` — Revoked

## First-run admin

If `ADMIN_PASSCODE` is not set in `.env`, open `/admin/login` and claim the first administrator account.

## Notes

- Runtime data is stored under `backend/data/` and `backend/uploads/` (gitignored).
- Private keys in the embedded EVM are public Hardhat test keys only — never use them on a real network.
- The Hardhat config uses `@nomicfoundation/hardhat-ethers` + chai-matchers (not the full toolbox) to avoid peer-dependency issues.
