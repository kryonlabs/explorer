#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  mkdir -p "$HOME/share/Documents/Batch/Notes" "$HOME/Downloads/Batch/Notes"
  echo from-server > "$HOME/share/Documents/Batch/Notes/file"
  echo original > "$HOME/Downloads/Batch/Notes/keep"
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 1.5 key Home sleep .3 key ctrl+shift+d sleep 1
  test ! -e "$HOME/Downloads/Batch/Notes/file"
  point=$(import -window "$win" png:- | convert - +repage -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep -iw merge | head -1 | cut -f7,8)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1 sleep 1
  cmp "$HOME/share/Documents/Batch/Notes/file" "$HOME/Downloads/Batch/Notes/file"
  grep -qx original "$HOME/Downloads/Batch/Notes/keep"
  rm -r "$HOME/Downloads/Batch"
  xdotool key End sleep .3 key ctrl+shift+d sleep 1
'
