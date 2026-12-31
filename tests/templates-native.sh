#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 36 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  build/explorer & pid=$!
  trap "kill $pid || true" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .3 sleep .9 key alt+g
  . tests/desktop-waits.inc
  xdotool sleep .3 key e
  xdotool sleep .4 key Escape sleep .3
  test ! -e "$root/Templates"
  xdotool key alt+g
  xdotool sleep .3 key e
  point=$(wait_word explanation head 11)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+5)) click 1
  xdotool key --delay 175 Tab Tab Return sleep .7
  test -d "$root/Templates"
  xdotool key alt+Home sleep .5 key alt+g
  xdotool sleep .3 key e
  xdotool sleep .4 key ctrl+shift+n sleep .4 key ctrl+a
  xdotool type Letter
  xdotool key Return sleep .6
  test -d "$root/Templates/Letter"
'
