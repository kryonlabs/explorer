#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 20 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/source" "$root/target"
  echo new > "$root/source/a.txt"
  echo old > "$root/target/a.txt"
  build/explorer /source /target & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" key Home ctrl+c
  sleep .4
  xdotool key ctrl+Tab
  sleep .4
  xdotool key ctrl+v
  sleep .5
  xdotool key Tab Return
  sleep .8
  test "$(cat "$root/target/a.txt")" = new
  xdotool key ctrl+z
  sleep .8
  test "$(cat "$root/target/a.txt")" = old
  xdotool key ctrl+shift+z
  sleep .8
  test "$(cat "$root/target/a.txt")" = new
  kill "$pid"
'
