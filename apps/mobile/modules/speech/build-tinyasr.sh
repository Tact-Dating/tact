#!/usr/bin/env bash
# Makes ios/TinyASR.xcframework and android/tinyasr again. Only needed for a newer TinyASR: change
# the commit here and in packages/api/src/speech.ts, and see whether heard.c still fits the headers.
# Works on Linux and macOS, with Rust and LLVM (llvm-strip). Needs neither Xcode nor the NDK.
set -euo pipefail
commit=c2e03f2
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

git clone --quiet --filter=blob:none --no-checkout https://github.com/dkaraush/tinyasr "$work/tinyasr"
cd "$work/tinyasr"
git sparse-checkout set include src
git checkout --quiet "$commit"

# Without Rust's standard library it is half as big, and apps bring all that it needs.
build() {
  rustup target add "$1" > /dev/null 2>&1
  CARGO_PROFILE_RELEASE_LTO=fat RUSTFLAGS="--remap-path-prefix=$work=." \
    cargo build --quiet --release --no-default-features --features c-api --target "$1"
  mkdir -p "$2"
  cp "target/$1/release/libtinyasr.a" "$2/libtinyasr.a"
  llvm-strip --strip-debug "$2/libtinyasr.a"
}
build aarch64-apple-ios "$here/ios/TinyASR.xcframework/ios-arm64"
build aarch64-apple-ios-sim "$here/ios/TinyASR.xcframework/ios-arm64-simulator"
build aarch64-linux-android "$here/android/tinyasr/arm64-v8a"
build x86_64-linux-android "$here/android/tinyasr/x86_64"
cp include/tinyasr.h include/tinylid.h LICENSE "$here/ios/tinyasr/"
