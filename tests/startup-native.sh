#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 24 sh -ec '
  . tests/desktop-waits.inc
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/one" "$root/two"
  touch "$root/one/a.txt" "$root/one/b.txt" "$root/two/c.txt"
  app="$PWD/build/explorer"
  launch() {
    "$app" "$@" & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus --sync "$win" sleep 1
  }
  stop() { kill "$pid"; wait "$pid" || true; }
  launch --select /one/b.txt /two/c.txt
  xdotool key Delete
  wait_absent "$root/one/b.txt"
  test -f "$root/one/a.txt"
  xdotool key ctrl+Tab
  wait_folder two
  xdotool key Delete
  wait_absent "$root/two/c.txt"
  stop
  touch "$root/two/c.txt"
  cd "$root/two"
  launch --bulk-rename c.txt ../one/a.txt
  xdotool key Return
  sleep 1
  test -f "$root/two/c-1.txt"
  test -f "$root/one/a-2.txt"
  stop
  touch ./-option.txt
  launch --select -- -option.txt
  xdotool key Delete sleep .7
  wait_absent ./-option.txt
  test -f c-1.txt
  stop
'
