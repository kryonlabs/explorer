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
    win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
    xdotool windowfocus "$win" sleep .7
    xdotool key Home
  }
  expect_preview() {
    for attempt in 1 2 3 4; do
      sleep .4
      text=$(import -window "$win" -gravity East -crop 285x600+0+0 png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6)
      echo "$text"
      if echo "$text" | grep -iq "$1"; then return; fi
    done
    exit 1
  }
  convert -size 321x123 xc:blue "$ZX_NAMESPACE_ROOT/docs/c.png"
  launch
  xdotool key F12
  expect_preview sunflower
  xdotool key ctrl+2 Down
  expect_preview waterfall
  xdotool key End sleep .7
  expect_preview "321.*123"
  import -window "$win" png:- | convert - -gravity South -crop 100%x30+0+0 +repage -resize 250% png:- | tesseract stdin stdout --psm 7 2>/dev/null | grep -E "321.*123"
  kill "$pid"
  wait "$pid" || true
  launch
  expect_preview sunflower
  kill "$pid"
'
