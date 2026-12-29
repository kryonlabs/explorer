#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  echo original > "$HOME/Downloads/file name.txt"
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+a sleep .3 key ctrl+shift+d sleep 1
  point=$(import -window "$win" png:- | convert - +repage -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep -iw Replace | tail -1 | cut -f7,8)
  set -- $point
  test "$(cat "$HOME/Downloads/file name.txt")" = original
  xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1 sleep 1
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
