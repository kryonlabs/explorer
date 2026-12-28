#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 22 sh -ec '
  mkdir "$ZX_NAMESPACE_ROOT/docs"
  echo preview sunflower > "$ZX_NAMESPACE_ROOT/docs/a.txt"
  echo preview waterfall > "$ZX_NAMESPACE_ROOT/docs/b.txt"
  launch() {
    build/explorer --location /docs & pid=$!
    sleep 1
    win=$(xdotool search --onlyvisible --name Explorer | head -1)
    xdotool windowfocus "$win"
    xdotool key Home
  }
  readpane() {
    sleep .5
    import -window "$win" -gravity East -crop 285x600+0+0 png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6
  }
  launch
  xdotool key F12
  readpane | tee /dev/stderr | grep -iq sunflower
  xdotool key ctrl+2 Down
  readpane | tee /dev/stderr | grep -iq waterfall
  kill "$pid"
  wait "$pid" || true
  launch
  readpane | tee /dev/stderr | grep -iq sunflower
  kill "$pid"
'
