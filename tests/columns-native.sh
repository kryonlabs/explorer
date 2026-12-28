#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 26 sh -ec '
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
  kill "$pid"
'
