#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 18 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/alpha/beta"
  build/explorer /alpha/beta & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" key alt+Up sleep .4 key alt+Up sleep .4
  jump() {
    xdotool mousemove --window "$win" "$1" 48 click 3 sleep .4 key Home Down Return
    sleep .4
    xdotool key ctrl+shift+n sleep .3 key ctrl+a
    xdotool type "$2"
    xdotool key Return
    sleep .5
    test -d "$root/$3/$2"
  }
  jump 20 back alpha/beta
  jump 57 forward .
  kill "$pid"
'
