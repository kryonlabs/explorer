#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  echo upload > "$HOME/Downloads/report.txt"
  echo download > "$HOME/share/incoming.txt"
  build/explorer "$HOME/Downloads" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1 key --delay 200 ctrl+2 F3 F6 ctrl+l sleep .4 key ctrl+a
  xdotool type "$ZX_DAV"
  xdotool key Return sleep 2 key ctrl+2 sleep .4
  words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12)
  echo "$words" | tail -24
  row() {
    point=$(echo "$words" | grep -i "$1" | tail -1)
    set -- $point
    test "$1" -gt 1100
    echo $(($2/2+5))
  }
  drag() {
    xdotool mousemove --window "$win" "$1" "$2" mousedown 1 sleep .15 mousemove_relative 26 0 sleep .2 mousemove --window "$win" "$3" "$4" sleep .25 mousemove_relative 2 0 sleep .15 mouseup 1 sleep 1.3
  }
  y=$(row Docume)
  drag 245 154 656 "$y"
  cmp "$HOME/Downloads/report.txt" "$HOME/share/Documents/report.txt"
  test ! -e "$HOME/share/report.txt"
  y=$(row incomin)
  drag 656 "$y" 310 390
  cmp "$HOME/share/incoming.txt" "$HOME/Downloads/incoming.txt"
  xdotool key --delay 200 F6 ctrl+l sleep .3 key ctrl+a
  xdotool type "${ZX_DAV}Documents/"
  xdotool key Return sleep 1.5 key Home sleep .3 key ctrl+shift+d sleep 1
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  unlink "$HOME/Downloads/incoming.txt"
  unlink "$HOME/Downloads/report.txt"
'
