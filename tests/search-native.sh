#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 20 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/docs/sub"
  echo other > "$root/docs/aaa"
  touch "$root/docs/sub/aaa"
  echo combined > "$root/docs/sub/CAFÉ-Straße.txt"
  build/explorer /docs & pid=$!
  sleep 1.5
  win=$(xdotool search --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" key ctrl+f sleep .4
  xdotool type "cafe-strasse.*"
  xdotool key Return sleep .7 key Home shift+F10 sleep .4 key --delay 120 Home Down Return sleep .7 key F2 sleep .4 key ctrl+a
  xdotool type matched
  xdotool key Return sleep .6
  test "$(cat "$root/docs/sub/matched")" = combined
  test "$(cat "$root/docs/aaa")" = other
  kill "$pid"
'
