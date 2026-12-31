#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 26 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  touch "$root/one.txt" "$root/two.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" -B /one.txt /two.txt & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1
  click_word() {
    words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12)
    point=$(echo "$words" | grep -i "$1" | ${3:-tail} -1)
    if test -z "$point"; then echo "$words"; exit 1; fi
    set -- $point "${2:-6}"
    xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+$4)) click 1 sleep .4
  }
  click_word Start 30
  xdotool key ctrl+a
  xdotool type z
  sleep .4
  click_word first
  click_word Text 30 head
  xdotool key ctrl+a
  xdotool type shot-
  sleep .4
  click_word Rename
  sleep .6
  test -f "$root/shot-z.txt"
  test -f "$root/shot-aa.txt"
  xdotool key ctrl+z sleep .7
  test -f "$root/one.txt"
  test -f "$root/two.txt"
'
