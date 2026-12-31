#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 55 sh -ec '
  . tests/desktop-waits.inc
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/source" "$root/target"
  touch "$root/source/one" "$root/source/two"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /source /target & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  wait_folder source
  xdotool windowsize "$win" 960 640 windowfocus "$win"
  for mode in 1 2 3; do
    echo "Drag and copy in view $mode"
    xdotool key ctrl+$mode
    sleep .5
    xdotool mousemove --window "$win" 800 430 mousedown 1 sleep .1 mousemove --window "$win" 625 310 sleep .1
    if test "$mode" = 2; then xdotool key F5 sleep .4; fi
    # Cover the icons themselves. At 16 px the Compact labels end before x=228.
    end=228
    if test "$mode" = 3; then end=185; fi
    xdotool mousemove --window "$win" "$end" 107 sleep .2 mouseup 1
    sleep .3
    xdotool key ctrl+c
    sleep .3
    xdotool key ctrl+Tab
    wait_folder target
    xdotool key ctrl+v
    wait_copy "$root/source/one" "$root/target/one"
    wait_copy "$root/source/two" "$root/target/two"
    test -f "$root/target/one"
    test -f "$root/target/two"
    mv "$root/target" "$root/result-$mode"
    mkdir "$root/target"
    xdotool key ctrl+Tab
    wait_folder source
  done
  kill "$pid"
  trap - EXIT
'
