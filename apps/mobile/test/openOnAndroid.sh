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

# Waits until the screen has this text.
shows() {
  for _ in $(seq 20); do
    sleep 3
    adb shell uiautomator dump /sdcard/screen.xml > /dev/null 2>&1 || continue
    adb pull /sdcard/screen.xml screens/screen.xml > /dev/null
    if grep -q "$1" screens/screen.xml; then
      echo "The screen says: $1"
      return 0
    fi
    if grep -q "isn&apos;t responding\|isn't responding" screens/screen.xml; then
      adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS > /dev/null
    fi
  done
  echo "The screen never said \"$1\". This was there instead:"
  grep -oE '(text|package)="[^"]+"' screens/screen.xml | sort -u || true
  return 1
}

# Opens a link in the app, like a phone that knows that the link belongs to it.
follow() {
  adb shell "am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d '$1' $app"
}

shows 'Get started'

# The button on the landing page, while the app is open.
follow 'tact://i/6APS4Z'
shows '6AP S4Z'

# An invitation itself, which starts the app. Android gives such a link only to an app that the
# website names. The page of this version isn't online yet, so say here that it does.
site=tact-eu-site.bv-shulha.workers.dev
adb shell pm set-app-links --package "$app" 1 "$site"
adb shell pm set-app-links-user-selection --user 0 --package "$app" true "$site"
adb shell pm get-app-links --user 0 "$app"
adb shell am force-stop "$app"
follow "https://$site/en/i/#XWWHYN"
shows 'XWW HYN'
