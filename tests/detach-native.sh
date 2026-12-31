#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 16 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/one" "$root/two"
  build/explorer /one /two & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" mousemove --window "$win" 205 91 click 3
  sleep .4
  xdotool key --delay 120 Home Down Down Return
  sleep 1
  other=$(xdotool search --onlyvisible --name "File Manager" | grep -vx "$win" | head -1)
  test -n "$other"
  create() {
    xdotool windowfocus "$1" key ctrl+shift+n
    sleep .3
    xdotool key ctrl+a
    xdotool type "$2"
    xdotool key Return
    sleep .6
    test -d "$root/$3/$2"
  }
  create "$other" detached one
  xdotool key ctrl+q
  sleep .4
  create "$win" remaining two
  kill "$pid"
'
