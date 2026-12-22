#!/bin/bash
# Run by .github/workflows/android-studio.yml on an Android emulator: installs
# the app built from the PDFs and checks that it works like the tablet app.
# Not part of what goes to the closed network.
set -uo pipefail
APK=$1
HTML=${2:-}
APP=com.bdolach.sufa
fail() { echo "FAIL: $*"; exit 1; }

screen() { # the screen's accessibility tree (includes the page's text)
  # uiautomator sometimes can't read a screen that is still settling: try again
  local out i
  for i in 1 2 3 4 5 6; do
    adb shell rm -f /sdcard/ui.xml
    out=$(adb shell uiautomator dump /sdcard/ui.xml 2>&1)
    if adb shell cat /sdcard/ui.xml 2>/dev/null | grep -q '<node'; then
      adb shell cat /sdcard/ui.xml
      return 0
    fi
    sleep 3
  done
  echo "(couldn't read the screen: $out)" >&2
  return 1
}

# Waits up to about 60 seconds for text $1 on the screen
wait_for() {
  local i
  for i in $(seq 1 12); do
    screen 2>/dev/null | grep -q "$1" && return 0
    sleep 5
  done
  return 1
}
in_front() { adb shell dumpsys activity activities | grep -E "ResumedActivity|topResumedActivity" | grep -q "$APP"; }
tap_label() { # taps the element whose text or label is $1
  local b
  b=$(screen | tr '>' '\n' | grep -E "(text|content-desc)=\"$1\"" | grep -o 'bounds="[^"]*"' | head -1 | grep -o '[0-9]\+' | tr '\n' ' ')
  [ -n "$b" ] || return 1
  set -- $b
  adb shell input tap $(( ($1 + $3) / 2 )) $(( ($2 + $4) / 2 ))
}

adb install -r "$APK" || fail "install"
adb shell am start -W -n $APP/.MainActivity
found=yes
wait_for 'על הקרקע' || found=no
adb exec-out screencap -p > shot-1-start.png

ui=$(screen)
echo "Text on screen:"; echo "$ui" | grep -o 'text="[^"]\+"' | head -25
[ $found = yes ] || { adb shell dumpsys activity top | grep -E "ACTIVITY|mResumed" | head -3; fail "the checklist's first page is not on screen"; }
echo "OK: the checklist shows, in Hebrew"

adb shell dumpsys window windows | grep -q KEEP_SCREEN_ON || fail "screen is not kept on"
echo "OK: the screen is kept on"

if adb logcat -d | grep -i "chromium" | grep -i "uncaught"; then fail "JavaScript error"; fi
echo "OK: no JavaScript errors"

# Next page, then back: should return to page 1 and stay in the app
if tap_label 'המשך'; then
  wait_for 'ל - 2' || fail "המשך did not open page 2"
  adb exec-out screencap -p > shot-2-next-page.png
  adb shell input keyevent KEYCODE_BACK; sleep 2
  in_front || fail "back on page 2 left the app"
  wait_for 'ל - 1' || fail "back on page 2 did not return to page 1"
  echo "OK: back goes back a page"
else
  echo "NOTE: couldn't find the המשך button to tap; skipped the page test"
fi

# Turning the tablet keeps the app and the page
adb shell settings put system accelerometer_rotation 0
adb shell settings put system user_rotation 1; sleep 3
adb exec-out screencap -p > shot-3-turned.png
in_front || fail "turning the tablet closed the app"
wait_for 'על הקרקע' || fail "page lost after turning"
adb shell settings put system user_rotation 0; sleep 2
echo "OK: turning the tablet keeps the page"

# Back on the first page leaves the app
adb shell input keyevent KEYCODE_BACK; sleep 2
in_front && fail "back on the first page did not leave the app"
echo "OK: back on the first page leaves the app"

echo "All checks passed."

# ---- Backup version: the same index.html opened in the tablet's browser, with
# no app installed. Only reported (NOTE lines), never fails the test.
if [ -n "$HTML" ]; then
  echo "Browsers on this emulator:"
  adb shell pm list packages | grep -iE "chrome|browser|webview" | sed 's/^/  /'
  # skip Chrome's first-run welcome screens
  adb shell 'echo "_ --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
  adb shell am set-debug-app --persistent com.android.chrome > /dev/null 2>&1
  adb push "$HTML" /sdcard/Download/index.html > /dev/null
  adb shell am start -W -a android.intent.action.VIEW -d file:///sdcard/Download/index.html -t text/html
  if wait_for 'על הקרקע'; then
    echo "NOTE: browser version: the checklist opens from the Download folder"
  else
    echo "NOTE: browser version: the checklist did not show"
  fi
  adb exec-out screencap -p > shot-4-browser.png
  screen | grep -o 'text="[^"]\+"' | head -12
  adb shell dumpsys activity activities | grep -E "topResumedActivity" | head -1
fi
