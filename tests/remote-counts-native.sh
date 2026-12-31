#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  folder="$HOME/share/Documents/Many"
  mkdir "$folder"
  touch "$folder/.hidden"
  (cd "$folder" && seq 512 | xargs touch)
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Documents/" & pid=$!
    trap "kill $pid" EXIT
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1 key ctrl+2 sleep 1.2
  }
  inspect() {
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null
  }
  launch
  if inspect | grep -i "513 items"; then exit 1; fi
  kill "$pid"; wait "$pid" || true
  trap - EXIT
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"preferences\",1,0,json_object(\"serverFolderCounts\",json(\"true\")))"
  launch
  inspect | tee /dev/stderr | grep -i "513 items"
  xdotool key End sleep .3 key ctrl+shift+d sleep 1
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
