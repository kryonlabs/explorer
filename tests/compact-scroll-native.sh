#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 30 sh -ec '
  folder="$ZX_NAMESPACE_ROOT/Columns"
  mkdir "$folder"
  (cd "$folder" && touch $(seq 102 302))
  convert -size 100x100 xc:teal "$folder/101.png"
  convert -size 100x100 xc:magenta "$folder/303.png"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Columns & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  visible() {
    for attempt in $(seq 1 10); do
      sleep .2
      colors=$(import -window "$win" png:- | convert - -format %c histogram:info:-)
      if echo "$colors" | grep -i "$1"; then
        if echo "$colors" | grep -i "$2"; then exit 1; fi
        return
      fi
    done
    exit 1
  }
  xdotool windowfocus "$win" sleep .9 key ctrl+3 sleep .6
  visible "#008080" "#FF00FF"
  xdotool key End
  visible "#FF00FF" "#008080"
  xdotool key Home
  visible "#008080" "#FF00FF"
  xdotool mousemove --window "$win" 456 286 click --repeat 96 --delay 50 5
  visible "#FF00FF" "#008080"
'
