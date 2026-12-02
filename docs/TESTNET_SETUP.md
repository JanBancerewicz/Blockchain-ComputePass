# Ethereum Sepolia

Use chain ID **11155111**. Prepare one issuer and three independently controlled participant wallets. Each participant needs Sepolia ETH for gas on their outgoing transactions, including intentionally reverted transactions. Enable test networks in MetaMask, select Sepolia, copy each public address and request test ETH from a Sepolia faucet listed on the [Ethereum networks page](https://ethereum.org/developers/docs/networks/). Check balances in the wallet before the presentation.

Obtain HTTPS JSON-RPC URLs from two independently operated providers that serve Sepolia, including historical contract reads, logs and the finalized block tag. Secret API tokens belong only on the issuer's or participant's machine. The browser needs two browser-safe endpoints, such as origin-restricted project URLs. Every VITE-prefixed value is visible to visitors.

Two public endpoints answered the chain ID and finalized-block checks during verification. They were `https://ethereum-sepolia-rpc.publicnode.com` and `https://sepolia.gateway.tenderly.co`. Recheck availability, browser access and provider limits before presenting. The [validation report](VALIDATION.md) records the observed block.

## Check the network before deploying

From the repository root, run `npm ci` and `npm run check:sepolia`. The command runs without a manifest, wallet or private key. By default it checks the two public endpoints above. To check your own providers, export both `RPC_PRIMARY` and `RPC_SECONDARY` in the same shell. The command checks the chain ID and compares the block hash at the lower of the two finalized heights.

Once all four participants have public addresses, check their balances on both providers at that same height:

```sh
npm run check:sepolia -- "$ISSUER" "$ALICE" "$BOB" "$CHARLIE"
```

The check exits with an error for a zero balance, duplicate participant, standard Hardhat account or disagreement between providers. A positive balance confirms receipt of test ETH. Review gas estimates before deploying and before the multi-transaction demonstration.

## Deploy and open the console

1. Run `npm ci`. Create a local root `.env` from `.env.example`. Set `SEPOLIA_RPC_URL` to the deployment endpoint and `SEPOLIA_DEPLOYER_KEY` to the issuer's test-wallet key. Limit access to the file with `chmod 600 .env`. Keep participant keys on their respective devices.
2. Run the following in the repository root. The command records the deployment receipt and exports the address automatically.

   ```sh
   DEPLOYMENT_FILE=apps/web/public/sepolia/deployment.json npm run deploy:sepolia
   ```

3. Confirm the chain ID and contract creation hash in the generated manifest. Open the hash on the [Sepolia explorer](https://sepolia.etherscan.io/). Distribute the public manifest to the participants.
4. In the shell running the web app, set these public configuration values and substitute the two real URLs.

   ```sh
   export VITE_CHAIN_ID=11155111
   export VITE_DEPLOYMENT_PATH=/sepolia/deployment.json
   export VITE_RPC_PRIMARY='https://PRIMARY-BROWSER-ENDPOINT'
   export VITE_RPC_SECONDARY='https://SECONDARY-BROWSER-ENDPOINT'
   npm run dev:web
   ```

   Open the Vite URL and use **Network** to inspect both endpoints and the registry address. Open **Wallet → Connect MetaMask**. Connect the issuer to issue rights, and each user on their own device to transfer or redeem. For static hosting, set the same variables when running `npm run build` and serve `apps/web/dist`. A public presentation uses HTTPS.
5. On each machine running verification or signing scripts, export the following values in the shell. Keep provider URLs with credentials private.

   ```sh
   export CHAIN_ID=11155111
   export DEPLOYMENT_FILE=apps/web/public/sepolia/deployment.json
   export RPC_PRIMARY='https://PRIMARY-ENDPOINT'
   export RPC_SECONDARY='https://SECONDARY-ENDPOINT'
   npm run verify:asset -- "$UUID" wait "$INCLUSION_BLOCK"
   ```

## Independently signed demonstration transactions

The normal console uses MetaMask. For the exact-byte replay and concurrent nonce demonstration, each signing participant uses a locally controlled encrypted Ethereum JSON keystore, plus a password file with owner-only permissions. An Ethereum keystore can be created on the participant's device using `cast wallet new /private/directory` from Foundry. Use that account's public address for issuance and fund it with Sepolia ETH. Any MetaMask account used to operate that same allocation must represent the intended owner. The issuer never needs Alice's, Bob's or Charlie's keystore or password.

Set `WALLET_KEYSTORE` and `WALLET_PASSWORD_FILE` to absolute paths **outside the repository**, on the participant's device. The authorization command reads the files locally and creates a signed transfer envelope at a new path. Anyone holding that envelope can broadcast the precise enclosed operation. Keep envelopes in a private location and use fresh filenames for new authorizations. The submission and verification tools only require the envelope or UUID. See the [demonstration guide](DEMO.md).

If submission times out after a hash is known, inspect the hash on both providers and the explorer. Re-broadcast only the existing signed envelope when appropriate. For a wrong-chain error, verify the manifest and wallet and correct the endpoint configuration. For rate limits, wait or use a provider plan supporting the necessary log ranges. If providers disagree about finality, report the discrepancy and repeat verification after both have finalized the inclusion block. Do not equate elapsed time or a confirmation count with consensus finality.
