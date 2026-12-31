#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 40 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/one" "$root/two" "$root/three"
  echo data > "$root/one/file.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /one /two /three & pid=$!
  sleep 1
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" key alt+3 sleep .3 key ctrl+d sleep .3 key alt+1 sleep .3 key ctrl+2
  sleep .5
  drag() {
    xdotool mousemove --window "$win" 244 150 mousedown 1 sleep .12 mousemove --window "$win" 275 150 sleep .2 mousemove --window "$win" "$1" "$2" sleep .2 mousemove_relative 2 0 sleep .2 mouseup 1
    sleep .6
    cmp "$root/one/file.txt" "$root/$3/file.txt"
  }
  xdotool mousemove --window "$win" 244 150 mousedown 1 sleep .12 mousemove --window "$win" 275 150 sleep .2 mousemove --window "$win" 290 91 sleep .2 keydown Control_L keydown Shift_L sleep .1 mouseup 1 keyup Shift_L keyup Control_L
  sleep .8
  test -L "$root/two/file.txt"
  test -f "$root/one/file.txt"
  cmp "$root/one/file.txt" "$root/two/file.txt"
  xdotool key ctrl+z
  sleep .7
  test ! -L "$root/two/file.txt"
  trash_drop() {
    xdotool mousemove --window "$win" 244 150 mousedown 1 sleep .12 mousemove --window "$win" 275 150 sleep .2 mousemove --window "$win" 55 164 sleep .3 mouseup 1 sleep .5
  }
  trash_drop
  xdotool key Escape sleep .4
  test -f "$root/one/file.txt"
  trash_drop
  xdotool key Tab Return sleep .8
  test ! -e "$root/one/file.txt"
  xdotool key ctrl+z sleep .8
  test "$(cat "$root/one/file.txt")" = data
  drag 290 91 two
  drag 50 218 three
  drag 50 138 .
  xdotool mousemove --window "$win" 244 150 mousedown 1 sleep .12 mousemove --window "$win" 275 150 sleep .2 mousemove --window "$win" 290 91 sleep .2 keydown Shift_L sleep .1 mouseup 1 keyup Shift_L
  sleep .5
  xdotool key ctrl+a
  xdotool type moved.txt
  xdotool key Return
  sleep .8
  test ! -e "$root/one/file.txt"
  cmp "$root/two/moved.txt" "$root/two/file.txt"
  kill "$pid"
'
