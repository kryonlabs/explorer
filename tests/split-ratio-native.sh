#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 25 sh -ec '
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  ratio() {
    sqlite3 "$db" "select * from app_state" | grep "^main|split-ratio|" | cut -d"|" -f5
  }
  build/explorer / & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep .8 key F3 sleep .6
  width=$(xdotool getwindowgeometry --shell "$win" | sed -n "s@^WIDTH=@@p")
  middle=$(((width+170)/2))
  xdotool mousemove --window "$win" "$middle" 300 mousedown 1 sleep .2 mousemove --window "$win" $((middle+90)) 300 sleep .2 mouseup 1 sleep .3
  dragged=$(ratio)
  echo "After drag $dragged"
  test "$dragged" -gt 55
  divider=$((174+(width-178)*dragged/100))
  xdotool mousemove --window "$win" "$divider" 300 click 1 sleep .65
  test "$(ratio)" = "$dragged"
  xdotool click --repeat 2 --delay 100 1 sleep .4
  test "$(ratio)" = 50
  xdotool mousemove --window "$win" "$middle" 300 click 1 sleep .2 key Left sleep .3
  test "$(ratio)" = 45
  xdotool key Home sleep .3
  test "$(ratio)" = 50
'
