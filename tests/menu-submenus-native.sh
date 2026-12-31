#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=C.UTF-8
exec ../../ziran/ziran/tools/private-app timeout 75 sh -ec '
  . tests/desktop-waits.inc
  mkdir "$ZX_NAMESPACE_ROOT/MenuTest"
  printf large > "$ZX_NAMESPACE_ROOT/MenuTest/alpha"
  printf x > "$ZX_NAMESPACE_ROOT/MenuTest/zulu"
  keys() { xdotool windowfocus "$win" key --delay 230 "$@" sleep .45; }
  setting() {
    if [ "$app" = Thunar ]; then
      actual=$(xfconf-query -c thunar -p "/$1")
      expected=$2
    else
      actual=$(sqlite3 "$XDG_DATA_HOME/ziran/explorer/data.db" "select json_extract(text, \"\$.$3\") from app_state where key=\"preferences\"")
      expected=$4
    fi
    echo "$app $1 $actual (expected $expected)"
    test "$actual" = "$expected"
  }
  first() {
    keys Home F2
    if [ "$app" = Thunar ]; then
      dialog=$(timeout 5 xdotool search --sync --onlyvisible --name Rename | head -1)
      xdotool windowfocus "$dialog"
    fi
    xdotool key ctrl+c sleep .3
    name=$(timeout 3 xclip -selection clipboard -o)
    echo "$app first file $name (expected $1)"
    test "$name" = "$1"
    xdotool key Escape sleep .3
  }
  exercise() {
    xdotool windowsize "$win" 960 640 mousemove --window "$win" 875 550 windowfocus "$win" sleep .9
    keys alt+v Down Down Right Home Return
    setting last-location-bar ThunarLocationButtons locationBar buttons
    keys alt+v Down Down Right End Return
    setting last-location-bar ThunarLocationEntry locationBar entry
    keys alt+v s t
    setting last-side-pane THUNAR_SIDEPANE_TYPE_TREE tree 1
    keys alt+v s s
    setting last-side-pane THUNAR_SIDEPANE_TYPE_SHORTCUTS tree 0
    keys alt+v g s
    first zulu
    keys alt+v g d
    first alpha
  }
  app=Thunar
  thunar "$ZX_NAMESPACE_ROOT/MenuTest" &
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "MenuTest - Thunar" | head -1)
  exercise
  thunar -q
  app=Explorer
  "${EXPLORER_TEST_BINARY:-build/explorer}" /MenuTest & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  wait_folder MenuTest
  exercise
'
