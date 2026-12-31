#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 15 sh -ec '
  mkdir -p "$ZX_NAMESPACE_ROOT/sub/deeper"
  "${EXPLORER_TEST_BINARY:-build/explorer}" --location /sub/deeper & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .3
  xdotool mousemove --window "$win" 130 48 click 3
  sleep .5
  click() { xdotool mousemove --window "$win" "$1" "$2" click 1; sleep .2; }
  # Hide Back, move Home ahead of Up and save the new order.
  click 420 200
  click 605 314
  click 632 577
  kill "$pid"
  wait "$pid" || true
  "${EXPLORER_TEST_BINARY:-build/explorer}" --location /sub/deeper & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .3
  click 57 48
  xdotool key ctrl+shift+n
  sleep .3
  xdotool key ctrl+a
  xdotool type toolbar-home
  xdotool key Return
  sleep .5
  test -d "$ZX_NAMESPACE_ROOT/toolbar-home"
  kill "$pid"
'
