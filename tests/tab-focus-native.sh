#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 26 sh -ec '
  . tests/desktop-waits.inc
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/one" "$root/two" "$root/three"
  build/explorer /one /two /three & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1 key alt+3 sleep .4
  go() {
    xdotool key alt+g sleep .5
    point=$(wait_word "$1")
    set -- $point
    test $# = 2
    xdotool mousemove --window "$win" $(($1/2+4)) $(($2/2+5)) click 1 sleep .5
  }
  wait_folder three
  xdotool mousemove --window "$win" 200 91 click 2 sleep .6
  wait_folder three
  go Next
  wait_folder two
  go Previous
  wait_folder three
  xdotool key ctrl+shift+t sleep .6
  wait_folder one
  xdotool key alt+1 sleep .4
  wait_folder two
'
