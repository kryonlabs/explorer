#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 36 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  build/explorer & pid=$!
  trap "kill $pid || true" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .3 sleep .9 key alt+g
  choose() {
    for attempt in 1 2 3; do
      sleep .35
      word=$(import -window "$win" png:- | convert - -resize 180% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i "$1" | head -1 | cut -f7,8)
      if test -n "$word"; then break; fi
    done
    test -n "$word" || { echo "Missing $1"; exit 1; }
    set -- $word
    xdotool mousemove --window "$win" $(($1*10/18+5)) $(($2*10/18+5)) click 1
  }
  choose Templates
  xdotool sleep .4 key Escape sleep .3
  test ! -e "$root/Templates"
  xdotool key alt+g
  choose Templates
  choose explanation
  xdotool key --delay 175 Tab Tab Return sleep .7
  test -d "$root/Templates"
  xdotool key alt+Home sleep .5 key alt+g
  choose Templates
  xdotool sleep .4 key ctrl+shift+n sleep .4 key ctrl+a
  xdotool type Letter
  xdotool key Return sleep .6
  test -d "$root/Templates/Letter"
'
