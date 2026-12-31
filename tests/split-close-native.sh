#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 22 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/one" "$root/two"
  build/explorer /one /two & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1 key --delay 160 ctrl+Tab F3 F6 F3 Escape F6 ctrl+Tab
  create() {
    xdotool key ctrl+shift+n sleep .4 key ctrl+a
    xdotool type "$1"
    xdotool key Return sleep .5
    test -d "$root/$2/$1"
  }
  create kept one
  xdotool key --delay 200 F6 F3 Tab Return
  sleep .5
  create remaining two
  xdotool key ctrl+shift+t sleep .4
  create restored one
  kill "$pid"
'
