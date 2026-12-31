#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" ZX_NAMESPACE_ROOT=/
mkdir "$HOME/files"
../../ziran/ziran/tools/private-display timeout 24 sh -ec '
  file="$HOME/files/Example.desktop"
  write_launcher() {
    printf "[Desktop Entry]\nType=Application\nName=Example\nExec=/usr/bin/touch %s/%s\n" "$HOME" "$1" > "$file"
    chmod 600 "$file"
  }
  write_launcher first
  build/explorer "$HOME/files" & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1 key Home Return sleep .5 key Escape sleep .4
  test ! -e "$HOME/first"
  xdotool key Home Return sleep .5
  write_launcher second
  xdotool key Tab Return sleep .6
  test ! -e "$HOME/second"
  test ! -e "$HOME/first"
  xdotool key Home Return sleep .5 key Tab Return sleep .7
  test -f "$HOME/second"
  test "$(stat -c %a "$file")" = 600
  xdotool key Home shift+F10 sleep .4 key --delay 120 Home Down Return
  sleep .8
  xdotool search --sync --onlyvisible --name "Edit Launcher" windowfocus --sync
  # Send the key release through focus even if Escape already closed the editor.
  xdotool key Escape
  kill "$pid"
'
