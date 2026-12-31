#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  launch() {
    build/explorer & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep 1.5
  }
  position() {
    import -window "$win" png:- | convert - -crop 170x560+0+0 -resize 250% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -iw "$1" | head -1 | cut -f8
  }
  toggle() {
    y=$(position Devices)
    test -n "$y"
    xdotool mousemove --window "$win" 45 $((y*2/5+6)) click 3 sleep .5 key --delay 160 Home Down Return sleep .7
  }
  launch
  test -n "$(position Computer)"
  toggle
  test -z "$(position Computer)"
  xdotool key ctrl+q
  wait "$pid"
  launch
  test -n "$(position Devices)"
  test -z "$(position Computer)"
  toggle
  test -n "$(position Computer)"
  kill "$pid"
'
