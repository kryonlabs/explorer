#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 32 sh -ec '
  mkdir "$ZX_NAMESPACE_ROOT/Pictures"
  convert -size 600x600 xc:teal "$ZX_NAMESPACE_ROOT/Pictures/photo.png"
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /Pictures & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep 1
  }
  launch
  kill "$pid"; wait "$pid" || true
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  tools=""
  for id in "Zoom in" "Zoom out" "Normal size" "View switcher" "New folder" "New window" Location; do
    tools="$tools,json_object(\"id\",\"$id\",\"visible\",json(\"true\"))"
  done
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"toolbar\",1,0,json_array(${tools#,}))"
  launch
  click() { xdotool mousemove --window "$win" "$1" 48 click 1 sleep .5; }
  pixels() {
    import -window "$win" png:- | convert - -format %c histogram:info:- | awk "/#008080/ {print int(\$1)}"
  }
  xdotool key ctrl+1 sleep .4 key ctrl+0 sleep .6
  original=$(pixels)
  test "$original" -gt 2000
  click 22
  test "$(pixels)" -gt "$original"
  click 58
  test "$(pixels)" -eq "$original"
  click 58
  test "$(pixels)" -lt "$original"
  click 94
  test "$(pixels)" -eq "$original"
  click 130
  xdotool key --delay 140 Home Down Return sleep .6
  test "$(pixels)" -lt "$original"
  click 166
  xdotool key ctrl+a
  xdotool type album
  xdotool key Return sleep .6
  test -d "$ZX_NAMESPACE_ROOT/Pictures/album"
  click 202
  sleep .8
  test "$(xdotool search --onlyvisible --name "File Manager" | wc -l)" = 2
  "${EXPLORER_TEST_BINARY:-build/explorer}" --quit
  wait "$pid"
'
