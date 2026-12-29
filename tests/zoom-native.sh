#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 30 sh -ec '
  mkdir "$ZX_NAMESPACE_ROOT/Zoom"
  convert -size 700x700 xc:teal "$ZX_NAMESPACE_ROOT/Zoom/picture.png"
  build/explorer --location /Zoom & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 1 key ctrl+1 sleep .4 key ctrl+0 sleep .4
  pixels() {
    import -window "$win" png:- | convert - -format %c histogram:info:- | awk "/#008080/ {print int(\$1)}"
  }
  original=$(pixels)
  test "$original" -gt 2000
  xdotool key --repeat 12 --delay 120 ctrl+equal sleep 1
  large=$(pixels)
  echo "$original to $large pixels"
  test "$large" -gt 200000
  xdotool key ctrl+2 sleep .5 key ctrl+1 sleep .7
  test "$(pixels)" -gt 200000
  xdotool key ctrl+0 sleep .6
  test "$(pixels)" -eq "$original"
'
