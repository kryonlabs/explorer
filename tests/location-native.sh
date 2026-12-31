#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 55 sh -ec '
  . tests/desktop-waits.inc
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/alpha" "$root/alpine" "$root/two-words" "$root/space #100%"
  "${EXPLORER_TEST_BINARY:-build/explorer}" & pid=$!
  sleep 1
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus --sync "$win"
  location() {
    xdotool key ctrl+l
    sleep .2
    xdotool key ctrl+a
    xdotool type "$1"
    sleep .3
  }
  marker() {
    wait_folder "${2##*/}"
    xdotool key ctrl+shift+n
    sleep .2
    xdotool key ctrl+a
    xdotool type "$1"
    xdotool key Return
    wait_created "$root/$2/$1"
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
  location file://localhost/space%20
  xdotool key Tab sleep .3 key Return
  marker completed "space #100%"
  location file:///space%20%23100%25/com
  xdotool key Tab sleep .3 key Return
  marker nested "space #100%/completed"
  xdotool key slash sleep .25 type alpha
  xdotool key Return
  marker absolute alpha
  xdotool key asciitilde sleep .25 type /alpine
  xdotool key Return
  marker relative alpine
  kill "$pid"
'
