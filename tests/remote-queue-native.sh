#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  mkdir "$HOME/share/Documents/Batch"
  for n in $(seq 1 5000); do echo "$n" > "$HOME/share/Documents/Batch/item$n"; done
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  choose() {
    point=$(import -window "$win" png:- | convert - +repage -resize 160% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep -iw "$1" | head -1 | cut -f7,8)
    test -n "$point"
    set -- $point
    xdotool mousemove --window "$win" $(($1*5/8+6)) $(($2*5/8+5)) click 1 sleep .3
  }
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1.5 key Home sleep .3 key ctrl+shift+d sleep .2 key alt+e sleep .3
  choose operations
  choose pause
  count=$(ls "$HOME/Downloads/Batch" | wc -l)
  test "$count" -lt 5000
  xdotool key Escape sleep .3 key End sleep .3 key ctrl+shift+d sleep .5 key alt+e sleep .3
  choose operations
  test ! -e "$HOME/Downloads/file name.txt"
  choose remove
  xdotool key Escape sleep .3 key ctrl+shift+d sleep .5 key alt+e sleep .3
  choose operations
  test ! -e "$HOME/Downloads/file name.txt"
  choose cancel
  sleep 1
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  test "$(ls "$HOME/Downloads/Batch" | wc -l)" -eq "$count"
  rm -r "$HOME/Downloads/Batch"
'
