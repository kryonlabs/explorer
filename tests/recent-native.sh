#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
scenario='
  . tests/desktop-waits.inc
  export ZX_NAMESPACE_ROOT=/ LC_ALL=en_US.UTF-8
  history="$XDG_DATA_HOME/recently-used.xbel"
  trash="$XDG_DATA_HOME/Trash"
  mkdir -p "$HOME/files" "$HOME/target" "$XDG_CONFIG_HOME/Thunar"
  cat > "$XDG_CONFIG_HOME/Thunar/accels.scm" <<END
(gtk_accel_path "<Actions>/ThunarActionManager/cut-2" "F7")
(gtk_accel_path "<Actions>/ThunarActionManager/move-to-trash" "F8")
(gtk_accel_path "<Actions>/ThunarWindow/remove-from-recent" "F11")
END
  prepare() {
    original="$HOME/$app/remember me.txt"
    mkdir -p "$HOME/$app"
    echo original > "$original"
    forgotten="$HOME/$app/forget.txt"
    echo retained > "$forgotten"
    echo "$app" > "$HOME/files/$app.txt"
    /usr/bin/python3 - "$history" "$original" "$forgotten" <<PY
from gi.repository import GLib
from pathlib import Path
import sys
items = GLib.BookmarkFile()
for name in sys.argv[2:]:
    uri = Path(name).as_uri()
    items.set_mime_type(uri, "text/plain")
    items.add_application(uri, "Viewer", "viewer %u")
items.to_file(sys.argv[1])
PY
  }
  visit() {
    xdotool key ctrl+l sleep .35 key ctrl+a type "$1"
    xdotool key Return sleep .8
    if [ "$app" = Explorer ]; then wait_folder "$2"; else xdotool getwindowname "$win" | grep "^$2 "; fi
  }
  select_name() {
    xdotool key ctrl+shift+a sleep .2 key ctrl+s sleep .4
    if [ "$app" = Thunar ]; then
      prompt=$(timeout 5 xdotool search --sync --onlyvisible --name Pattern | head -1)
      test -n "$prompt"
      xdotool windowfocus "$prompt"
    fi
    xdotool key ctrl+a type "$1"
    xdotool key Return sleep .5 windowfocus "$win"
  }
  compare() {
    xdotool windowfocus "$win" sleep .7 key ctrl+a sleep .3 key F11 sleep .3 key F7 sleep .4
    grep -q remember "$history"
    visit "$HOME/target" target
    xdotool key ctrl+v
    wait_absent "$HOME/files/$app.txt"
    grep -qx "$app" "$HOME/target/$app.txt"
    xdotool sleep .6 key ctrl+a sleep .35 key F8
    wait_absent "$HOME/target/$app.txt"
    grep -qx "$app" "$trash/files/$app.txt"
    test -s "$trash/info/$app.txt.trashinfo"
    echo "$app cut, pasted, moved to Trash and ignored Remove from Recent outside Recent"
    visit recent:/// Recent
    xdotool key --delay 180 ctrl+a ctrl+shift+a Delete sleep .6
    grep -qx original "$original"
    grep -q remember "$history"
    grep -q forget "$history"
    select_name forget.txt
    xdotool key F11
    for attempt in $(seq 1 40); do
      if ! grep -q forget "$history"; then break; fi
      sleep .1
    done
    grep -q remember "$history"
    if grep -q forget "$history"; then exit 1; fi
    grep -qx retained "$forgotten"
    select_name "remember me.txt"
    xdotool key shift+Delete sleep .5
    if [ "$app" = Thunar ]; then
      prompt=$(timeout 5 xdotool search --sync --onlyvisible --name "^Attention$" | head -1)
      test -n "$prompt"
      xdotool windowfocus "$prompt" sleep .25
    else
      wait_word permanently tail 11
    fi
    xdotool key Escape sleep .4 windowfocus "$win"
    grep -qx original "$original"
    xdotool key Delete
    wait_absent "$original"
    grep -qx original "$trash/files/remember me.txt"
    test -s "$trash/info/remember me.txt.trashinfo"
    grep -q remember "$history"
    grep -qx retained "$forgotten"
    echo "$app respected Unselect All, forgot one entry, cancelled permanent deletion and trashed only the remaining original"
    if [ "$app" = Explorer ]; then
      xdotool sleep .7 key ctrl+z
      wait_absent "$trash/files/remember me.txt"
      grep -qx original "$original"
      test ! -e "$trash/info/remember me.txt.trashinfo"
      echo "Explorer restored the original from Recent"
    fi
  }
  app=$1
  prepare
  if [ "$app" = Thunar ]; then
    thunar "$HOME/files" &
    win=$(timeout 15 xdotool search --sync --onlyvisible --name "files - Thunar" | head -1)
    test -n "$win"
    compare
    thunar -q
    exit 0
  fi
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" --location "$HOME/files" & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 15 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    wait_folder files
    xdotool windowfocus "$win" sleep .6
  }
  close() { xdotool key ctrl+q; wait "$pid"; trap - EXIT; }
  launch
  close
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"shortcuts\",1,0,json_object(\"menu.2.cut\",\"F7\",\"menu.1.moveToTrash\",\"F8\",\"menu.1.removeRecent\",\"F11\"))"
  launch
  compare
  visit "$HOME/files" files
  xdotool key ctrl+t sleep .4
  visit recent:/// Recent
  xdotool key Home shift+F10 sleep .4 key --delay 120 Home Down Return
  wait_folder Explorer
  xdotool key ctrl+c sleep .3 key ctrl+w
  wait_folder files
  xdotool key ctrl+v
  wait_copy "$original" "$HOME/files/remember me.txt"
  close
'
# Recent needs desktop history in an unrestricted namespace. Give Explorer
# a temporary home, profile and display, separate from the Thunar session.
../../ziran/ziran/tools/private-app timeout 65 sh -ec "$scenario" sh Thunar
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export HOME="$work/home" XDG_DATA_HOME="$work/data" XDG_CONFIG_HOME="$work/config"
export XDG_STATE_HOME="$work/state" XDG_CACHE_HOME="$work/cache"
mkdir -m 700 "$HOME" "$XDG_DATA_HOME" "$XDG_CONFIG_HOME" "$XDG_STATE_HOME" "$XDG_CACHE_HOME"
../../ziran/ziran/tools/private-display timeout 65 sh -ec "$scenario" sh Explorer
