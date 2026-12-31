#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 25 sh -ec '
  touch "$ZX_NAMESPACE_ROOT/document.txt"
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" "$@" & pid=$!
    trap "kill $pid" EXIT
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep .7
  }
  close() {
    xdotool key Escape sleep .2 key ctrl+q
    wait "$pid"
    trap - EXIT
  }
  check() {
    geometry=$(xdotool getwindowgeometry --shell "$win")
    echo "$geometry"
    echo "$geometry" | grep -qx WIDTH="$1"
    echo "$geometry" | grep -qx HEIGHT="$2"
  }
  launch
  xdotool windowsize --sync "$win" 812 536 sleep .7
  close
  launch -B /document.txt
  check 960 640
  xdotool windowsize --sync "$win" 918 615 sleep .7
  close
  launch
  check 812 536
  close
  launch --bulk-rename /document.txt
  check 918 615
  close
  test -f "$ZX_NAMESPACE_ROOT/document.txt"
'
