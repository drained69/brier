#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

# Anchor invokes `cargo +<solana-toolchain>`. Homebrew's standalone Cargo does
# not support that syntax; prefer the rustup shims when they are installed.
rustup_bin="${CARGO_HOME:-$HOME/.cargo}/bin"
if [[ -x "$rustup_bin/rustup" && -x "$rustup_bin/cargo" ]]; then
  export PATH="$rustup_bin:$PATH"
fi

for tool in anchor cargo solana; do
  if ! command -v "$tool" >/dev/null 2>&1; then
    echo "Missing $tool. Install the program toolchain documented in README.md, or use pnpm test:unit for the evidence layer." >&2
    exit 1
  fi
done

anchor build
cargo build-sbf --manifest-path programs/thesis_desk/Cargo.toml --tools-version v1.57 --arch v0
cp target/idl/thesis_desk.json packages/client/src/idl/
cp target/types/thesis_desk.ts packages/client/src/idl/thesis_desk_types.ts
