#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 28 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  touch "$root/a.txt" "$root/b.txt"
  echo original > "$root/a.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" & pid=$!
  sleep 2
  xdotool search --onlyvisible --name "File Manager" windowfocus
  xdotool key ctrl+a F2
  sleep 1
  # A destination created after preview must block the entire batch.
  echo occupied > "$root/b-2.txt"
  xdotool key Return
  sleep .5
  test -f "$root/a.txt"
  test -f "$root/b.txt"
  test "$(cat "$root/b-2.txt")" = occupied
  rm "$root/b-2.txt"
  xdotool key Return
  sleep 1
  test -f "$root/a-1.txt"
  test -f "$root/b-2.txt"
  xdotool key ctrl+z
  sleep 1
  test -f "$root/a.txt"
  test -f "$root/b.txt"
  xdotool key Escape Home ctrl+shift+e
  sleep 0.5
  xdotool key ctrl+a
  xdotool type 640
  xdotool key Return
  sleep 1
  test "$(stat -c %a "$root/a.txt")" = 640
  xdotool key Escape Home ctrl+c
  sleep 0.4
  xdotool key ctrl+v
  sleep 0.5
  xdotool key Return
  sleep 1
  test -f "$root/a copy.txt"
  cmp "$root/a.txt" "$root/a copy.txt"
  mkdir "$root/sub"
  echo data > "$root/sub/.hidden"
  xdotool key Escape F5
  sleep 0.5
  xdotool key Home alt+Return
  sleep 0.5
  xdotool key Escape
  xdotool key --delay 100 ctrl+2 ctrl+t ctrl+w ctrl+shift+t F3 F6 F3
  xdotool sleep .4 key --delay 150 Tab Return
  sleep 1
  xdotool key ctrl+q
  wait "$pid"
'
