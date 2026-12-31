#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 18 sh -ec '
  root="$ZX_NAMESPACE_ROOT/docs"
  mkdir -p "$root/folder/inner"
  echo original > "$root/nested"
  echo child > "$root/folder/inner/nested"
  "${EXPLORER_TEST_BINARY:-build/explorer}" --location /docs & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  sleep .7
  xdotool windowfocus "$win" key ctrl+2 sleep .4 mousemove --window "$win" 188 115 click 1 sleep .4 key --delay 160 Home Down Right Down F2
  sleep .4
  xdotool key ctrl+a
  xdotool type changed
  xdotool key Return
  sleep .6
  test "$(cat "$root/folder/inner/changed")" = child
  test "$(cat "$root/nested")" = original
  touch "$root/folder/inner/aaa"
  sleep .8
  xdotool key --delay 180 Home Right Right F2
  sleep .3
  xdotool key ctrl+a
  xdotool type watched
  xdotool key Return
  sleep .5
  test -f "$root/folder/inner/watched"
  kill "$pid"
'
