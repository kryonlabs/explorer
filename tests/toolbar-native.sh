#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  mkdir -p "$ZX_NAMESPACE_ROOT/sub/deeper"
  "${EXPLORER_TEST_BINARY:-build/explorer}" --location /sub/deeper & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .3
  xdotool mousemove --window "$win" 130 48 click 3
  sleep .5
  click() { xdotool mousemove --window "$win" "$1" "$2" click 1; sleep .2; }
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  check() {
    actual=$(sqlite3 "$db" "select group_concat(json_extract(json_each.value, \"\$.id\") || json_extract(json_each.value, \"\$.visible\")) from app_state, json_each(app_state.text) where app_state.key=\"toolbar\" and json_each.key < 5")
    echo "$actual"
    test "$actual" = "Menu0,Back0,Forward1,$1"
  }
  # Thunar selects Menu first. Space toggles the focused checkbox immediately.
  xdotool key --delay 170 space Down space sleep .4
  check Up1,Home1
  # Select the label without toggling it. Both move controls follow Home.
  click 350 264
  check Up1,Home1
  click 620 165
  check Home1,Up1
  click 620 205
  check Up1,Home1
  click 620 165
  check Home1,Up1
  # Default Order keeps Back hidden and Home selected.
  click 620 245
  check Up1,Home1
  click 620 165
  check Home1,Up1
  # Location can be hidden independently of the other buttons.
  click 350 264
  xdotool key Home sleep .2 key --repeat 17 --delay 150 Down sleep .2 key space sleep .4
  test "$(sqlite3 "$db" "select json_extract(text, \"\$[17].visible\") from app_state where key=\"toolbar\"")" = 0
  xdotool key Escape sleep .3
  kill "$pid"
  wait "$pid" || true
  "${EXPLORER_TEST_BINARY:-build/explorer}" --location /sub/deeper & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .3
  click 57 48
  xdotool key ctrl+shift+n
  sleep .3
  xdotool key ctrl+a
  xdotool type toolbar-home
  xdotool key Return
  sleep .5
  test -d "$ZX_NAMESPACE_ROOT/toolbar-home"
  kill "$pid"
'
