#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 16 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/docs" "$root/target"
  ln -s ../target "$root/docs/link"
  build/explorer --location /docs & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" key Home Return
  sleep .5
  xdotool key ctrl+shift+n
  sleep .3
  xdotool key ctrl+a
  xdotool type opened
  xdotool key Return
  sleep .5
  test -d "$root/target/opened"
  xdotool key alt+Left
  sleep .4
  xdotool key Home Delete
  sleep .7
  test ! -L "$root/docs/link"
  test -d "$root/target/opened"
  kill "$pid"
'
