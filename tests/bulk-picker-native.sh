#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/nested"
  touch "$root/sunflower.txt" "$root/nested/waterfall.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" -B & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1
  click_word() {
    for attempt in 1 2 3; do
      sleep .4
      words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12)
      point=$(echo "$words" | grep -i "$1" | tail -1)
      test -z "$point" || break
    done
    if test -z "$point"; then echo "$words"; exit 1; fi
    set -- $point "${2:-8}"
    xdotool mousemove --window "$win" $(($1/2+$4)) $(($2/2+6)) click 1
  }
  click_word sunflower -20
  click_word Open
  click_word waterfall -20
  click_word selected
  sleep .5
  test -f "$root/sunflower.txt"
  test -f "$root/nested/waterfall.txt"
  click_word Rename
  sleep .8
  test -f "$root/sunflower-1.txt"
  test -f "$root/nested/waterfall-2.txt"
  kill "$pid"
'
