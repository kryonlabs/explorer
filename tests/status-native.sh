#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 30 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/docs"
  printf abcdef > "$root/docs/example.txt"
  touch "$root/docs/.private"
  start() {
    build/explorer /docs & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep 1
    height=$(xdotool getwindowgeometry --shell "$win" | sed -n "s/^HEIGHT=//p")
  }
  read_status() {
    import -window "$win" png:- | convert - -gravity South -crop x30+0+0 +repage -resize 250% png:- | tesseract stdin stdout --psm 7 2>/dev/null
  }
  wait_status() {
    for attempt in 1 2 3 4 5 6; do
      text=$(read_status)
      if printf "%s\n" "$text" | grep -i "$1"; then return 0; fi
      sleep .2
    done
    echo "Expected $1 in the status bar, saw $text" >&2
    return 1
  }
  start
  wait_status hidden
  xdotool key Home sleep .5
  wait_status "6 bytes"
  xdotool mousemove --window "$win" 60 $((height-13)) click 3 sleep .4 key Home Return sleep .6
  wait_status selected
  if read_status | grep -i example; then exit 1; fi
  xdotool key ctrl+q
  wait "$pid"
  start
  xdotool key Home sleep .5
  wait_status selected
  if read_status | grep -i example; then exit 1; fi
  kill "$pid"
'
