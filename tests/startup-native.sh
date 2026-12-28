#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 24 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/one" "$root/two"
  touch "$root/one/a.txt" "$root/one/b.txt" "$root/two/c.txt"
  launch() {
    build/explorer "$@" & pid=$!
    sleep 1
    win=$(xdotool search --onlyvisible --name Explorer | head -1)
    xdotool windowfocus "$win"
  }
  stop() { kill "$pid"; wait "$pid" || true; }
  launch --select /one/b.txt /two/c.txt
  xdotool key Delete
  sleep .6
  test -f "$root/one/a.txt"
  test ! -e "$root/one/b.txt"
  xdotool key ctrl+Tab Delete
  sleep .6
  test ! -e "$root/two/c.txt"
  stop
  touch "$root/two/c.txt"
  launch --bulk-rename /two/c.txt /one/a.txt
  xdotool key Return
  sleep 1
  test -f "$root/two/c-1.txt"
  test -f "$root/one/a-2.txt"
  stop
'
