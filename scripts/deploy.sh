#!/usr/bin/env bash
# Resumable program deploy. Re-run on failure: the buffer keypair is kept, so
# already-written chunks are reused instead of paying rent for a new buffer.
#
#   RPC_URL=https://<your-rpc> CLUSTER=mainnet-beta ./scripts/deploy.sh
#   UPGRADE_AUTHORITY=<squads-vault-pubkey> ...  (hand upgrades to a multisig after deploy)
set -euo pipefail
cd "$(dirname "$0")/.."
[ -x "$HOME/.cargo/bin/cargo" ] && export PATH="$HOME/.cargo/bin:$PATH"

: "${RPC_URL:?set RPC_URL (public RPCs rate-limit deploys; use a dedicated one)}"
CLUSTER="${CLUSTER:-devnet}"
PRIORITY="${PRIORITY_MICROLAMPORTS:-50000}"
# Clusters reject deploying SBPF v0-v2 since SIMD-0500, so deploy a v3 build.
# (target/deploy/thesis_desk.so stays v0 because LiteSVM tests load it.)
SO=target/deploy-v3/thesis_desk.so
PROGRAM_KP=target/deploy/thesis_desk-keypair.json
BUFFER_KP=".deploy/buffer-${CLUSTER}.json"
mkdir -p .deploy

pnpm build:program >/dev/null
cargo build-sbf --manifest-path programs/thesis_desk/Cargo.toml --tools-version v1.57 --arch v3 \
  --sbf-out-dir target/deploy-v3 >/dev/null 2>&1
rm -f target/deploy-v3/thesis_desk-keypair.json   # always deploy to the original program id
echo "program: $(solana address -k "$PROGRAM_KP")  size: $(wc -c <"$SO") bytes  sha256: $(shasum -a 256 "$SO" | cut -c1-16)"
echo "payer:   $(solana address)  balance: $(solana balance -u "$RPC_URL")"

[ -f "$BUFFER_KP" ] || solana-keygen new --no-bip39-passphrase -s -o "$BUFFER_KP" >/dev/null
for i in 1 2 3 4 5; do
  if solana program write-buffer "$SO" --buffer "$BUFFER_KP" -u "$RPC_URL" --use-rpc \
       --with-compute-unit-price "$PRIORITY" --max-sign-attempts 100; then break; fi
  echo "write-buffer attempt $i failed; retrying in 10s"; sleep 10
done

solana program deploy -u "$RPC_URL" --buffer "$BUFFER_KP" --program-id "$PROGRAM_KP" \
  --use-rpc --with-compute-unit-price "$PRIORITY" --max-sign-attempts 100
rm -f "$BUFFER_KP"

if [ -n "${UPGRADE_AUTHORITY:-}" ]; then
  solana program set-upgrade-authority "$(solana address -k "$PROGRAM_KP")" -u "$RPC_URL" \
    --new-upgrade-authority "$UPGRADE_AUTHORITY" --skip-new-upgrade-authority-signer-check
fi
solana program show "$(solana address -k "$PROGRAM_KP")" -u "$RPC_URL"
