#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
source_dir=$(realpath "$1")
revision=$(git -C "$source_dir" rev-parse HEAD)
package=$(mktemp -d)
trap 'rm -rf "$package"' EXIT
export CARGO_TARGET_DIR="$package/target"
(
  cd "$source_dir"
  cargo build --locked --release -p casual-calc-wasm --target wasm32-unknown-unknown
  wasm-bindgen "$CARGO_TARGET_DIR/wasm32-unknown-unknown/release/casual_calc_wasm.wasm" \
    --target web --out-dir "$package"
  cp LICENSE sdk/packages/engine/{package.json,README.md} "$package/"
)
vendor="$PWD/vendor"
cd "$package"
npm version "$(node -p 'require("./package.json").version')-${revision:0:7}" --no-git-tag-version
npm pack --pack-destination "$vendor"
