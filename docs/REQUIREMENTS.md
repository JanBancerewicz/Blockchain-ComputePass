# Academic requirements and acceptance scenarios

ComputePass follows Path B on Ethereum Sepolia. Each test below inherits the grade of its section. The [validation matrix](VALIDATION.md) maps each requirement to implementation and evidence. The [demonstration guide](DEMO.md) gives the procedure.

### General academic requirements

- Source code must be stored in a Git repository.
- The repository must include project startup instructions.
- The complete system must be operational during the presentation.
- At least three independent users must be available: Alice, Bob, and Charlie.
- Tests must start from a clean state or an isolated test namespace.
- The current asset state must be observable without modifying application code.
- Every tested operation must expose a clear `SUCCESS`, `REJECTED`, or `FAILED` result.
- The interface can be web-based, desktop-based, mobile-based, CLI-based, or API-based.
- Interface aesthetics do not affect the academic grade.
- Every requirement is evaluated as PASS or FAIL.
- There is no partial credit within an individual requirement.
- Public blockchain implementations must use a testnet.
- Blockchain usage itself does not award additional points.
- The team must be able to explain which requirements are implemented by its own code and which are provided by blockchain infrastructure.

### Grade 3.0 — Fundamental asset management

#### R1 — Asset creation

The system must create an asset with a unique identifier, assign it to a specified user, and set its status to ACTIVE.

#### T1

Create asset A1 for Alice.

Read its identifier, owner, and status.

PASS: A1 exists, belongs to Alice, and has status ACTIVE.

FAIL: Any of these conditions is not satisfied.

#### R2 — Ownership query

The system must unambiguously identify the current owner of any existing asset.

#### T2

Provide the identifier of A1 and query its owner.

PASS: The system identifies Alice unambiguously.

FAIL: The result is incorrect or ambiguous.

#### R3 — Ownership transfer

The current owner must be able to transfer an asset to another user. After the transfer, the recipient must be its sole current owner.

#### T3

Alice transfers A1 to Bob.

Read the resulting asset state.

PASS: The transfer succeeds, Bob is the sole owner, and the asset remains ACTIVE.

FAIL: Any of these conditions is not satisfied.

#### R4 — Unauthorized transfer rejection

The system must reject a transfer initiated by a user who is not the current owner. A rejected operation must not change ownership.

#### T4

Charlie attempts to transfer A1 to himself.

Read the resulting asset state.

PASS: The operation is rejected, A1 remains owned by Bob, and its status remains ACTIVE.

FAIL: Any of these conditions is not satisfied.

#### R5 — Asset redemption

The current owner must be able to redeem an asset. Redemption changes its status to REDEEMED while preserving ownership information.

#### T5

Bob redeems A1.

Read the resulting asset state.

PASS: The operation succeeds, Bob remains the owner, and the status becomes REDEEMED.

FAIL: Any of these conditions is not satisfied.

#### R6 — Redemption finality

The system must reject subsequent redemption and transfer operations for an asset whose status is REDEEMED. Its owner and status must remain unchanged.

#### T6

Bob attempts to redeem A1 again.

Then Bob attempts to transfer A1 to Charlie.

Read the asset state after each attempt.

PASS: Both operations are rejected, Bob remains the owner, and the asset remains REDEEMED.

FAIL: Any of these conditions is not satisfied.

### Grade 3.5 — Cryptographic authorization and replay protection

#### R7 — Cryptographic authorization

The right to transfer an asset must derive from possession of the current owner's private key.

The system must accept properly authorized operations and reject operations without valid owner authorization.

A user's private key must not be stored in a central application database or be known to the system administrator.

#### T7

Create A2 for Alice.

Demonstrate where Alice's private key is stored on the user side and explain how transaction signatures are verified.

Perform the following attempts:

1. Submit an attempted transfer of A2 to Bob without Alice's signature.
2. Submit an attempted transfer authorized by another user's key.
3. Check A2's state after each unauthorized attempt.
4. Submit a correctly authorized transfer signed by Alice.
5. Preserve the exact operation and authorization for T8.

PASS:

- Alice's private key is controlled by Alice.
- The key is outside the central application database and administrator access.
- Both unauthorized attempts are rejected.
- Both leave A2 owned by Alice.
- The valid transfer succeeds.
- Bob becomes the owner.

FAIL: Any of these conditions is not satisfied.

Demonstrate Ethereum transaction signature verification and smart contract ownership enforcement as separate security properties.

Do not substitute a simple frontend identity check for cryptographic authorization.

#### R8 — Replay protection

The exact same operation with the exact same authorization must be capable of being executed successfully only once.

Repeated submission must be rejected.

#### T8

Resubmit the exact operation and authorization preserved from T7.

Do not create a new signature or a replacement operation.

PASS:

- The repeated operation is rejected or recognized as already processed by the underlying blockchain mechanism.
- No additional successful transfer is created.
- A2 remains owned by Bob.

FAIL: Any of these conditions is not satisfied.

Record transaction hashes, nonce information, receipts, and resulting state where applicable.

If an RPC endpoint returns the existing transaction hash for a duplicate broadcast, verify that it does not represent a second execution and clearly report that the operation was already processed.

Ensure the demonstration makes rejection of duplicate execution unambiguous.

### Grade 4.0 — Auditability and independent verification

#### R9 — Complete operation history

The system must preserve the complete chronological history of ISSUE, TRANSFER, and REDEEM operations for every asset.

Each history entry must include:

- Operation type.
- Asset identifier.
- Sender or previous owner, where applicable.
- Recipient, where applicable.
- Unique operation identifier.

#### T9

Create A3 for Alice.

Transfer A3 from Alice to Bob.

Transfer A3 from Bob to Charlie.

Redeem A3 as Charlie.

Display A3's history.

PASS:

- Exactly the four expected successful operations appear in the correct chronological order.
- Every history entry contains all required fields.
- The final owner is Charlie.
- The final status is REDEEMED.

FAIL: Any of these conditions is not satisfied.

Blockchain transaction hash combined with log index may be used as a unique operation identifier.

Account for multiple events within a transaction.

#### R10 — Independent state verification

The current owner and status must be independently verifiable without using the main application interface.

Acceptable methods include an independent blockchain RPC query, blockchain explorer, or independent verification of signed history.

A second API reading the same table in the same centralized database is not sufficient.

#### T10

Record the state of A3 shown by the main application.

Close the main frontend.

Independently verify A3's ownership and status using a separate verification method.

PASS:

- The independent method confirms Charlie as the owner.
- The independent method confirms REDEEMED status.
- The independent method does not depend on the main frontend or a centralized application database.

FAIL: Any of these conditions is not satisfied.

### Grade 4.5 — Replication and fault tolerance

#### R11 — Replicated authoritative state

The authoritative asset state must be replicated and must not exist solely in a central database.

For Path B, the public blockchain must be the authoritative source of ownership.

Any local application state may only be used as a cache, index, or auxiliary view.

#### T11

Create A4 for Alice on the public blockchain.

Transfer A4 from Alice to Bob.

Read the smart contract state using at least two independent sources.

For example:

- RPC provider A.
- RPC provider B.
- An independent blockchain explorer where appropriate.

PASS:

- All independent sources identify Bob as the owner.
- All independent sources identify the status as ACTIVE.
- The state is obtained from the public blockchain rather than a local application database.

FAIL: Any of these conditions is not satisfied.

#### R12 — Single component failure tolerance

Failure of a single infrastructure component must not stop the entire system.

The remaining system must be capable of executing a new valid operation.

For Path B, an unavailable RPC endpoint or infrastructure provider must not prevent the application from using an independent endpoint and accessing the same canonical blockchain state.

#### T12

Disable or disconnect the application's primary RPC endpoint.

While it is unavailable, transfer A4 from Bob to Charlie through an independent secondary RPC endpoint.

Confirm the resulting state using an independent source.

PASS:

- The new valid operation succeeds despite primary RPC unavailability.
- The final owner is Charlie.
- The final status is ACTIVE.
- The application continues operating through an independent endpoint.
- An independent source confirms the canonical state.

FAIL: Any of these conditions is not satisfied.

Also demonstrate restoration of the primary endpoint where practical.

Do not simulate failure merely by changing a visual indicator.

Actually make the configured primary endpoint unavailable to the relevant application execution path.

### Grade 5.0 — Conflict resolution and canonical convergence

#### R13 — Deterministic conflict resolution

The system must deterministically resolve conflicting operations referring to the same initial asset state.

Two properly authorized but mutually incompatible operations must not both become part of the canonical state.

The conflict must be resolved automatically, without human or administrator intervention.

#### T13

Create A5 for Alice.

Before submitting either operation, prepare two properly authorized operations referring to the same initial state:

- Transaction T1: transfer A5 from Alice to Bob.
- Transaction T2: transfer A5 from Alice to Charlie.

Each transaction must be individually valid when considered against the initial state.

Submit the competing transactions through two independent RPC endpoints.

The operations may use the same Ethereum account nonce or another mechanism preventing both from becoming successful.

PASS:

- Exactly one conflicting operation becomes a successful part of the canonical asset state.
- The other operation is rejected, replaced, or remains invalid.
- There is exactly one final owner.
- The result is determined automatically.
- No administrator manually selects the winning transaction.

FAIL: Any of these conditions is not satisfied.

Do not implement this test by simply creating the second transaction after the first has completed.

Both competing operations must be prepared and authorized before either is submitted.

Record both transaction hashes and relevant nonce or asset-version information.

#### R14 — Canonical convergence

After independent parts of the system have observed or processed competing operations, the system must converge to a single canonical state.

Temporary unavailability or temporary non-final state differences are acceptable.

Permanent split-brain and manual conflict resolution are not acceptable.

For Path B, the consensus and finality mechanisms of the public blockchain may provide convergence.

#### T14

Reuse the conflicting operations prepared and submitted in T13.

Artificial partitioning of the public blockchain network is not required for Path B.

Wait until the relevant blockchain state has finalized.

Read the canonical asset state and finalized block identifier through at least two independent sources.

Use a common finalized block to compare state where necessary.

PASS:

- All independent sources identify the same final owner of A5.
- The owner is either Bob or Charlie.
- The canonical state is unambiguous.
- The finalized block identity is independently verified.
- No manual intervention is required to resolve the conflict.

FAIL: Any of these conditions is not satisfied.

Do not treat an arbitrary number of confirmations as proof of protocol finality without documenting and verifying the distinction.

### Grading criteria

| Requirements passed | Grade |
|---|---|
| Not all R1–R6 | 2.0 |
| R1–R6 | 3.0 |
| R1–R8 | 3.5 |
| R1–R10 | 4.0 |
| R1–R12 | 4.5 |
| R1–R14 | 5.0 |

A higher-level requirement does not compensate for a failed lower-level requirement.

Grade 5.0 requires all fourteen scenarios to pass, including the public blockchain checks.

