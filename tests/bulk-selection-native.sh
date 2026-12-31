#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 32 sh -ec '
  . tests/desktop-waits.inc
  root="$ZX_NAMESPACE_ROOT"
  touch "$root/orange.txt" "$root/lemon.txt" "$root/grape.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" -B /orange.txt /lemon.txt /grape.txt & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win"
  wait_word orange
  xdotool key ctrl+o
  wait_word select
  xdotool key Escape sleep .6
  eval "$(xdotool getwindowgeometry --shell "$win")"
  select_row() {
    point=$(wait_word "$1")
    set -- $point
    y=$2
    xdotool mousemove --window "$win" $((WIDTH/2-292)) $((y/2+6)) click 1 sleep .45
  }
  select_row orange
  xdotool mousemove --window "$win" 510 490 click --repeat 5 5 sleep .6
  select_row grape
  xdotool key Delete sleep .5
  point=$(wait_word rename tail)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+6)) click 1 sleep .8
  test -f "$root/orange.txt"
  test -f "$root/grape.txt"
  test -f "$root/lemon-1.txt"
'
