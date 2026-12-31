#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 30 sh -ec '
  root=$ZX_NAMESPACE_ROOT
  mkdir -p "$root/Examples/Inside"
  cd "$root/Examples"
  printf first > sparse
  printf second > Inside/second
  truncate -s 16777216 sparse Inside/second
  ln Inside/second Inside/also
  ln -s ../sparse Inside/link
  blocks=$(stat -c %b sparse)
  test "$blocks" -gt 0
  test "$(stat -c %b Inside/second)" = "$blocks"
  test "$(stat -c %b Inside/link)" = 0
  cd - >/dev/null
  build/explorer /Examples & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1
  check_sizes() {
    xdotool key "$1" sleep .25 key alt+Return sleep .65
    lines=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 2>/dev/null | grep -i size)
    echo "$lines"
    echo "$lines" | tr -d ", " | grep -i "size:.*$2bytes"
    echo "$lines" | tr -d ", " | grep -i "sizeondisk:.*$(($3 * blocks * 512))bytes"
    xdotool key Escape sleep .3
  }
  check_sizes End 16777216 1
  check_sizes Home 33554441 2
  check_sizes ctrl+a 50331657 3
'
