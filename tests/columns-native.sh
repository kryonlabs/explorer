#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 40 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/docs"
  touch "$root/docs/example.txt"
  launch() {
    build/explorer /docs & pid=$!
    sleep 1
    win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
    xdotool windowfocus "$win" sleep .4 key ctrl+2 sleep .5
  }
  size() {
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i Size | head -1 | cut -f7,8
  }
  launch
  set -- $(size)
  echo "Size at $*"
  x=499; y=$(($2/2+6))
  xdotool mousemove --window "$win" "$x" "$y" mousedown 1 sleep .2 mousemove --window "$win" $((x-65)) "$y" sleep .3 mouseup 1 sleep .5
  set -- $(size)
  echo "Resized at $*"
  test $(($1/2)) -lt $((x+30))
  kill "$pid"; wait "$pid" || true
  launch
  set -- $(size)
  test $(($1/2)) -lt $((x+30))
  before=$(($1/2))
  xdotool mousemove --window "$win" 285 "$y" click 3 sleep .4
  locate() {
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i "$1" | head -1 | cut -f7,8
  }
  press() {
    set -- $(locate "$1")
    xdotool mousemove --window "$win" $(($1/2+8)) $(($2/2+6)) click 1 sleep .5
  }
  press Automatically
  press Done
  set -- $(size)
  echo "Automatic size at $*"
  test $(($1/2)) -gt $((before+35))
  kill "$pid"; wait "$pid" || true
  launch
  set -- $(size)
  test $(($1/2)) -gt $((before+35))
  kill "$pid"
'
