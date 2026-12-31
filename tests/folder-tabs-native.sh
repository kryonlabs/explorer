#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 20 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/one" "$root/two"
  touch "$root/document.txt"
  build/explorer / & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1 key ctrl+a sleep .3 key ctrl+shift+p sleep .5
  check_tab() {
    xdotool key "$1" sleep .35 key ctrl+shift+n sleep .35 key ctrl+a
    xdotool type "$2"
    xdotool key Return sleep .6
    test -d "$root/$3/$2"
  }
  check_tab alt+2 first one
  check_tab alt+3 second two
  check_tab alt+1 original .
  kill "$pid"
'
