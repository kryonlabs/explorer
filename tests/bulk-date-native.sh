#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 25 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  touch -t 202211031200 "$root/a.txt"
  touch -t 202309021200 "$root/b.txt"
  build/explorer --bulk-rename /a.txt /b.txt & pid=$!
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep .8
  press() {
    words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null)
    set -- $(echo "$words" | grep -i "$1" | tail -1 | cut -f7,8)
    xdotool mousemove --window "$win" $(($1/2+8)) $(($2/2+6)) click 1 sleep .5
  }
  press Date
  press Rename
  test -f "$root/2022-11-03-a.txt"
  test -f "$root/2023-09-02-b.txt"
  xdotool key ctrl+z sleep .6
  test -f "$root/a.txt"
  test -f "$root/b.txt"
  xdotool key ctrl+q
  wait "$pid"
  build/explorer -B /a.txt /b.txt & pid=$!
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep .9
  press Date
  point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -iw Format | head -1 | cut -f7,8)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+8)) $(($2/2+30)) click 1 key ctrl+a
  xdotool type --delay 60 "!%a-%F-%H%M-%%-"
  sleep .4
  press Rename
  test -f "$root/!Thu-2022-11-03-1200-%-a.txt"
  test -f "$root/!Sat-2023-09-02-1200-%-b.txt"
  kill "$pid"
'
