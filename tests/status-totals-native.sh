#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 65 sh -ec '
  . tests/desktop-waits.inc
  export LC_ALL=en_US.UTF-8
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/Reports/sub"
  printf 123456 > "$root/Reports/sample.txt"
  printf 123 > "$root/Reports/.dot"
  printf largecontents > "$root/Reports/sub/child"
  compare() {
    test -n "$win"
    xdotool windowfocus "$win" sleep 1.2
    check_status "$1"
    xdotool key End sleep .35
    check_status "sample.txt.*6 bytes"
    xdotool key ctrl+a sleep .35
    check_status "1 folder.*1 file[^s].*6 bytes"
    xdotool key ctrl+h sleep .5 key ctrl+a sleep .35
    check_status "1 folder.*2 files.*9 bytes"
  }
  thunar "$root/Reports" &
  win=$(timeout 15 xdotool search --sync --onlyvisible --name "Reports - Thunar" | head -1)
  compare "1 folder.*2 files.*9 bytes"
  thunar -q
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Reports & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  wait_folder Reports
  compare "1 folder.*1 file.*6 bytes"
  xdotool key ctrl+h sleep .4 key ctrl+shift+a sleep .4
  check_status "1 file.*1 hidden.*6 bytes"
'
