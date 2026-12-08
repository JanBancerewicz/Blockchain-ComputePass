# Demonstration

## Prepare

For an automated rehearsal run `npm ci && npm run test:integration`. The runner creates a transient chain, deploys and seeds the registry, funds three fresh signing wallets and executes all fourteen scenarios. Each result includes its identifier and observed state. The local T11–T14 exercises cover transport and application behavior. Public replication and consensus evidence must come from Sepolia.

For the interactive local presentation run `npm run dev`, open the console and choose the issuer, Alice, Bob or Charlie in **Wallet**. For a public presentation follow [Sepolia setup](TESTNET_SETUP.md) on the issuer and participants' machines. Record Alice's, Bob's and Charlie's public addresses. Use fresh UUIDs for A1–A5. Issue from the issuer's screen, select the intended recipient, confirm issuance and copy the UUID from the resulting details. Existing public history remains verifiable.

The evidence sheet should identify network, contract, UUID, signer, intended recipient, transaction hash, receipt status, block number, owner and asset version. For independent verification also save the operators' names, common finalized height and hash. Record a wallet rejection, a contract revert and an RPC outage separately. A submitted hash alone does not establish successful execution.

## Presentation sequence

| Test | Starting point and presenter action | Required observation |
|---|---|---|
| T1 | Issuer creates A1 for Alice with one A100 and 240 minutes. | A new UUID appears, owner is Alice, status is ACTIVE, version is 1. |
| T2 | Observer opens A1 by its saved UUID in the console or runs the independent read below. | The full address equals Alice's address. |
| T3 | Alice opens A1, chooses Transfer, enters Bob and confirms. | Successful receipt, Bob is the only owner, A1 is ACTIVE at version 2. |
| T4 | Charlie runs the negative transfer command below for A1, naming himself. | OwnerOnly rejection, owner Bob and active version 2 remain after an independent read. |
| T5 | Bob redeems A1 and confirms the irreversible operation. | Receipt succeeds, owner Bob, REDEEMED at version 3. The displayed job receipt describes simulated execution. |
| T6 | Bob runs negative redeem on A1, reads state, then negative transfer to Charlie and reads again. | Both reject with AlreadyRedeemed. Both reads show Bob, REDEEMED, version 3. |
| T7 | Issuer creates A2 for Alice. Alice shows where her wallet is controlled, prepares one signed transfer to Bob, submits its unsigned form, and checks state. Charlie tries a signed negative transfer to Bob. Check state again. Alice submits her preserved valid envelope. | Both invalid attempts leave Alice as owner. Alice's signed transfer succeeds once and Bob becomes owner. Record its nonce, hash and receipt. |
| T8 | Broadcast Alice's unchanged A2 envelope again through the secondary RPC. | Same hash and receipt, one successful transfer in history and Bob as owner. An already-known response is acceptable if evidence shows exactly one execution. |
| T9 | Issuer creates A3 for Alice. Alice transfers to Bob, Bob transfers to Charlie, Charlie redeems. Open A3 details. | Exactly ISSUE, TRANSFER, TRANSFER, REDEEM in order, with the expected participants, transaction identifiers and log indexes. Charlie holds the redeemed allocation. |
| T10 | Record the A3 screen, close the console and query A3 through the independent CLI. | Charlie and REDEEMED match the recorded UI state. |
| T11 | On Sepolia, issue A4 to Alice and transfer it to Bob. Compare it through two operators at or after inclusion. | Both agree on Bob, ACTIVE and the same finalized block hash. |
| T12 | Bob prepares the transfer of A4 to Charlie. Disable the application's primary transport and submit via the secondary as below. Restore primary and independently verify. | A new transaction succeeds while primary is unavailable. Restored source reports Charlie and ACTIVE. |
| T13 | Issue A5 to Alice. Alice prepares one conflicting pair for Bob and Charlie before submitting either. Send to both operators with the conflict command. | Both candidates share a nonce and version. Exactly one successful receipt and one transfer event determine one owner, Bob or Charlie. Record both hashes. |
| T14 | Reuse A5, the two operators and T13's inclusion height. Run finality verification. | Both sources return the same canonical hash and owner at a common finalized height at least as high as inclusion. No party manually selects a winner. |

## Console-only presentation

Every scenario can be shown in the web console without a terminal.

- **User-held keys.** In **Wallet**, open each participant's encrypted JSON keystore and enter its password. The key is decrypted only in that browser tab. **Where this key is stored** shows the file, the protection and the absence of a server copy. On the local chain a newly opened keystore account receives test ETH for gas.
- **Rejections (T4, T6, T7).** On an allocation page, a non-owner or the owner of a redeemed allocation can choose **Attempt transfer** or **Attempt redemption**. The console submits a real signed transaction with a fixed gas limit. The result shows the decoded contract error, the reverted receipt and the unchanged state before and after.
- **Demonstration lab.** This page provides:
  - **Independent ownership read** (T2, T10). It reads one source directly at its latest block.
  - **Offline signature, replay and conflict** (T7, T8, T13). It signs in the tab and shows the signature and the recovered signer. From there you can submit the unsigned form, submit through Primary or Secondary, replay the same bytes, send a competing pair to both operators, and download or load the envelope.
- **Network** (T11, T12, T14). **Take Primary offline** simulates a primary RPC outage until you restore it. **Independent verification** accepts a pasted UUID and an inclusion height.
- **Standalone verifier** (T10). Close the console tab and open `tools/verifier.html` directly from disk. It shares no code with the console. It sends a raw `eth_call` to `getAsset` on one or two RPC sources, decodes the result itself and reports whether the sources agree.

## Commands during the public demonstration

Run these in the repository root. Substitute recorded UUIDs, checksummed participant addresses and observed block numbers for shell variables. Each negative attempt and signing step runs on the named user's machine with their own keystore. The local acceptance runner performs equivalent negative checks with disposable test signers.

```sh
# T2, T4–T7 and T10: an independent current-state read
npm run verify:asset -- "$A1" secondary

# T4: Charlie's wallet. T6: Bob's wallet. T7: Charlie's wallet.
node packages/client/bin/reject.js transfer "$A1" "$CHARLIE"
node packages/client/bin/reject.js redeem "$A1"
node packages/client/bin/reject.js transfer "$A1" "$CHARLIE"
node packages/client/bin/reject.js transfer "$A2" "$BOB"

# T7/T8: on Alice's device, run authorize once. Run unsigned before the valid submission.
mkdir -p temp
node packages/client/bin/authorize.js temp/a2.json "$A2" 1 "$BOB"
node packages/client/bin/submit.js temp/a2.json unsigned
node packages/client/bin/submit.js temp/a2.json primary
node packages/client/bin/submit.js temp/a2.json secondary

# T10/T11
npm run verify:asset -- "$A3" secondary
npm run verify:asset -- "$A4" wait "$A4_INCLUSION_BLOCK"

# T12: on Bob's machine with the primary temporarily unreachable for this process.
RPC_PRIMARY=http://127.0.0.1:1 node packages/client/bin/authorize.js temp/a4.json "$A4" 2 "$CHARLIE"
RPC_PRIMARY=http://127.0.0.1:1 node packages/client/bin/submit.js temp/a4.json secondary
npm run verify:asset -- "$A4" primary

# T13/T14: on Alice's machine. Submit the pair once, then wait for the successful receipt's height.
node packages/client/bin/authorize.js temp/a5.json "$A5" 1 "$BOB" "$CHARLIE"
node packages/client/bin/submit.js temp/a5.json conflict
npm run verify:asset -- "$A5" wait "$WINNING_BLOCK"
```

The deliberately unavailable primary in T12 must be unreachable from the machine running the demonstration. Show that both real endpoints work first. For a visible console outage, restart the web console with the same unreachable VITE_RPC_PRIMARY and the original healthy secondary. **Network → Check health** should show primary unavailable. Restore the original configuration after the drill. Independent verification in compare/wait mode requires both endpoints.
