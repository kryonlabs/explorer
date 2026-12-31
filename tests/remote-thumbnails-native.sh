#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  convert -size 768x192 xc:teal "$HOME/share/Documents/zzz.png"
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Documents/" & pid=$!
    trap "kill $pid" EXIT
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep 1.5 key ctrl+1 sleep .8
  }
  teal() {
    import -window "$win" png:- | convert - -format %c histogram:info:- | grep -i "#008080"
  }
  launch
  if teal; then exit 1; fi
  kill "$pid"; wait "$pid" || true
  trap - EXIT
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"preferences\",1,0,json_object(\"serverThumbnails\",json(\"true\"),\"singleClick\",json(\"true\"),\"hover\",500))"
  launch
  teal
  xdotool key ctrl+2 sleep .7
  teal
  xdotool key ctrl+3 sleep .7
  teal
  test -z "$(ls -A "$HOME/Downloads")"
  # Leaving the image before the delay expires must keep the text file selected.
  xdotool mousemove --window "$win" 250 246 sleep .9 mousemove --window "$win" 250 274 sleep .1 mousemove --window "$win" 690 400 sleep .7 key ctrl+shift+d sleep 1
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
