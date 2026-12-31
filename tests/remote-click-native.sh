#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=C.UTF-8
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py timeout 40 sh -ec '
  . tests/desktop-waits.inc
  mkdir "$HOME/share/Documents/Orchard"
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Documents/" & pid=$!
    trap "kill $pid" EXIT
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win"
    wait_folder Documents
    xdotool key ctrl+2 sleep .5
    point=$(wait_word Orchard head 11)
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+10)) $(($2/2+4))
  }
  launch
  xdotool click 1 sleep .6
  wait_folder Documents
  import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null | grep -i "1 selected"
  xdotool click --repeat 2 --delay 100 1
  wait_folder Orchard
  xdotool key alt+Left
  wait_folder Documents
  xdotool key End sleep .3 key ctrl+shift+d
  wait_copy "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  kill "$pid"; wait "$pid" || true
  trap - EXIT
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"preferences\",1,0,json_object(\"singleClick\",json(\"true\")))"
  launch
  xdotool keydown ctrl click 1 keyup ctrl sleep .5
  wait_folder Documents
  xdotool click 1
  wait_folder Orchard
'
