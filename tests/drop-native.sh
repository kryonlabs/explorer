#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 18 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/one" "$root/two" "$root/three"
  echo data > "$root/one/file.txt"
  build/explorer /one /two /three & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" key alt+3 sleep .3 key ctrl+d sleep .3 key alt+1 sleep .3 key ctrl+2
  sleep .5
  drag() {
    xdotool mousemove --window "$win" 228 154 mousedown 1 sleep .12 mousemove --window "$win" 262 157 sleep .2 mousemove --window "$win" "$1" "$2" sleep .2 mousemove_relative 2 0 sleep .2 mouseup 1
    sleep .6
    cmp "$root/one/file.txt" "$root/$3/file.txt"
  }
  drag 290 91 two
  drag 50 207 three
  drag 50 119 .
  xdotool mousemove --window "$win" 228 154 mousedown 1 sleep .12 mousemove --window "$win" 262 157 sleep .2 mousemove --window "$win" 290 91 sleep .2 keydown Shift_L sleep .1 mouseup 1 keyup Shift_L
  sleep .5
  xdotool key ctrl+a
  xdotool type moved.txt
  xdotool key Return
  sleep .8
  test ! -e "$root/one/file.txt"
  cmp "$root/two/moved.txt" "$root/two/file.txt"
  kill "$pid"
'
