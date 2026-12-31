#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 22 sh -ec '
  export PATH="$PWD/../terminal/build:$PATH" ZX_NAMESPACE_HOME=/home
  command -v terminal
  mkdir -p "$ZX_NAMESPACE_ROOT/home/selected"
  build/explorer & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1 key Home sleep .3 key F4 sleep 1.5
  terminal=$(xdotool search --sync --onlyvisible --name Terminal | head -1)
  xdotool windowfocus "$terminal" type "pwd > checked"
  xdotool key Return sleep .8
  dir="$ZX_NAMESPACE_ROOT/home/selected"
  test "$(cat "$dir/checked")" = "$dir"
  kill "$pid"
'
