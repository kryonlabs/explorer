#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 40 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/one" "$root/two"
  launch() {
    build/explorer "$@" & pid=$!
    sleep 1
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .4
  }
  stop() { kill "$pid"; wait "$pid" || true; }
  launch /one /two
  xdotool key --delay 180 ctrl+Tab F3 F6 ctrl+l
  sleep .3
  xdotool key ctrl+a
  xdotool type /one
  xdotool key Return
  sleep .5
  xdotool key alt+e
  sleep .3
  y=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i Preferences | head -1 | cut -f8)
  test -n "$y"
  xdotool mousemove --window "$win" 81 $((y/2+6)) click 1
  sleep .5
  row=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep Reopen | cut -f8)
  test -n "$row"
  xdotool mousemove --window "$win" 345 $((row/2+7)) click 1
  sleep .7
  stop
  launch
  create() {
    xdotool key ctrl+shift+n
    sleep .3
    xdotool key ctrl+a
    xdotool type "$1"
    xdotool key Return
    sleep .5
    test -d "$root/$2/$1"
  }
  create right one
  xdotool key F6
  sleep .3
  create left two
  xdotool key ctrl+Tab
  sleep .3
  create other one
  stop
  launch /two
  create explicit two
  stop
'
