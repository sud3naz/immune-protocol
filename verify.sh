#!/bin/sh
set -eu
cd "$(dirname "$0")"
cargo fmt --all -- --check
# Keep the hazmat-address SDK feature out of the V3–V6 and V12–V13 binaries.
cargo build --locked --workspace --exclude immune-v7 --exclude immune-v8 --exclude immune-v9 --exclude immune-v10 --exclude immune-v11 --target wasm32v1-none --release >build.log 2>&1
cargo build --locked -p immune-v7 -p immune-v8 -p immune-v9 -p immune-v10 -p immune-v11 --target wasm32v1-none --release >>build.log 2>&1
dir=${CARGO_TARGET_DIR:-target}
for name in immune_pilot immune_rewards immune_shadow immune_proof immune_v7 immune_v8 immune_v11; do cmp "$dir/wasm32v1-none/release/$name.wasm" "$name.wasm"; done
stellar contract optimize --wasm "$dir/wasm32v1-none/release/immune_v9.wasm" --wasm-out "$dir/immune_v9.opt.wasm"
cmp "$dir/immune_v9.opt.wasm" immune_v9.wasm
stellar contract optimize --wasm "$dir/wasm32v1-none/release/immune_v10.wasm" --wasm-out "$dir/immune_v10.opt.wasm"
cmp "$dir/immune_v10.opt.wasm" immune_v10.wasm
stellar contract optimize --wasm "$dir/wasm32v1-none/release/immune_v12.wasm" --wasm-out "$dir/immune_v12.opt.wasm"
cmp "$dir/immune_v12.opt.wasm" immune_v12.wasm
stellar contract optimize --wasm "$dir/wasm32v1-none/release/immune_v13.wasm" --wasm-out "$dir/immune_v13.opt.wasm"
cmp "$dir/immune_v13.opt.wasm" immune_v13.wasm
cargo test --locked -p immune-v12 >test.log 2>&1 || { tail -50 test.log;exit 1; }
cargo test --locked -p immune-v13 >>test.log 2>&1 || { tail -50 test.log;exit 1; }
cargo test --workspace --locked --exclude immune-v12 --exclude immune-v13 >>test.log 2>&1 || { tail -50 test.log;exit 1; }
grep 'test result' test.log
cargo clippy --all-targets --workspace --locked -- -D warnings
cargo build --locked --profile test --example replay -p immune-rewards
bin="$dir/debug/examples/replay"
python3 -B lab/test_score.py
python3 -B lab/score.py lab/labels.json lab/predictions.json model-1 >lab/benchmark.json
for mode in init limit; do
  d="lab/$mode"
  "$bin" "$mode" "$d"
  "$bin" A "$d" & a=$!
  "$bin" B "$d" & b=$!
  wait "$a"; wait "$b"
  "$bin" combine "$d"
done
python3 lab/check.py
