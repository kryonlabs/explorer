#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  "${EXPLORER_BIN:-build/explorer}" "$ZX_DAV" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+2 sleep .6
  words() {
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12
  }
  row=$(words | grep -iw Documents | tail -1)
  set -- $row
  test "$1" -gt 340
  xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+6)) mousedown 1 sleep .12 mousemove_relative 26 0 sleep .2 mousemove --window "$win" 48 84 sleep .25 mouseup 1 sleep .7
  xdotool key alt+Home sleep .8
  list=$(words)
  row=$(echo "$list" | grep -iw Documents | awk "\$1<340" | tail -1)
  set -- $row
  xdotool mousemove --window "$win" 72 $(($2/2+6)) click 1 sleep 1.8
  xdotool getwindowname "$win" | grep Documents
  xdotool key Home sleep .3 key ctrl+shift+d sleep 1.2
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
