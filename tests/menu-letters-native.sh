#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 95 sh -ec '
  . tests/desktop-waits.inc
  mkdir -p "$ZX_NAMESPACE_ROOT/Parent/Child" "$XDG_CONFIG_HOME/Thunar"
  echo "(gtk_accel_path \"<Actions>/Thunarwindow/menu\" \"F8\")" > "$XDG_CONFIG_HOME/Thunar/accels.scm"
  touch "$ZX_NAMESPACE_ROOT/Parent/Child/readme" "$ZX_NAMESPACE_ROOT/Parent/Child/other"
  keys() { xdotool windowfocus "$win" key --delay 205 "$@" sleep .5; }
  views() {
    keys alt+v c
    check_view ThunarCompactView compact
    keys alt+v l
    check_view ThunarDetailsView list
    keys alt+v i
    check_view ThunarIconView icons
  }
  menus() {
    # Thunar puts New Tab first in File and Open Parent first in Go.
    keys alt+f Home Return ctrl+w
    folder Child
    keys alt+g Home Return
    folder Parent
    keys alt+g b
    folder Child
    keys alt+g p
    folder Parent
    keys alt+g b
    folder Child
    keys Home alt+e r
    dialog Rename Rename
    keys Escape
    keys alt+e e
    dialog Preferences Preferences
    keys alt+h a
    dialog "[Aa]bout [Tt]hunar" portable
    keys alt+e b
    dialog "Select by Pattern" pattern
  }
  thunar "$ZX_NAMESPACE_ROOT/Parent/Child" &
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "Child - Thunar" | head -1)
  check_view() { xfconf-query -c thunar -p /last-view | grep -Fx "$1"; }
  folder() { xdotool getwindowname "$win" | grep -Fx "$1 - Thunar"; }
  dialog() {
    target=$(timeout 5 xdotool search --sync --onlyvisible --name "$1" | head -1)
    xdotool getwindowname "$target" | grep "$1"
    xdotool windowfocus "$target" key Escape sleep .4
  }
  sleep .8
  views
  menus
  keys alt+f f
  dialog "Create New Folder" folder
  keys ctrl+m
  keys F8 h a
  dialog "[Aa]bout [Tt]hunar" portable
  thunar -q
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /Parent/Child & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    wait_folder Child
    sleep .75
  }
  launch
  check_view() {
    sqlite3 "$XDG_DATA_HOME/ziran/explorer/data.db" "select json_extract(text,\"\$.folders[0].view.viewMode\") from app_state where key=\"preferences\"" | grep -Fx "$2"
  }
  folder() { wait_folder "$1"; }
  dialog() { wait_word "$2" head 11; keys Escape; }
  views
  menus
  keys alt+f f
  xdotool key ctrl+a type letters
  xdotool key Return
  wait_created "$ZX_NAMESPACE_ROOT/Parent/Child/letters"
  keys ctrl+q
  wait "$pid"
  trap - EXIT
  sqlite3 "$XDG_DATA_HOME/ziran/explorer/data.db" "insert or replace into app_state values(\"main\",\"shortcuts\",1,0,json_object(\"menu.application\",\"F8\"))"
  launch
  keys ctrl+m
  keys F8 h a
  dialog "[Aa]bout [Tt]hunar" portable
  keys F8 g p
  wait_folder Parent
  keys ctrl+q
  wait "$pid"
  trap - EXIT
'
