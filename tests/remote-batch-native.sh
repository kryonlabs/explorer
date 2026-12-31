#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  cd "$HOME/Downloads"
  echo original > "aaa.txt"
  echo original > "aaa copy.txt"
  echo original > "bbb.txt"
  echo first > "$HOME/share/Documents/aaa.txt"
  echo second > "$HOME/share/Documents/bbb.txt"
  cd - >/dev/null
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+a sleep .3 key ctrl+shift+d sleep 1
  point=$(import -window "$win" png:- | convert - +repage -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep -w Keep | head -1 | cut -f7,8)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1 sleep 2
  cd "$HOME/Downloads"
  cmp "$HOME/share/Documents/aaa.txt" "aaa copy 2.txt"
  cmp "$HOME/share/Documents/bbb.txt" "bbb copy.txt"
  cmp "$HOME/share/Documents/file name.txt" "file name.txt"
  for f in aaa.txt "aaa copy.txt" bbb.txt; do test "$(cat "$f")" = original; done
  rm aaa.txt "aaa copy.txt" "aaa copy 2.txt" bbb.txt "bbb copy.txt"
'
