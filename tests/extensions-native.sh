#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
work=$(mktemp -d)
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
export HOME="$work" XDG_DATA_HOME="$work/data" XDG_CONFIG_HOME="$work/config" XDG_STATE_HOME="$work/state" ZX_NAMESPACE_ROOT=/ LC_ALL=C
mkdir -p "$HOME/files"
convert -size 4x4 xc:green "$HOME/files/a b.png"
../../ziran/ziran/tools/private-display timeout 20 sh -ec '
  "${EXPLORER_TEST_BINARY:-build/explorer}" --location "$HOME/files" & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  sleep .7
  xdotool windowsize "$win" 960 640 windowfocus "$win"
  xdotool key Home shift+F10
  sleep .4
  xdotool key --delay 120 Home Down Down Down Return
  sleep .6
  xdotool mousemove --window "$win" 290 340 click 1
  sleep .4
  image=$(timeout 4 xdotool search --sync --onlyvisible --name "^Image$" | head -1)
  test -n "$image"
  xdotool windowfocus "$image" key Escape
  sleep .4
  xdotool windowfocus "$win" key ctrl+q
  wait "$pid"
'
