#!/usr/bin/env bash
# Keep one desk running: restarts the agent if it ever exits.
#   DESK_INDEX=1 KEEPER=0 MEMO_PORT=8788 AGENT_KEYPAIR=... MEMO_BASE_URL=https://... ./scripts/run-desk.sh
cd "$(dirname "$0")/../agent"
while true; do
  npx tsx src/main.ts
  echo "[run-desk] agent exited ($?); restarting in 5s"
  sleep 5
done
