#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 22 sh -ec '
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep .6
  }
  close() { xdotool key ctrl+q; wait "$pid"; }
  launch
  xdotool windowsize --sync "$win" 858 563 sleep .9
  close
  launch
  geometry=$(xdotool getwindowgeometry --shell "$win")
  echo "$geometry"
  echo "$geometry" | grep -qx WIDTH=858
  echo "$geometry" | grep -qx HEIGHT=563
  close
'
