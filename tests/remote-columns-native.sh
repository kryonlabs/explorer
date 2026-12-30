#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  echo x > "$HOME/share/Documents/zzz.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+2 sleep .7
  words=$(import -window "$win" png:- | convert - +repage -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep "^5" | cut -f7,8,12)
  echo "$words" | grep -iw Modified
  echo "$words" | grep -iw Type
  point=$(echo "$words" | grep -iw Size | head -1)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+6)) click 1 sleep .6 key Home sleep .3 key ctrl+shift+d sleep 1
  cmp "$HOME/share/Documents/zzz.txt" "$HOME/Downloads/zzz.txt"
  rm "$HOME/Downloads/zzz.txt"
  xdotool click 1 sleep .6 key Home sleep .3 key ctrl+shift+d sleep 1
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
