#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 22 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -m 700 "$root/a" "$root/b"
  touch "$root/a/.child" "$root/b/file"
  chmod 600 "$root/a/.child" "$root/b/file"
  ln -s ../b "$root/a/link"
  build/explorer & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" key ctrl+a ctrl+shift+e sleep .4 key ctrl+a
  xdotool type 750
  xdotool key --delay 70 Tab Tab Tab Tab Tab Tab Tab Tab Tab Tab space
  sleep .4
  xdotool key Tab ctrl+a
  xdotool type 640
  xdotool key Tab Tab Return
  sleep 1
  stat -c "%a %n" "$root/a" "$root/b" "$root/a/.child" "$root/b/file"
  test "$(stat -c %a "$root/a")" = 750
  test "$(stat -c %a "$root/b")" = 750
  test "$(stat -c %a "$root/a/.child")" = 640
  test "$(stat -c %a "$root/b/file")" = 640
  xdotool key ctrl+z
  sleep 1
  test "$(stat -c %a "$root/a")" = 700
  test "$(stat -c %a "$root/b/file")" = 600
  kill "$pid"
'
