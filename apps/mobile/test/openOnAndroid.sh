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
adb shell monkey -p "$app" -c android.intent.category.LAUNCHER 1

for _ in $(seq 20); do
  sleep 3
  adb shell uiautomator dump /sdcard/screen.xml > /dev/null 2>&1 || continue
  adb pull /sdcard/screen.xml screens/screen.xml > /dev/null
  if grep -q 'Get started' screens/screen.xml; then
    echo "The first screen is there"
    exit 0
  fi
  if grep -q "isn&apos;t responding\|isn't responding" screens/screen.xml; then
    adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null
  fi
done
echo "The first screen didn't show up. This was there instead:"
grep -oE '(text|package)="[^"]+"' screens/screen.xml | sort -u || true
exit 1
