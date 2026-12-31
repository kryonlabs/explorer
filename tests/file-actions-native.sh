#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 36 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/Desktop" "$root/docs/nested"
  echo hello > "$root/docs/nested/needle.txt"
  launch() {
    build/explorer /docs & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep 1
  }
  launch
  kill "$pid"; wait "$pid" || true
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"shortcuts\",1,0,json_object(\"menu.1.parent\",\"F7\",\"menu.1.sendDesktop\",\"F8\",\"menu.1.detach\",\"F11\",\"Alt+ArrowUp\",\"Ctrl+K\",\"Delete\",\"Ctrl+J\",\"Shift+Delete\",\"Ctrl+Y\"))"
  launch
  # Closing Send To with F10 must release the old folder selection for F8.
  xdotool key --delay 210 Home alt+f s F10 sleep .4
  xdotool key ctrl+f sleep .4
  xdotool type needle
  xdotool key Return sleep .8 key Home sleep .3 key F7 sleep .7
  xdotool getwindowname "$win" | grep nested
  xdotool key F8 sleep .8
  test -L "$root/Desktop/needle.txt"
  test ! -L "$root/Desktop/nested"
  xdotool key Delete sleep .5 key ctrl+y sleep .5 key Escape sleep .3
  test -f "$root/docs/nested/needle.txt"
  xdotool key alt+Up sleep .4
  xdotool getwindowname "$win" | grep nested
  xdotool key ctrl+k sleep .5
  xdotool getwindowname "$win" | grep docs
  xdotool key ctrl+t sleep .5 key F11 sleep 1.2
  test "$(xdotool search --onlyvisible --name "File Manager" | wc -l)" = 2
  build/explorer --quit
  wait "$pid"
'
