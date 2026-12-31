#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  app=${EXPLORER_BIN:-build/explorer}
  launch() {
    "$app" "$1" & pid=$!
    trap "kill $pid" EXIT
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep 1.3
  }
  launch "${ZX_DAV}Documents/"
  xdotool key ctrl+d sleep .5 key Home sleep .3 key ctrl+shift+d sleep 1
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  kill "$pid"; wait "$pid" || true
  trap - EXIT
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"preferences\",1,0,json_object(\"pathbar\",json(\"true\")))"
  mkdir -p "$HOME/Parent/Child"
  echo payload > "$HOME/Parent/Child/send.txt"
  launch "$HOME/Parent/Child"
  xdotool key ctrl+2 sleep .6
  words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep "^5" | cut -f7,8,12)
  echo "$words" | tail -45
  point() {
    set -- $(echo "$words" | grep -i "$1" | head -1)
    echo $(($1/2+5)) $(($2/2+5))
  }
  drag() {
    # Grab the icon in the only Details row. The filename can merge with the icon in OCR.
    xdotool mousemove --window "$win" 217 122 mousedown 1 sleep .15 mousemove_relative 24 0 sleep .2 mousemove --window "$win" "$1" "$2" sleep .3 mousemove_relative 2 0 sleep .2 mouseup 1 sleep 1.1
  }
  drag $(point Parent)
  cmp "$HOME/Parent/Child/send.txt" "$HOME/Parent/send.txt"
  drag $(point Documents)
  cmp "$HOME/Parent/Child/send.txt" "$HOME/share/Documents/send.txt"
  drag $(point 127.0)
  cmp "$HOME/Parent/Child/send.txt" "$HOME/share/send.txt"
  xdotool mousemove --window "$win" $(point Parent) click 2 sleep .7
  xdotool getwindowname "$win" | grep Parent
  xdotool key ctrl+w sleep .5
  xdotool getwindowname "$win" | grep Child
'
