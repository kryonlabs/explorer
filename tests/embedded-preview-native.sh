#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 75 sh -ec '
  mkdir "$ZX_NAMESPACE_ROOT/docs"
  convert -size 240x180 xc:teal "$ZX_NAMESPACE_ROOT/docs/image.png"
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /docs & pid=$!
    trap "kill $pid" EXIT
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" windowsize "$win" 960 640 sleep .9 key Home sleep .7
  }
  check_left() {
    import -window "$win" png:- | convert - -crop 164x260+0+350 -format %c histogram:info:- | grep -i "#008080"
  }
  launch
  xdotool key F12 sleep .8
  point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep -iw sidebar | tail -1 | cut -f7,8)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+5)) click 1 sleep .7
  check_left
  kill "$pid"; wait "$pid" || true
  launch
  check_left
  xdotool key ctrl+b sleep .6
  import -window "$win" png:- | convert - -crop 210x450+745+65 -format %c histogram:info:- | grep -i "#008080"
'
