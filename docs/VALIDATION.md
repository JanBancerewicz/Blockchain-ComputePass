# Verification report

**2 December 2026.** A clean export of the local implementation was installed from the lockfile. The native application and the Docker Compose deployment were exercised separately. No funded Sepolia deployment or public acceptance result is available.

## Executed checks

| Procedure | Result | Observation |
|---|---|---|
| npm ci, compile, typecheck, lint, build | PASS | Clean install, successful Solidity compilation and ABI comparison, web type checks, ESLint and static production bundle |
| Contract and deployment tests | PASS | 23 tests, including access control, nonexistent IDs, immutable redemption, stale versions, ABI parity and repeatable seeding |
| Client and authorization tests | PASS | 14 tests, including pre-deployment participant checks, cross-provider block and balance comparison, a contradictory finalized hash, a silent RPC timeout, failover, wrong network, development-account restrictions and separately signed competing transfers |
| Frontend component tests | PASS | 6 tests covering capacity, filtering, sorting, status, redemption receipts and allocation table fields |
| Isolated local integration and acceptance | PASS | All 14 development scenarios completed on a fresh Hardhat chain. Individual results are recorded below |
| Playwright, native | PASS | 5 scenarios passed against a native local chain and Vite server, including live issuance preview and named recipient selection |
| Playwright, Docker | PASS | Same 5 scenarios passed against the Compose stack with a deployed contract |
| Docker startup | PASS | Chain and web health checks passed. The one-shot initializer exited 0 after deployment and seeding |
| Presentation CLI rehearsal | PASS | A disposable encrypted wallet authorized single and competing transfers. Submitted unsigned, signed, duplicate and conflicting candidates. Independent comparison succeeded. A non-owner signed a reverted transaction with a mined rejection receipt |
| Visual and responsive review | PASS | Inspected overview, inventory, details, issuance, history, diagnostics, About, wallets and confirmation dialogs at widths of 1440, 1280, 768 and 390 CSS pixels. No horizontal overflow or unexpected console errors appeared in the final view sweep. Delayed and failed manifest requests exercised loading and recovery. Paused mining on a disposable chain verified pending feedback before block inclusion. The README shows the seeded desktop registry |
| Real MetaMask extension on local Hardhat | PASS | Chromium loaded the official MetaMask 12.20.1 release in a disposable profile. The console rejected chain 1, connected on chain 31337 and reported a user-canceled signature. The secondary RPC still showed ACTIVE at version 1. After approval, both local transports returned REDEEMED at version 2 with the same owner. |
| Sepolia RPC connectivity | PASS | PublicNode and Tenderly both returned chain ID 11155111 and finalized block 12253198 with hash `0xc603308a9567e49c0f62564117b43bd7e36ccbefa6c148758891176449c522de`. This was a network read without a deployed ComputePass contract. |
| User-controlled Sepolia sessions | BLOCKED | Independently controlled funded test wallets and a public registry deployment are still required. |
| GitHub-hosted CI run | NOT RUN | The workflow is committed for the next authorized push. Its build and test commands were run locally |

The local MetaMask redemption used UUID `a90fa4d7-b209-4425-a7f1-1e36b98811ee`. The secondary RPC returned a successful receipt in block 15 for `0x36676596934781a0f6fd361badc930a846aead112aaf946dbad3cff4ca4f4ab3`. Its sender matched the preserved owner, `0x1F1eF27493eBCDaD7427536bB584c42257CF5BC5`.

## Requirement traceability

The [local evidence file](evidence/local-acceptance.json) contains the UUIDs, addresses, hashes, versions and block observations emitted by the clean acceptance run. The records refer to a disposable chain. Re-running the tests produces fresh identifiers. Follow the [demo guide](DEMO.md) for the corresponding public procedures and the [academic specification](REQUIREMENTS.md) for pass and fail criteria.

| Requirement | Test | Implementation and executed verification | Local | Sepolia |
|---|---|---|---|---|
| R1 | T1 | Registry issue and getAsset. New UUID belonged to Alice at active version 1 | PASS | BLOCKED |
| R2 | T2 | Direct getAsset lookup returned Alice's full address | PASS | BLOCKED |
| R3 | T3 | Owner-authorized transfer. Bob held the active allocation at version 2 | PASS | BLOCKED |
| R4 | T4 | Charlie's transfer failed contract preflight with OwnerOnly. Read-back retained Bob and version 2 | PASS | BLOCKED |
| R5 | T5 | Bob redeemed it. Read-back retained Bob and reported REDEEMED at version 3 | PASS | BLOCKED |
| R6 | T6 | Both subsequent operations reverted AlreadyRedeemed. Read-back after each preserved state | PASS | BLOCKED |
| R7 | T7 | Ethereum rejected unsigned data, and the registry rejected a transaction signed by another wallet. Alice's signature transferred A2. Disposable keys were generated by the local harness. Independent human custody must be shown on Sepolia | PASS | BLOCKED |
| R8 | T8 | Re-broadcast the identical signed bytes. Verified the original receipt and exactly one transfer event | PASS | BLOCKED |
| R9 | T9 | Event reconstruction yielded four ordered operations with distinct hash/log-index pairs. Charlie remained owner after redemption | PASS | BLOCKED |
| R10 | T10 | A separate CLI process queried A3 through the second transport and confirmed Charlie and REDEEMED | PASS | BLOCKED |
| R11 | T11 | Two RPC transports agreed on A4 at a common block on the same local node | PASS | BLOCKED |
| R12 | T12 | A connection attempt to the unavailable primary failed. A new secondary-routed transfer succeeded. Restored primary confirmed Charlie and ACTIVE | PASS | BLOCKED |
| R13 | T13 | Prepared both signed candidates before dispatch. One receipt and one transfer event identified the sole winner | PASS | BLOCKED |
| R14 | T14 | Both transports agreed on A5 and the common block hash after T13 using Hardhat's finalized tag | PASS | BLOCKED |

Local PASS in the last four rows describes a development exercise. Public acceptance requires independently operated Sepolia providers and protocol finality. The read-only preflight requires no issuer key. It independently confirmed Sepolia block 12255553 (hash `0x1e1439d0d3cee9e136b7a4ab2fed5d4df144436c8e6758f0a55f9c0da75db7c1`). Chromium also read chain ID 11155111 from both endpoints from the local console's origin. Participant addresses and a funded issuer were unavailable, so public participant balances, registry deployment and allocation-state evidence remain outstanding. Grade 5.0 remains unverified.

## Security review

Contract tests exercised the terminal status, explicit existence, unique issuance, issuer and owner checks, version checks and event preservation. The negative CLI rehearsal verified that a reverting transaction can still have a mined receipt. The client checks chain identity before submission, restricts local signers to loopback, rejects standard development addresses on Sepolia and never automatically signs a replacement after ambiguous submission. Static frontend configuration contains no signing secrets. Docker uses a file allowlist, runs its services as the node user and publishes development ports on loopback.

The npm audit of production dependencies reported zero known advisories. The full audit reported 9 low and 2 moderate findings in development tooling, with zero high or critical findings. A fresh audit can differ as advisories change. The security review covers this code and tested behavior. It is an engineering review, without an external smart-contract audit.
