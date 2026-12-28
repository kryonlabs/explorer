#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 20 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/alpha/beta"
  build/explorer /alpha/beta & pid=$!
  sleep 1.5
  win=$(xdotool search --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" mousemove --window "$win" 56 173 click 1
  sleep .6
  mkdir "$root/alpha/newbranch"
  sleep .9
  y=$(import -window "$win" png:- | convert - -crop 175x600+0+0 -resize 250% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i newbranch | head -1 | cut -f8)
  test -n "$y"
  xdotool mousemove --window "$win" 98 $((y*2/5+6)) click 1 sleep .4 key ctrl+shift+n sleep .3 key ctrl+a
  xdotool type verified
  xdotool key Return
  sleep .5
  test -d "$root/alpha/newbranch/verified"
  kill "$pid"
'
