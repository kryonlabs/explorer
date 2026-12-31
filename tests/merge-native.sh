#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 20 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/source/group" "$root/target/group"
  echo moved > "$root/source/group/.hidden"
  echo kept > "$root/target/group/other"
  build/explorer /source /target & pid=$!
  sleep 1
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep .4 key Home ctrl+x
  sleep .4
  xdotool key ctrl+Tab
  sleep .4
  xdotool key ctrl+v
  sleep .5
  xdotool key Tab Return
  sleep .8
  test ! -e "$root/source/group"
  test "$(cat "$root/target/group/.hidden")" = moved
  xdotool key ctrl+z
  sleep .8
  test "$(cat "$root/source/group/.hidden")" = moved
  test ! -e "$root/target/group/.hidden"
  xdotool key ctrl+shift+z
  sleep .8
  test ! -e "$root/source/group"
  test "$(cat "$root/target/group/.hidden")" = moved
  test "$(cat "$root/target/group/other")" = kept
  kill "$pid"
'
