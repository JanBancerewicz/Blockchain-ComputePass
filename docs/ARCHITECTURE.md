# Architecture

ComputePass stores the complete allocation on Ethereum. The browser reads the registry directly and reconstructs its history from event logs. A deployment manifest binds the UI to a contract address, chain ID and starting block. The exported ABI is checked against the compiled contract in the test suite. There is no application database.

```mermaid
flowchart LR
  UI[React console] --> Client[ethers registry client]
  Client --> A[Primary RPC]
  Client --> B[Secondary RPC]
  UI --> Wallet[MetaMask]
  Wallet --> Network[Ethereum Sepolia]
  A --> Network
  B --> Network
  Network --> Registry[ComputePass contract]
  Verify[Verification CLI] --> A
  Verify --> B
```

## Allocation lifecycle

A UUID is stored in display order as 16 raw bytes. Removing the hyphens from `550e8400-e29b-41d4-a716-446655440000` gives the hex payload of the Solidity `bytes16`. The client restores hyphens on read. A new allocation starts at version 1. Version zero identifies an unused mapping entry and the nil identifier is rejected.

| Call | Conditions | Result |
|---|---|---|
| issue | Immutable issuer, unused identifier, nonzero recipient, valid metadata | Insert active allocation and append its ID to the enumeration |
| transfer | Active allocation, current owner, matching version, a different nonzero recipient | Update owner and increment version |
| redeem | Active allocation, current owner, matching version | Mark redeemed and increment version while preserving owner |

The issuer cannot revoke or redirect an owner's allocation. There are no callbacks, token approvals, external value transfers or upgrade controls. A revert discards state changes and logs. Redemption consumes the on-chain entitlement. The receipt in the UI represents simulated GPU execution. GPU-hours equal GPU count multiplied by duration in minutes divided by 60.

## Wallets and concurrency

Ethereum validates the transaction signature and account nonce. Solidity checks the recovered caller through `msg.sender`. A valid signature from Charlie cannot grant Charlie authority over Bob's allocation. A copied signed transaction carries the original nonce and hash. Ethereum can include it at most once. The registry also checks the expected version so an old instruction stays invalid if ownership later returns to its original holder.

Competing transactions execute in canonical block order. The first successful state transition invalidates the starting state for the other. Two transactions signed with the same account nonce also compete at the Ethereum layer. The demonstration prepares both signed operations before submitting either.

Local Hardhat exposes four unlocked accounts through loopback RPC. Their roles are issuer, Alice, Bob and Charlie in account-index order. This setup allows reproducible signing in development. On Sepolia, each participant controls a separate wallet. The issuer alone needs signing material for deployment. Browser configuration and the deployment manifest are public data.

## Reads, receipts and finality

For normal reads, the client checks the endpoint's chain ID and tries the next configured endpoint on transport failure. An injected wallet uses its own RPC to submit authorized writes. Change the wallet RPC or use a previously signed envelope through the secondary endpoint for the public outage drill. The application never migrates to another chain to recover connectivity.

A hash identifies a submission. A successful receipt establishes execution in a block. Before finality the canonical block can change. Independent verification queries the finalized heads, selects a height available to both, verifies the block hash and reads the contract at that height. When checking a particular transaction, use its inclusion block as the minimum acceptable height. Two local URLs are transports to the same in-memory Hardhat node. Public evidence requires distinct provider infrastructure. [Ethereum JSON-RPC reference](https://ethereum.org/developers/docs/apis/json-rpc/) · [Proof-of-stake finality](https://ethereum.org/developers/docs/consensus-mechanisms/pos/)

History starts at the manifest's deployment block. The transaction hash and log index identify an individual event. Sorting by block number and log index gives chronological order even when several events share a block. Discovery enumerates on-chain IDs and reads their metadata at a common height. These reads suit a demonstration-sized registry. Larger deployments would benefit from a replaceable event index for navigation.

## Trust assumptions

The registry enforces authorization even if a frontend lies about the current owner. Users must still trust the address in the deployment manifest and review wallet requests. An RPC service can censor or misreport data. Comparison uses independently operated providers on Sepolia. Wallet recovery, lost keys, GPU scheduling, billing and resource enforcement are outside this project's scope.
