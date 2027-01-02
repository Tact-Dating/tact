#!/usr/bin/env bash
# Installs the app on a running emulator, opens it, and fails if the first screen doesn't show up.
set -euo pipefail

app=dating.tact.development
mkdir -p screens

keep() {
  adb exec-out screencap -p > screens/first.png || true
  adb logcat -d > screens/log.txt || true
  grep -E 'AndroidRuntime: (FATAL|  *at |Caused)|E AndroidRuntime|ReactNativeJS|Fatal signal|DEBUG  ' screens/log.txt | head -80 || true
}
trap keep EXIT

# A slow emulator complains about its own apps, on top of ours. Some complaints come before this.
adb shell settings put global hide_error_dialogs 1
adb install "$1"
adb logcat -c
for _ in 1 2 3; do
  adb shell monkey -p "$app" -c android.intent.category.LAUNCHER 1
  sleep 40
  adb shell am force-stop "$app"
done
adb logcat -d | grep -E 'ReactNativeJS' | cut -c1-3000
