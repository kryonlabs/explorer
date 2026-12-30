#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 24 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/source" "$root/target"
  touch "$root/source/one" "$root/source/two"
  build/explorer /source /target & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name Explorer | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win"
  for mode in 1 2 3; do
    xdotool key ctrl+$mode
    sleep .5
    xdotool mousemove --window "$win" 800 430 mousedown 1 sleep .1 mousemove --window "$win" 625 310 sleep .1
    if test "$mode" = 2; then xdotool key F5 sleep .4; fi
    xdotool mousemove --window "$win" 228 107 sleep .2 mouseup 1
    sleep .3
    xdotool key ctrl+c
    sleep .3
    xdotool key ctrl+Tab
    sleep .4
    xdotool key ctrl+v
    sleep .7
    ls "$root/target"
    test -f "$root/target/one"
    test -f "$root/target/two"
    mv "$root/target" "$root/result-$mode"
    mkdir "$root/target"
    xdotool key ctrl+Tab
    sleep .4
  done
  kill "$pid"
'
