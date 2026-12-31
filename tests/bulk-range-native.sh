#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 38 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  for n in 1 2 3 4 5 6 7 8; do echo "$n" > "$root/A-middle-$n.txt"; done
  touch "$root/untouched.md"
  "${EXPLORER_TEST_BINARY:-build/explorer}" -B & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1
  press() {
    text=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12)
    point=$(echo "$text" | grep -iw "$1" | ${3:-tail} -1)
    if test -z "$point"; then echo "$text"; exit 1; fi
    set -- $point "${2:-6}"
    xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+$4)) click 1 sleep .4
  }
  press matches
  xdotool key shift+Tab ctrl+a
  xdotool type --delay 80 "*.txt"
  xdotool key Return sleep .4
  press Clear
  press matches
  press selected
  press Remove
  press Position 30 head
  xdotool key ctrl+a
  xdotool type 1
  sleep .4
  press count
  press position 6 tail
  press Rename
  sleep 1
  for n in 1 2 3 4 5 6 7 8; do test "$(cat "$root/A$n.txt")" = "$n"; done
  test -f "$root/untouched.md"
  xdotool key ctrl+z sleep .9
  for n in 1 2 3 4 5 6 7 8; do test "$(cat "$root/A-middle-$n.txt")" = "$n"; done
'
