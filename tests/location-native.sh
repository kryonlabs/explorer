#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 24 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/alpha" "$root/alpine" "$root/two-words"
  build/explorer & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win"
  location() {
    xdotool key ctrl+l
    sleep .2
    xdotool key ctrl+a
    xdotool type "$1"
    sleep .3
  }
  marker() {
    sleep .3
    xdotool key ctrl+shift+n
    sleep .2
    xdotool key ctrl+a
    xdotool type "$1"
    xdotool key Return
    sleep .4
    test -d "$root/$2/$1"
  }
  location /tw
  xdotool key Tab
  sleep .3
  xdotool key Return
  marker unique two-words
  location ../al
  xdotool key Down Down Return
  marker selected alpine
  location "~/al"
  xdotool key Down Escape
  marker cancelled alpine
  location "~/alph"
  xdotool key Tab
  sleep .3
  xdotool key Return
  marker expanded alpha
  location /al
  xdotool key Down
  sleep .2
  xdotool mousemove --window "$win" 510 126 click 1
  marker clicked alpine
  location /al
  xdotool key Tab
  sleep .2
  xdotool type ha
  xdotool key Return
  marker shared alpha
  location file:///two%2Dwords
  xdotool key Return
  marker uri two-words
  xdotool key slash sleep .25 type alpha
  xdotool key Return
  marker absolute alpha
  xdotool key asciitilde sleep .25 type /alpine
  xdotool key Return
  marker relative alpine
  kill "$pid"
'
