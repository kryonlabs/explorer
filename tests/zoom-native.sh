#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 30 sh -ec '
  . tests/desktop-waits.inc
  mkdir "$ZX_NAMESPACE_ROOT/Preview"
  convert -size 700x700 xc:teal "$ZX_NAMESPACE_ROOT/Preview/picture.png"
  "${EXPLORER_TEST_BINARY:-build/explorer}" --location /Preview & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  # The largest thumbnail must fit without clipping for the pixel count.
  xdotool windowfocus "$win" windowsize "$win" 960 640 sleep 1 key ctrl+1 sleep .4 key ctrl+0 sleep .4
  pixels() {
    import -window "$win" png:- | convert - -format %c histogram:info:- | awk "/#008080/ {print int(\$1)}"
  }
  original=$(pixels)
  test "$original" -gt 2000
  # Locate Zoom in by its label so new entries in View cannot change the command.
  xdotool key alt+v sleep .4 key End sleep .25
  point=$(wait_word Zoom head 11)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+7)) click 1 sleep .6
  test "$(pixels)" -gt "$original"
  xdotool key --delay 180 alt+v o sleep .6
  test "$(pixels)" -eq "$original"
  xdotool key ctrl+KP_Add sleep .5
  test "$(pixels)" -gt "$original"
  xdotool key ctrl+KP_Subtract sleep .5
  test "$(pixels)" -eq "$original"
  xdotool key ctrl+equal sleep .5
  xdotool key --delay 180 alt+v z sleep .6
  test "$(pixels)" -eq "$original"
  xdotool key --repeat 12 --delay 120 ctrl+equal sleep 1
  large=$(pixels)
  echo "$original to $large pixels"
  test "$large" -gt 200000
  xdotool key ctrl+2 sleep .5 key ctrl+1 sleep .7
  test "$(pixels)" -gt 200000
  xdotool key ctrl+0 sleep .6
  test "$(pixels)" -eq "$original"
'
