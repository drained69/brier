#!/usr/bin/env bash
# Railway entrypoint for one desk. Secrets come from service variables:
#   AGENT_KEYPAIR_JSON  the desk key as a JSON byte array (written to a private temp file)
#   DESK_INDEX, KEEPER, LLM_*, RPC_URL, API keys ... as in agent/.env.example
set -euo pipefail
umask 077
if [ -n "${AGENT_KEYPAIR_JSON:-}" ]; then
  mkdir -p /tmp/keys
  printf '%s' "$AGENT_KEYPAIR_JSON" > /tmp/keys/agent.json
  export AGENT_KEYPAIR=/tmp/keys/agent.json
  unset AGENT_KEYPAIR_JSON
fi
export MEMO_PORT="${PORT:-8787}"
export MEMO_DIR="${MEMO_DIR:-/data/memos}"
mkdir -p "$MEMO_DIR"
# Seed memos written before the move to Railway (never overwrites).
SEED="$(dirname "$0")/../memo-seed/desk${DESK_INDEX:-0}"
[ -d "$SEED" ] && cp -Rn "$SEED/." "$MEMO_DIR/" || true
if [ -z "${MEMO_BASE_URL:-}" ] && [ -n "${RAILWAY_PUBLIC_DOMAIN:-}" ]; then
  export MEMO_BASE_URL="https://${RAILWAY_PUBLIC_DOMAIN}"
fi
exec node --import tsx src/main.ts
