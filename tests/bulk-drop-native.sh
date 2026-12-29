#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app -s "-screen 0 2400x1000x24" timeout 27 sh -ec '
  app=${EXPLORER_BIN:-build/explorer}
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/Source" "$root/Batch"
  echo first > "$root/Batch/one.txt"
  echo second > "$root/Source/two.txt"
  "$app" /Source & source=$!
  left=$(xdotool search --sync --onlyvisible --name Source | head -1)
  xdotool windowmove "$left" 0 0 windowfocus "$left" sleep .8 key ctrl+2 sleep .5
  "$app" -B /Batch/one.txt & batch=$!
  trap "kill $source $batch" EXIT
  right=$(xdotool search --sync --onlyvisible --name Batch | head -1)
  xdotool windowmove "$right" 1180 0 sleep 1
  drag() {
    xdotool windowfocus "$left" mousemove --window "$left" 239 119 mousedown 1 sleep .2 mousemove_relative 24 0 sleep .2 mousemove --window "$right" 460 330 sleep .25 mousemove_relative 2 0 sleep .2 mouseup 1 sleep .7
  }
  drag
  test ! -e "$root/Batch/two.txt"
  test -f "$root/Source/two.txt"
  xdotool windowfocus "$right" key Return sleep .9
  test "$(cat "$root/Batch/one-1.txt")" = first
  test "$(cat "$root/Source/two-2.txt")" = second
  xdotool key ctrl+z sleep .9
  test -f "$root/Source/two.txt"
  test -f "$root/Batch/one.txt"
  xdotool key ctrl+shift+n sleep .5
  drag
  test ! -e "$root/Batch/two.txt"
  test -f "$root/Source/two.txt"
'
