#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 24 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  touch "$root/a" "$root/b"
  chmod 600 "$root/a"
  chmod 754 "$root/b"
  build/explorer & pid=$!
  trap "kill $pid || true" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1 key ctrl+a ctrl+shift+e sleep .5
  xdotool key --delay 85 Tab Tab Tab Tab Tab space
  xdotool key --delay 85 shift+Tab shift+Tab shift+Tab shift+Tab shift+Tab Return sleep .7
  modes() {
    stat -c "%a %n" "$root/a" "$root/b"
    test "$(stat -c %a "$root/a")" = "$1"
    test "$(stat -c %a "$root/b")" = "$2"
  }
  modes 620 774
  xdotool key ctrl+z sleep .7
  modes 600 754
  xdotool key ctrl+shift+z sleep .7
  modes 620 774
'
