#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 18 sh -ec '
  . tests/desktop-waits.inc
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/alpha/beta"
  build/explorer /alpha/beta & pid=$!
  sleep 1
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus --sync "$win"
  wait_folder beta
  xdotool key alt+Up
  wait_folder alpha
  xdotool key alt+Up
  wait_folder "File System"
  jump() {
    xdotool mousemove --window "$win" "$1" 48 click 3 sleep .4 key Home Down Return
    wait_folder "$4"
    xdotool key ctrl+shift+n sleep .3 key ctrl+a
    xdotool type "$2"
    xdotool key Return
    wait_created "$root/$3/$2"
  }
  jump 20 back alpha/beta beta
  jump 57 forward . "File System"
  kill "$pid"
'
