#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 30 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  echo first > "$root/1.txt"
  echo second > "$root/2.txt"
  echo third > "$root/3.txt"
  build/explorer -B /1.txt /2.txt /3.txt & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 1
  click_word() {
    point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -iw "$1" | tail -1 | cut -f7,8)
    set -- $point "${2:-6}"
    xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+$3)) click 1 sleep .4
  }
  click_word Start 30
  xdotool key ctrl+a
  xdotool type 2
  sleep .4
  click_word Case
  click_word Number
  click_word Only
  click_word Rename
  check() {
    sleep .8
    test "$(cat "$root/$1.txt")" = first
    test "$(cat "$root/$(($1+1)).txt")" = second
    test "$(cat "$root/$(($1+2)).txt")" = third
    test ! -e "$root/$2.txt"
  }
  check 2 1
  xdotool key ctrl+z
  check 1 4
  xdotool key ctrl+shift+z
  check 2 1
'
