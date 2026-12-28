#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 20 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/source"
  touch "$root/source/a" "$root/source/z"
  build/explorer /source & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" key End Delete
  sleep .6
  test ! -e "$root/source/z"
  xdotool key ctrl+l
  sleep .3
  xdotool key ctrl+a
  xdotool type trash:///
  xdotool key Return
  sleep .6
  xdotool key Home shift+F10
  sleep .4
  xdotool key --delay 110 Home Down Return
  sleep 1
  test -f "$root/source/z"
  xdotool key F2
  sleep .4
  xdotool key ctrl+a
  xdotool type confirmed
  xdotool key Return
  sleep .7
  test -f "$root/source/confirmed"
  test -f "$root/source/a"
  kill "$pid"
'
