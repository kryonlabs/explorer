#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  mkdir "$HOME/share/.hidden"
  echo private > "$HOME/share/.hidden/private.txt"
  build/explorer "$ZX_DAV" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 1.5 key alt+Return sleep 1.2
  import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null | grep -i "19 bytes"
  xdotool key Escape sleep .4 key ctrl+f sleep .4 key ctrl+a
  xdotool type "*.txt"
  xdotool key Return sleep 1.5 key ctrl+a sleep .4 key alt+Return sleep .5
  import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null | grep -i "11 bytes"
  xdotool key Escape sleep .4 key ctrl+shift+d sleep 1.5
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
