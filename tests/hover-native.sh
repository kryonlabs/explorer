#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 26 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/docs"
  touch "$root/docs/a" "$root/docs/b"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /docs & pid=$!
  trap "kill $pid" EXIT
  sleep 1.5
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" key --delay 180 ctrl+2 alt+e
  sleep .3
  y=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i Preferences | head -1 | cut -f8)
  test -n "$y"
  xdotool mousemove --window "$win" 81 $((y/2+6)) click 1
  setting() {
    sleep .5
    row=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i "$1" | head -1 | cut -f8)
    test -n "$row"
    xdotool mousemove --window "$win" 380 $((row/2+7)) click 1
  }
  sleep .5
  point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i Behavior | head -1 | cut -f7,8)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+7)) click 1
  setting single
  setting hover
  xdotool key Escape
  sleep .4
  xdotool mousemove --window "$win" 255 144
  sleep .8
  xdotool key --delay 180 F2 ctrl+a
  xdotool type changed
  xdotool key Return
  sleep .5
  test -f "$root/docs/changed" && test -f "$root/docs/a" && test ! -e "$root/docs/b"
'
