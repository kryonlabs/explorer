#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 16 sh -ec '
  . tests/desktop-waits.inc
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/docs" "$root/target"
  ln -s ../target "$root/docs/link"
  "${EXPLORER_TEST_BINARY:-build/explorer}" --location /docs & pid=$!
  sleep 1
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus --sync "$win"
  check_status "1 folder"
  xdotool key Home Return
  wait_folder target
  xdotool key ctrl+shift+n
  sleep .3
  xdotool key ctrl+a
  xdotool type opened
  xdotool key Return
  wait_created "$root/target/opened"
  xdotool key alt+Left
  wait_folder docs
  xdotool key Home Delete
  sleep .7
  test ! -L "$root/docs/link"
  test -d "$root/target/opened"
  kill "$pid"
'
