#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 26 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/one" "$root/two" "$root/three"
  build/explorer /one /two /three & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 1 key alt+3 sleep .4
  check() {
    xdotool getwindowname "$win" | grep -iw "$1"
  }
  go() {
    xdotool key alt+g sleep .5
    point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -iw "$1" | head -1 | cut -f7,8)
    set -- $point
    test $# = 2
    xdotool mousemove --window "$win" $(($1/2+4)) $(($2/2+5)) click 1 sleep .5
  }
  check three
  xdotool mousemove --window "$win" 200 91 click 2 sleep .6
  check three
  go Next
  check two
  go Previous
  check three
  xdotool key ctrl+shift+t sleep .6
  check one
  xdotool key alt+1 sleep .4
  check two
'
