#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 20 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/alpha/beta"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /alpha/beta & pid=$!
  sleep 1.5
  win=$(xdotool search --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" key --delay 140 F9 ctrl+e ctrl+b ctrl+e
  sleep .6
  mkdir "$root/alpha/newbranch"
  for attempt in 1 2 3 4 5 6; do
    sleep .4
    y=$(import -window "$win" png:- | convert - -crop 175x600+0+0 -resize 250% -threshold 65% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i newbranch | head -1 | cut -f8)
    test -z "$y" || break
  done
  test -n "$y"
  xdotool mousemove --window "$win" 98 $((y*2/5+6)) click 1 sleep .4 key ctrl+shift+n sleep .3 key ctrl+a
  xdotool type verified
  xdotool key Return
  sleep .5
  test -d "$root/alpha/newbranch/verified"
  kill "$pid"
'
