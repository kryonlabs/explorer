#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 40 sh -ec '
  . tests/desktop-waits.inc
  mkdir "$ZX_NAMESPACE_ROOT/Grid"
  (cd "$ZX_NAMESPACE_ROOT/Grid" && touch $(seq 101 180))
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Grid & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" windowsize "$win" 960 640
  wait_folder Grid
  check() {
    echo clear | xclip -selection clipboard
    xdotool key ctrl+c sleep .4
    timeout 3 xclip -selection clipboard -t text/uri-list -o > "$HOME/uris"
    got=$(tr -d "\r" < "$HOME/uris" | sed "s|.*/||" | sort | paste -sd,)
    echo "Selected $got, expected $1"
    test "$got" = "$1"
  }
  drag() {
    xdotool mousemove --window "$win" "$1" "$2" mousedown 1 sleep .15 mousemove_relative -- -8 0 sleep .15 mousemove --window "$win" "$3" "$4" sleep .3 mouseup 1 sleep .25
  }
  # All three starts are inside populated cells, well away from their edges.
  xdotool key ctrl+1 sleep 1.2
  drag 283 100 375 215
  check 102,107
  xdotool mousemove --window "$win" 235 107 click 1 sleep .25
  check 101
  xdotool key ctrl+2 sleep .6
  drag 388 116 237 170
  check 101,102,103
  xdotool key ctrl+3 sleep .6
  drag 305 85 210 142
  check 101,102,103
'
