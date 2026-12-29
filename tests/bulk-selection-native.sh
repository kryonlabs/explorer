#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 32 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  touch "$root/orange.txt" "$root/lemon.txt" "$root/grape.txt"
  build/explorer -B /orange.txt /lemon.txt /grape.txt & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 1 key ctrl+o sleep .6
  words() {
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12
  }
  words | grep -iw select
  xdotool key Escape sleep .6
  eval "$(xdotool getwindowgeometry --shell "$win")"
  select_row() {
    text=$(words)
    y=$(echo "$text" | grep -i "$1" | head -1 | cut -f2)
    test -n "$y"
    xdotool mousemove --window "$win" $((WIDTH/2-292)) $((y/2+6)) click 1 sleep .45
  }
  select_row orange
  xdotool mousemove --window "$win" 510 490 click --repeat 5 5 sleep .6
  select_row grape
  xdotool key Delete sleep .5
  point=$(words | grep -iw rename | tail -1 | cut -f1,2)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+6)) click 1 sleep .8
  test -f "$root/orange.txt"
  test -f "$root/grape.txt"
  test -f "$root/lemon-1.txt"
'
