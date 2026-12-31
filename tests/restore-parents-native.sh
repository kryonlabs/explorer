#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 30 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  folder="$root/outer/inner"
  mkdir -p "$folder"
  echo original > "$folder/a.txt"
  echo second > "$folder/b.txt"
  build/explorer /outer/inner & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  sleep 1
  win=$(xdotool search --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" key ctrl+a sleep .3 key Delete sleep .9
  xdotool key ctrl+l sleep .3 key ctrl+a
  xdotool type trash:///
  xdotool key Return sleep .8
  rmdir "$folder" "$root/outer"
  restore() {
    xdotool key Home ctrl+a sleep .3 key shift+F10 sleep .4
    xdotool key --delay 110 Home Down Return sleep .6
  }
  restore
  xdotool key Escape sleep .3
  test ! -e "$root/outer"
  restore
  xdotool key Tab Return sleep 1.2
  test "$(cat "$folder/a.txt")" = original
  test "$(cat "$folder/b.txt")" = second
  xdotool getwindowname "$win" | grep -i inner
  xdotool key ctrl+z sleep 1
  test ! -e "$root/outer"
  xdotool key ctrl+shift+z sleep 1
  test "$(cat "$folder/a.txt")" = original
  test "$(cat "$folder/b.txt")" = second
  echo later > "$folder/.extra"
  xdotool key ctrl+z sleep 1
  test ! -e "$folder/a.txt"
  test ! -e "$folder/b.txt"
  test "$(cat "$folder/.extra")" = later
'
