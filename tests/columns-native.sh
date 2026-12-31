#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 40 sh -ec '
  . tests/desktop-waits.inc
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/docs"
  touch "$root/docs/example.txt"
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /docs & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    wait_folder docs
    xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .4 key ctrl+2 sleep .5
  }
  wait_size() {
    for n in 1 2 3 4 5 6; do
      point=$(wait_word Size)
      size_x=${point%%[[:space:]]*}
      if test $((size_x/2)) "$1" "$2"; then return 0; fi
      sleep .2
    done
    echo "Expected Size position $1 $2, saw $((size_x/2))" >&2
    return 1
  }
  launch
  point=$(wait_word Size)
  set -- $point
  echo "Size at $*"
  x=499; y=$(($2/2+6))
  xdotool mousemove --window "$win" "$x" "$y" sleep .2 mousedown 1 sleep .35 mousemove --window "$win" $((x-65)) "$y" sleep .3 mouseup 1 sleep .5
  wait_size -lt $((x+30))
  echo "Resized at $point"
  kill "$pid"; wait "$pid" || true
  launch
  wait_size -lt $((x+30))
  before=$((size_x/2))
  xdotool mousemove --window "$win" 285 "$y" click 3 sleep .4
  press() {
    point=$(wait_word "$1" head 6 any "${2:-}")
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+8)) $(($2/2+6)) click 1 sleep .5
  }
  press Automatically
  # The grid of disabled controls confuses whole-window text recognition.
  press Done 960x110+0+0
  wait_size -gt $((before+35))
  echo "Automatic size at $point"
  kill "$pid"; wait "$pid" || true
  launch
  wait_size -gt $((before+35))
  kill "$pid"
'
