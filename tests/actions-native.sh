#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" ZX_NAMESPACE_ROOT="$temp/files"
mkdir "$ZX_NAMESPACE_ROOT"
../../ziran/ziran/tools/private-display timeout 20 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  echo example > "$root/two words.txt"
  export ZX_NAMESPACE_ROOT=/
  build/explorer --location "$root" & pid=$!
  sleep 1
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus --sync "$win" sleep .4
  click() { xdotool mousemove --window "$win" "$1" "$2" click 1; sleep .2; }
  xdotool key alt+e
  sleep .2
  click 76 396
  click 242 356
  click 240 187
  xdotool type CopyTest
  click 240 252
  xdotool type "cp -- %f copied.txt"
  click 536 463
  xdotool key ctrl+shift+k
  click 623 572
  sleep .3
  kill "$pid"
  wait "$pid" || true
  build/explorer --location "$root" & pid=$!
  sleep 1
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus --sync "$win" sleep .4
  xdotool key Home ctrl+shift+k
  sleep .6
  cmp "$root/two words.txt" "$root/copied.txt"
  rm "$root/copied.txt"
  sleep .6
  xdotool key Home shift+F10
  sleep .3
  xdotool key Home
  sleep .2
  xdotool key Down
  sleep .5
  xdotool key Return
  sleep .5
  cmp "$root/two words.txt" "$root/copied.txt"
  kill "$pid"
'
