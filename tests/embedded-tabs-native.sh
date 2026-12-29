#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 25 sh -ec '
  export ZX_NAMESPACE_HOME=/home
  mkdir -p "$ZX_NAMESPACE_ROOT/home/left" "$ZX_NAMESPACE_ROOT/home/right" "$ZX_NAMESPACE_ROOT/ignored"
  build/embedded-tabs --location /ignored & pid=$!
  trap "kill $pid" EXIT
  prefix="^Embedded /home/left,/home/left,/home/right,/home "
  win=$(xdotool search --sync --onlyvisible --name "${prefix}2-2-1-36$" | head -1)
  xdotool windowfocus "$win" sleep 1 key F6 sleep .55
  xdotool getwindowname "$win"
  xdotool getwindowname "$win" | grep -Eq "${prefix}1-2-2-36$"
  xdotool key ctrl+shift+n sleep .4 key ctrl+a
  xdotool type from-left
  xdotool key Return sleep .6
  test -d "$ZX_NAMESPACE_ROOT/home/left/from-left"
  xdotool key F6 sleep .55
  xdotool getwindowname "$win"
  xdotool getwindowname "$win" | grep -Eq "${prefix}2-2-1-36$"
  xdotool key ctrl+shift+n sleep .4 key ctrl+a
  xdotool type from-right
  xdotool key Return sleep .6
  test -d "$ZX_NAMESPACE_ROOT/home/right/from-right"
'
