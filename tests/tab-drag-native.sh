#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 20 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/one" "$root/two" "$root/three"
  build/explorer /one /two /three & pid=$!
  sleep 1.5
  win=$(xdotool search --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .3
  drag() {
    xdotool mousemove --window "$win" 200 91 mousedown 1 sleep .1 mousemove --window "$win" 238 91 sleep .1 mousemove --window "$win" "$1" 91 sleep .3 mouseup 1 sleep .5
  }
  check() {
    xdotool key "$1" sleep .3 key ctrl+shift+n sleep .3 key ctrl+a
    xdotool type "$2"
    xdotool key Return sleep .5
    test -d "$root/$3/$2"
  }
  drag 376
  check alt+1 first two
  check alt+2 second three
  check alt+3 last one
  xdotool key F3 sleep .6
  width=$(xdotool getwindowgeometry --shell "$win" | sed -n "s@^WIDTH=@@p")
  drag $(((width+170)/2+30))
  check alt+1 transferred two
  xdotool key F6 sleep .3
  check alt+1 remaining three
  kill "$pid"
'
