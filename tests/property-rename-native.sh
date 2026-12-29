#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 32 sh -ec '
  export ZX_NAMESPACE_HOME=/home
  docs="$ZX_NAMESPACE_ROOT/home"
  mkdir "$docs"
  echo original > "$docs/alpha.txt"
  rename() {
    xdotool windowfocus "$win" sleep .85 key Home sleep .25 key alt+Return sleep .55
    if test "$1" = Thunar; then
      dlg=$(xdotool search --sync --onlyvisible --name Properties | head -1)
      xdotool windowfocus "$dlg"
    fi
    xdotool type revised
    xdotool key Return sleep .6
    ls "$docs"
    grep -qx original "$docs/revised.txt"
    test ! -e "$docs/alpha.txt"
  }
  thunar "$docs" &
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  rename Thunar
  thunar -q
  mv "$docs/revised.txt" "$docs/alpha.txt"
  build/explorer & pid=$!
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  rename Explorer
  xdotool key ctrl+z sleep .6
  grep -qx original "$docs/alpha.txt"
  echo busy > "$docs/taken.txt"
  xdotool key F5 sleep .5 key Home sleep .2 key alt+Return sleep .4 type taken
  xdotool key Return sleep .5
  grep -qx busy "$docs/taken.txt"
  grep -qx original "$docs/alpha.txt"
  xdotool key ctrl+a type accepted.md
  xdotool key Return sleep .7
  grep -qx original "$docs/accepted.md"
  xdotool key Home sleep .2 key alt+Return sleep .4 type cancelled
  xdotool key Escape sleep .4
  test -f "$docs/accepted.md"
  test ! -e "$docs/cancelled.md"
  xdotool key Home sleep .2 key alt+Return sleep .4 type stale
  mv "$docs/accepted.md" "$docs/moved.md"
  echo replaced > "$docs/accepted.md"
  xdotool sleep .6 key Return sleep .6
  grep -qx replaced "$docs/accepted.md"
  grep -qx original "$docs/moved.md"
  test ! -e "$docs/stale.md"
  kill "$pid"
'
