#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 20 sh -ec '
  build/explorer computer:/// & pid=$!
  sleep 1
  win=$(xdotool search --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win"
  check() {
    import -window "$win" -gravity NorthWest -crop 680x390+185+68 png:- | convert - -resize 180% png:- | tesseract stdin stdout --psm 6 | tee /dev/stderr | grep -iq "File systems"
  }
  check
  xdotool key alt+Home sleep .5 key ctrl+shift+n sleep .3 key ctrl+a
  xdotool type local
  xdotool key Return sleep .5
  test -d "$ZX_NAMESPACE_ROOT/local"
  xdotool key alt+Left sleep .5
  check
  kill "$pid"
'
