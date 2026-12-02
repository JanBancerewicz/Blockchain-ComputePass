# ComputePass

A research group can issue a four-hour GPU allocation to Alice, who can transfer it to Bob. When Bob redeems it, the registry preserves his ownership and records that the allocation was consumed. Anyone can verify the result independently.

ComputePass stores allocation metadata, ownership and status in a Solidity contract. The React console reads Ethereum through ethers.js and requests wallet authorization for writes. GPU execution is simulated. The contract, receipts and audit history are real.

## Quick start with Docker

Install Docker with Compose v2, then run in the repository root:

```sh
docker compose up --build
```

Open **http://127.0.0.1:5173**. The first startup installs dependencies, starts Hardhat, deploys the registry and issues six demo allocations. Open **Wallet** and select **Alice** to see her active capacity. Select **Issuer** to create a new allocation. Alice, Bob and Charlie can transfer or redeem their own active allocations. All four accounts have local test ETH.

The web service and both RPC ports bind to loopback. Set `WEB_PORT`, `RPC_PORT` or `SECONDARY_PORT` before startup to change a host port. Use `docker compose down` to stop the services. The in-memory chain starts fresh when its process restarts. To reset the demonstration including its deployment volume, run `docker compose down -v` and start again. Reset only a disposable local environment.

## Native development

Use Node.js 22.12+ (22 or 24) and npm. Stop an existing stack on the same ports before starting another.

```sh
npm ci
npm run dev
```

One command starts a loopback Hardhat node, deploys and seeds its registry, opens a secondary local RPC transport and starts Vite. Open **http://127.0.0.1:5173**. Ctrl+C shuts the processes down. The local deployment manifest appears in `apps/web/public/deployment.json`. Both execution modes use the same ABI and initialization scripts.

![ComputePass local registry overview](docs/overview.png)

## Console

- **Overview** shows real active GPU-hours, allocation status, hardware distribution and recent transactions.
- **My allocations** supports search, status filtering and sorting. Open an allocation to inspect its UUID, owner, metadata and chronological history.
- **Issue allocation**, **Transfer allocation** and **Redeem allocation** request authorization and report transaction progress. Redemption is irreversible.
- **Activity** shows the registry's event history. **Network** checks provider health and compares allocation state at a common block.
- For Sepolia, deploy with an independently funded issuer, configure two provider URLs and connect each participant's own MetaMask account. [Sepolia setup](docs/TESTNET_SETUP.md)

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the complete disposable native environment |
| `npm run dev:web` | Start only Vite for an existing deployment |
| `npm run compile` | Compile Solidity and export its ABI |
| `npm run deploy:local` / `npm run seed` | Initialize a running Hardhat chain and prepare the sample inventory |
| `npm run check:sepolia` | Check two Sepolia RPCs before deployment. Optionally compare balances of all four participants by public address |
| `npm run deploy:sepolia` | Deploy using the private, local issuer configuration |
| `npm run typecheck` / `npm run lint` | Check TypeScript and lint the source |
| `npm test` | Run contract, client and console suites |
| `npm run test:contracts` / `npm run test:client` / `npm run test:web` | Run one suite |
| `npm run test:integration` | Deploy an isolated chain on ports 18545/18546 and execute the local acceptance sequence |
| `npm run test:acceptance` | Execute the demonstration against a running local deployment |
| `npm run verify:asset -- UUID` | Read an allocation independently. Add compare or wait and an inclusion height for finalized two-provider verification |
| `npm run build` | Compile contracts and produce the static site in apps/web/dist |
| `npx playwright install chromium` then `npm run test:e2e` | Start a local stack and test real browser interactions. Use TEST_BASE_URL to run against an existing disposable stack |

For CLI checks against Docker, copy the public deployment manifest from the service and point the CLI to it:

```sh
mkdir -p temp
curl -fsS http://127.0.0.1:5173/deployment.json -o temp/deployment.json
export DEPLOYMENT_FILE="$PWD/temp/deployment.json"
npm run test:acceptance
```

## Repository

| Path | Contents |
|---|---|
| apps/web | React, TypeScript, Vite, CSS, local fonts and component tests |
| packages/contracts | Solidity registry, Hardhat configuration, ABI, deployment and seed scripts, unit tests |
| packages/client | ethers.js RPC client, wallet adapters, independent verification and acceptance tools |
| tests/browser | Playwright scenarios |
| scripts | Native lifecycle and integration orchestration |
| docs | [Requirements](docs/REQUIREMENTS.md), [architecture](docs/ARCHITECTURE.md), [demo](docs/DEMO.md), [testnet setup](docs/TESTNET_SETUP.md) and [validation evidence](docs/VALIDATION.md) |

## Scope and authors

The local transports share one node. The public replication and consensus demonstration requires Sepolia, independent RPC operators and funded, separately controlled test wallets. The console enumerates the registry directly and targets coursework and demonstration-scale inventories. See the validation report for observed results and outstanding public evidence.

Jan Bancerewicz · Krzysztof Kondracki · Kacper Iterman · Jakub Kalinowski

[MIT license](LICENSE)
