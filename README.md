# SecurePay V2 — Confidential Payroll on Fhenix CoFHE

SecurePay is a fully on-chain confidential payroll system built on **Arbitrum Sepolia** using **Fhenix CoFHE** (Confidential FHE). Employers wrap USDC into a privacy-preserving encrypted vault and execute single or batch salary payments to employees — all encrypted using Fully Homomorphic Encryption. Employee balances and salary amounts are never exposed on-chain.

---

## How It Works

```
Circle USDC
    │
    ▼  wrap()
cUSDC (plain ERC20, visible balance)
    │
    ▼  depositToVault()
Vault.sol (FHE-encrypted balance)
    │
    ├──▶  paySalary() / payBatch()  ──▶  Employee encrypted vault balance
    │                                         │
    │                                         ▼  withdraw()
    │                                    cUSDC → wallet
    │
    └──▶  Invoice accepted + pay()   ──▶  withdraw() from vault to employee
```

1. **Wrap** — Employer wraps Circle USDC into cUSDC (plain ERC20, 1:1)
2. **Deposit** — cUSDC is deposited into the FHE Vault; balance is encrypted on-chain
3. **Pay** — Employer selects employees and executes salary transfers; amounts stay encrypted
4. **Withdraw** — Employer or employee withdraws cUSDC back to their wallet
5. **Decrypt** — Users decrypt their own vault balance client-side via cofhejs
6. **Invoice** — Employees submit invoices to employers; employers accept and pay from vault

---

## Tech Stack

| Layer | Technology |
|---|---|
| Blockchain | Arbitrum Sepolia (Chain ID: 421614) |
| FHE | Fhenix CoFHE (`cofhejs`) |
| Smart Contracts | Solidity 0.8.24 + Hardhat |
| Frontend | React + Vite + Tailwind CSS |
| Wallet | RainbowKit + wagmi + ethers v6 |
| Backend | Express.js + MongoDB (Mongoose) |
| Auth | JWT (wallet-signed, custom HMAC-SHA256) |

---

## Smart Contracts

| Contract | Description |
|---|---|
| `cUSDC.sol` | Plain ERC20 wrapper for Circle USDC (1:1, 6 decimals) |
| `Vault.sol` | FHE-encrypted balance vault — deposit, withdraw, payroll transfers |
| `ConfidentialPayroll.sol` | Stores encrypted salaries; executes `paySalary` and `payBatch` via Vault |

Deployed on Arbitrum Sepolia. Contract addresses and ABIs are auto-written to `frontend/src/contracts/` after deployment.

---

## Project Structure

```
payroll/
├── frontend/                        # React + Vite app
│   ├── src/
│   │   ├── components/
│   │   │   ├── LoginFlow.jsx        # Multi-step onboarding (wallet → role → company)
│   │   │   ├── Sidebar.jsx          # Role-aware sidebar (employer/employee views)
│   │   │   ├── AppLayout.jsx        # Layout wrapper for authenticated pages
│   │   │   ├── Navbar.jsx           # Public page navigation
│   │   │   ├── NotificationBell.jsx # Live bell — pending invoices + due schedules
│   │   │   └── ThemeContext.jsx     # Dark/light theme
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx        # Vault, portfolio metrics, stats, history
│   │   │   ├── WrapUsdc.jsx         # Wrap / unwrap Circle USDC
│   │   │   ├── Payments.jsx         # Instant + scheduled payroll
│   │   │   ├── Employees.jsx        # Employee registry (employer only)
│   │   │   └── Invoices.jsx         # Invoice creation, review, and payment
│   │   ├── hooks/
│   │   │   ├── useChainGuard.js     # Reads chainId directly from MetaMask
│   │   │   └── useNetworkSwitch.js  # Network switching bypassing wagmi
│   │   ├── utils/
│   │   │   ├── Cofhe.js             # cofhejs singleton (FHE init, encrypt, unseal)
│   │   │   ├── providers.js         # Read (Alchemy), Events (public), Write (MetaMask)
│   │   │   └── api.js               # Authenticated API client with JWT
│   │   └── contracts/               # Auto-generated JSON from Hardhat deploy
│   ├── vite.config.js               # WASM + COEP/COOP headers for cofhejs
│   └── .env
│
├── backend/                         # Express.js API
│   ├── src/
│   │   ├── db/
│   │   │   └── mongo.js             # Mongoose connection + all models
│   │   ├── middleware/
│   │   │   └── auth.js              # requireAuth + requireEmployer middleware
│   │   ├── routes/
│   │   │   ├── auth.js              # Login, register, wallet check
│   │   │   ├── employees.js         # Employee CRUD
│   │   │   ├── payments.js          # Payment recording + received history
│   │   │   ├── schedules.js         # Scheduled payroll management
│   │   │   └── invoices.js          # Invoice lifecycle + employer search
│   │   ├── services/
│   │   │   └── scheduler.js         # Daily cron for due payment notifications
│   │   └── index.js                 # Express entry point
│   └── .env
│
└── hardhat/                         # Smart contract development
    ├── contracts/
    │   ├── cUSDC.sol
    │   ├── Vault.sol
    │   └── ConfidentialPayroll.sol
    ├── scripts/deploy.js            # Deploys + exports ABIs to frontend
    ├── hardhat.config.js
    └── .env
```

---

## Features

### For Employers
- **Encrypted Vault** — deposit cUSDC into an FHE vault; balances are hidden on-chain
- **Employee Management** — add employees with wallet addresses and salary configs
- **Instant Payroll** — pay single employees or run batch payments in one transaction
- **Scheduled Payroll** — set weekly, bi-weekly, or monthly recurring runs
- **Invoice Management** — receive employee invoices, accept or reject with a reason, pay directly from vault
- **Payment Receipts** — auto-generated receipts with on-chain tx hashes
- **Notification Bell** — live alerts for pending invoices and due payroll schedules
- **Portfolio Metrics** — wallet balance trends, sparkline chart, vault vs liquid breakdown

### For Employees
- **Vault Balance** — view and decrypt your encrypted vault balance
- **Payment History** — track all salary payments received
- **Invoice Submission** — search for employer companies, create multi-step invoices
- **Invoice Tracking** — see status (pending / accepted / paid / rejected) with rejection reasons
- **Portfolio Snapshot** — wallet balance trend and breakdown

### Shared
- **Multi-step Login** — wallet connect → signature → profile → role → company (employers)
- **Role-based Navigation** — employers see Payments + Employees; employees see a focused view
- **Dark / Light Theme** — system-aware with manual toggle
- **Privacy Bridge** — wrap and unwrap USDC to cUSDC seamlessly

---

## Prerequisites

- Node.js v18+
- MetaMask browser extension
- Arbitrum Sepolia ETH (from [bridge.arbitrum.io](https://bridge.arbitrum.io) or a faucet)
- Circle USDC on Arbitrum Sepolia (from [faucet.circle.com](https://faucet.circle.com))
- Alchemy account for RPC URLs ([alchemy.com](https://www.alchemy.com))
- MongoDB Atlas account (free tier) — [cloud.mongodb.com](https://cloud.mongodb.com)

---

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/securepay.git
cd securepay
```

### 2. Set up Hardhat (contracts)

```bash
cd hardhat
npm install
```

Create `hardhat/.env`:

```env
PRIVATE_KEY=your_deployer_wallet_private_key
USDC_ADDRESS=0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d
ARBITRUM_SEPOLIA_RPC_URL=https://arb-sepolia.g.alchemy.com/v2/YOUR_ALCHEMY_KEY
ARBISCAN_API_KEY=your_arbiscan_api_key
```

Deploy contracts to Arbitrum Sepolia:

```bash
npx hardhat run scripts/deploy.js --network arbitrumSepolia
```

Contract addresses and ABIs are automatically written to `frontend/src/contracts/`.

### 3. Set up MongoDB Atlas

1. Create a free account at [cloud.mongodb.com](https://cloud.mongodb.com)
2. Create a free **M0** cluster in any region close to your backend deployment
3. Under **Security → Database Access** — add a database user with a username and password
4. Under **Security → Network Access** — add `0.0.0.0/0` (allow all IPs, required for Render)
5. Click **Connect → Drivers** and copy the connection string — it looks like:

```
mongodb+srv://myuser:mypassword@cluster0.abc123.mongodb.net/?retryWrites=true&w=majority
```

### 4. Set up the Backend

```bash
cd ../backend
npm install
```

Create `backend/.env`:

```env
PORT=3001
FRONTEND_URL=http://localhost:5173
JWT_SECRET=your_64_char_random_hex_string
MONGO_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/?retryWrites=true&w=majority
```

Start the backend:

```bash
npm start
# Runs on http://localhost:3001
```

### 5. Set up the Frontend

```bash
cd ../frontend
npm install
```

Create `frontend/.env`:

```env
VITE_WALLETCONNECT_PROJECT_ID=your_walletconnect_project_id
VITE_SEPOLIA_RPC=https://eth-sepolia.g.alchemy.com/v2/YOUR_ALCHEMY_KEY
VITE_ARB_SEPOLIA_RPC=https://arb-sepolia.g.alchemy.com/v2/YOUR_ALCHEMY_KEY
VITE_API_URL=http://localhost:3001
```

Start the frontend dev server:

```bash
npm run dev
# Runs on http://localhost:5173
```

---

## Environment Variables Reference

### `hardhat/.env`

| Variable | Description |
|---|---|
| `PRIVATE_KEY` | Deployer wallet private key (must have Arbitrum Sepolia ETH) |
| `USDC_ADDRESS` | Circle USDC on Arbitrum Sepolia: `0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d` |
| `ARBITRUM_SEPOLIA_RPC_URL` | Alchemy RPC URL for Arbitrum Sepolia |
| `ARBISCAN_API_KEY` | For contract verification on Arbiscan (optional) |

### `frontend/.env`

| Variable | Description |
|---|---|
| `VITE_WALLETCONNECT_PROJECT_ID` | From [cloud.walletconnect.com](https://cloud.walletconnect.com) |
| `VITE_ARB_SEPOLIA_RPC` | Alchemy RPC for read calls (balanceOf, getFeeData) |
| `VITE_SEPOLIA_RPC` | Alchemy RPC for Ethereum Sepolia (fallback chain) |
| `VITE_API_URL` | Backend URL — no trailing slash (e.g. `http://localhost:3001`) |

### `backend/.env`

| Variable | Description |
|---|---|
| `PORT` | Backend port (default: `3001`) |
| `FRONTEND_URL` | Frontend origin for CORS — must include `https://` in production |
| `JWT_SECRET` | Secret for JWT signing — use a 64-char random hex string |
| `MONGO_URI` | MongoDB Atlas connection string |

---

## MongoDB Data Models

| Model | Key Fields |
|---|---|
| `User` | `wallet_address`, `name`, `email`, `role` (employer / employee) |
| `Employer` | `wallet_address`, `company_name`, `industry`, `company_size` |
| `Employee` | `employer_id`, `wallet_address`, `name`, `salary_usd`, `active` |
| `Payment` | `employer_id`, `employee_id`, `amount_usd`, `tx_hash`, `status`, `scheduled_date` |
| `Schedule` | `employer_id`, `name`, `frequency`, `next_run_date`, `employee_ids`, `status` |
| `Invoice` | `from_user_id`, `to_employer_id`, `title`, `amount_usd`, `status`, `rejection_reason`, `tx_hash` |

---

## API Reference

### Authentication
All employer endpoints require `Authorization: Bearer <token>`. Token is returned on login or register.

### Auth

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/auth/check/:address` | Check if wallet is registered |
| `POST` | `/api/auth/login` | Sign in with wallet signature |
| `POST` | `/api/auth/register` | Register — accepts `name`, `email`, `role`, and `company_name` / `industry` / `company_size` for employers |

### Employees

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/employees` | List all active employees |
| `POST` | `/api/employees` | Add employee `{ wallet_address, name, salary_usd }` |
| `PATCH` | `/api/employees/:id` | Update name, salary, department, active status |
| `DELETE` | `/api/employees/:id` | Soft-deactivate employee |

### Payments

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/payments` | List payments (supports `?status&limit`) |
| `GET` | `/api/payments/due` | Payments with a due scheduled date |
| `POST` | `/api/payments` | Record payment — accepts `employee_wallets` (preferred) or `employee_ids` |
| `PATCH` | `/api/payments/:id/confirm` | Mark single payment confirmed with tx hash |
| `PATCH` | `/api/payments/confirm-batch` | Confirm multiple payments from one tx |
| `GET` | `/api/payments/received/:wallet` | Employee payment history (no auth required) |

### Schedules

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/schedules` | List schedules with enriched employee data |
| `POST` | `/api/schedules` | Create `{ name, frequency, next_run_date, employee_ids }` |
| `PATCH` | `/api/schedules/:id` | Update name, status, or employee list |
| `POST` | `/api/schedules/:id/run` | Run now — returns employee list for frontend to pay; advances `next_run_date` |
| `DELETE` | `/api/schedules/:id` | Pause schedule |

### Invoices

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/invoices/sent` | Invoices created by the current user |
| `GET` | `/api/invoices/received` | Invoices addressed to the employer (marks unread) |
| `GET` | `/api/invoices/notifications` | Unread pending invoice count (for bell badge) |
| `GET` | `/api/invoices/employers/search?q=` | Search employers by company name (public) |
| `POST` | `/api/invoices` | Create invoice `{ to_employer_id, title, description, amount_usd }` |
| `PATCH` | `/api/invoices/:id/accept` | Employer accepts invoice |
| `PATCH` | `/api/invoices/:id/pay` | Employer marks paid with `{ tx_hash }` |
| `PATCH` | `/api/invoices/:id/reject` | Employer rejects with `{ reason }` |
| `DELETE` | `/api/invoices/:id` | Sender deletes a pending invoice |

---

## Deployment

### Backend — Render

1. Push your `backend/` folder to a GitHub repository
2. Go to [render.com](https://render.com) → **New Web Service** → connect the repo
3. Set **Build Command** to `npm install` and **Start Command** to `node src/index.js`
4. Add all environment variables under **Environment**:

```
PORT            = 3001
FRONTEND_URL    = https://your-frontend.vercel.app   ← include https://, no trailing slash
JWT_SECRET      = your_64_char_hex
MONGO_URI       = mongodb+srv://...
```

> Render's free tier spins down after 15 minutes of inactivity — the first request after sleep takes ~30s.

### Frontend — Vercel

1. Push your `frontend/` folder to GitHub
2. Import the repo at [vercel.com](https://vercel.com) → **New Project**
3. Add environment variables under **Settings → Environment Variables**:

```
VITE_WALLETCONNECT_PROJECT_ID = ...
VITE_ARB_SEPOLIA_RPC          = ...
VITE_SEPOLIA_RPC              = ...
VITE_API_URL                  = https://your-backend.onrender.com   ← no trailing slash
```

> After the frontend deploys, update `FRONTEND_URL` in Render to match the Vercel URL — this fixes CORS.

---

## Key Design Decisions

### FHE Provider Compatibility
`cofhejs` was built against ethers v5. We install ethers v5 as an npm alias (`ethers-v5@npm:ethers@5`) and use it exclusively for cofhejs initialization. All other frontend code uses ethers v6.

### RPC Split Strategy
Alchemy's free tier limits `eth_getLogs` to 10 blocks. Three separate providers handle distinct concerns:
- **Alchemy** (`getReadProvider`) — fast view calls: `balanceOf`, `getFeeData`, `allowance`
- **Public RPC** (`getEventsProvider`) — event queries: `queryFilter` with no block range limit
- **MetaMask** (`getWriteSigner`) — transaction signing only

### MongoDB over SQLite
The original SQLite implementation was replaced with MongoDB Atlas because Render's free tier has an ephemeral filesystem — any `.db` file is wiped on every restart or redeploy. MongoDB Atlas free tier (M0) persists data permanently at no cost and is accessible from any deployment region.

### Wallet-First Auth
No passwords. Every session starts with a wallet signature over a server-issued nonce. The JWT stores `{ id, address, role }` and is verified server-side on every protected request. Employer records are enriched with company fields (`company_name`, `industry`, `company_size`) and merged into the JWT payload response.

### Multi-step Registration
New users go through a 5-step flow — wallet connect, signature, profile (name + email), role selection, and company setup (employers only). Returning users are detected at the check step and skip directly to signature → dashboard.

### Role-based Access
Employers and employees share the `/dashboard` route but see entirely different content. The sidebar filters navigation links based on `cpUser.role` from localStorage. Employees cannot access `/payments` or `/employees` routes — they are hidden from the nav and would 403 at the API level.

### Invoice Payments
When an employer pays an invoice, the frontend performs a real FHE vault withdrawal (`vault.withdraw(amount, encryptedAmount)`) — the funds actually move on-chain. The backend then records `status: "paid"` with the tx hash. Receipts are generated automatically and displayed to both parties.

### employee_wallets over employee_ids
Payment recording uses `employee_wallets` (Ethereum addresses) instead of MongoDB ObjectIds. This makes payment records portable and immune to database migrations — a wallet address is a stable, permanent identifier that doesn't change when the database does.

### Chain Switching
wagmi's `useSwitchChain` fails silently when Arbitrum Sepolia isn't registered. We bypass it and call `window.ethereum.request({ method: "wallet_switchEthereumChain" })` directly, falling back to `wallet_addEthereumChain` if needed.

---

## Pushing to GitHub

### First time

```bash
git init
git add .
git commit -m "feat: SecurePay confidential payroll system"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/securepay.git
git push -u origin main
```

### `.gitignore` (project root)

```gitignore
# Dependencies
node_modules/

# Environment files — never commit these
.env
.env.local
hardhat/.env
frontend/.env
backend/.env

# Build outputs
dist/
build/

# Hardhat
hardhat/cache/
hardhat/artifacts/

# Vite
frontend/.vite/

# OS
.DS_Store
Thumbs.db

# Logs
*.log
npm-debug.log*
```

### Subsequent pushes

```bash
git add .
git commit -m "feat: your message here"
git push
```

---

## Security Notes

- **Never commit `.env` files** — they contain private keys, JWT secrets, and database credentials
- The `PRIVATE_KEY` in `hardhat/.env` is the deployer wallet — keep it funded with a small amount of ETH only, treat it like a hot wallet
- FHE encryption happens entirely client-side — salary amounts and vault balances never leave the browser unencrypted
- The backend stores salary amounts in MongoDB for employer reference only — this data never goes on-chain
- Employee vault balances can only be decrypted by the account that owns them via cofhejs permit-based access control
- JWT tokens are signed with HMAC-SHA256 using your `JWT_SECRET` — use a cryptographically random 64-character hex string in production
- MongoDB Atlas Network Access should be locked to your Render server's IP in production — `0.0.0.0/0` is acceptable for development only

---

## License

MIT
