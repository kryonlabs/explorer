#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 42 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/docs" "$root/Documents"
  launch() {
    build/explorer /docs & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep 2
  }
  position() {
    import -window "$win" png:- | convert - -crop 175x500+0+0 -resize 250% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i "$1" | head -1 | cut -f8
  }
  menu() {
    y=$(position "$1")
    test -n "$y"
    xdotool mousemove --window "$win" 55 $((y*2/5+6)) click 3 sleep .4
  }
  launch
  y=$(position Documents)
  test -n "$y"
  xdotool mousemove --window "$win" 58 $((y*2/5+6)) click 2 sleep .5 key ctrl+shift+n sleep .4 key ctrl+a
  xdotool type middle
  xdotool key Return sleep .6
  test -d "$root/Documents/middle"
  xdotool key ctrl+w sleep .5
  xdotool mousemove --window "$win" 58 $((y*2/5+6)) click 1 sleep .5 key ctrl+shift+n sleep .4 key ctrl+a
  xdotool type primary
  xdotool key Return sleep .6
  test -d "$root/Documents/primary"
  xdotool key alt+Left sleep .5
  menu Home
  xdotool key --delay 150 End Return sleep .6
  test -z "$(position Home)"
  xdotool key ctrl+q
  wait "$pid"
  launch
  test -z "$(position Home)"
  menu Places
  xdotool key --delay 150 Home Return sleep .6
  menu Home
  xdotool key --delay 150 Home Down Return sleep .5 key ctrl+shift+n sleep .4 key ctrl+a
  xdotool type here
  xdotool key Return sleep .6
  test -d "$root/here"
  xdotool key ctrl+Tab sleep .4 key ctrl+shift+n sleep .4 key ctrl+a
  xdotool type previous
  xdotool key Return sleep .6
  test -d "$root/docs/previous"
  kill "$pid"
'
