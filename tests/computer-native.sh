#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 20 sh -ec '
  "${EXPLORER_TEST_BINARY:-build/explorer}" computer:/// & pid=$!
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win"
  check() {
    for attempt in 1 2 3 4 5 6; do
      sleep .3
      if import -window "$win" -gravity NorthWest -crop 680x390+185+68 png:- | convert - -resize 180% png:- | tesseract stdin stdout --psm 6 | tee /dev/stderr | grep -iq "File systems"; then return; fi
    done
    exit 1
  }
  check
  . tests/desktop-waits.inc
  point=$(wait_word Home tail 11)
  set -- $point
  test "$1" -gt 360
  xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+5)) click 1 sleep .5 key ctrl+shift+n sleep .3 key ctrl+a
  xdotool type local
  xdotool key Return sleep .5
  test -d "$ZX_NAMESPACE_ROOT/local"
  xdotool key alt+Left sleep .5
  check
  kill "$pid"
'
