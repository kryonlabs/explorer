#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 55 sh -ec '
  . tests/desktop-waits.inc
  mkdir "$ZX_NAMESPACE_ROOT/Layouts"
  xfconf-query -c thunar -p /last-toolbar-items --create -t string -s "view-switcher:1,location-bar:1,menu:0,back:0,forward:0,open-parent:0,open-home:0,new-tab:0,new-window:0,toggle-split-view:0,undo:0,redo:0,zoom-out:0,zoom-in:0,zoom-reset:0,view-as-icons:0,view-as-detailed-list:0,view-as-compact-list:0,reload:0,search:0"
  thunar "$ZX_NAMESPACE_ROOT/Layouts" &
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "Layouts - Thunar" | head -1)
  switch_view() {
    xdotool mousemove --window "$win" 19 45 click 1 sleep .45 key --delay 155 "$@" Return sleep .6
  }
  layouts() {
    xdotool windowfocus "$win" sleep .7 key ctrl+1 sleep .45
    switch_view End
    check ThunarCompactView compact
    switch_view Home Down
    check ThunarDetailsView list
    switch_view Home
    check ThunarIconView icons
  }
  check() { xfconf-query -c thunar -p /last-view | grep -Fx "$1"; }
  layouts
  thunar -q
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /Layouts & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    wait_folder Layouts
  }
  launch
  xdotool windowfocus "$win" sleep .7 key ctrl+q
  wait "$pid"
  trap - EXIT
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"toolbar\",1,0,json_array(json_object(\"id\",\"View switcher\",\"visible\",json(\"true\"))))"
  launch
  check() {
    sqlite3 "$db" "select json_extract(text,\"\$.folders[0].view.viewMode\") from app_state where key=\"preferences\"" | grep -Fx "$2"
  }
  layouts
  xdotool key ctrl+q
  wait "$pid"
  trap - EXIT
'
