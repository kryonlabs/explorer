#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" XDG_CACHE_HOME="$temp/cache" ZX_NAMESPACE_ROOT=/
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 35 sh -ec '
  mkdir "$HOME/files"
  file="$HOME/files/Example.desktop"
  write_launcher() {
    printf "[Desktop Entry]\nType=Application\nName=Original\nExec=/usr/bin/touch %s/ran\n" "$HOME" > "$file"
    chmod 600 "$file"
  }
  rename_launcher() {
    xdotool windowfocus "$win" sleep 1 key Home F2 sleep .5
    if test "$1" = Thunar; then
      choice=$(xdotool search --sync --onlyvisible --name "Rename Launcher Options" | head -1)
      xdotool windowfocus "$choice"
    fi
    xdotool key Return sleep .5
    editor=$(xdotool search --sync --onlyvisible --name "Edit Launcher" | head -1)
    xdotool windowfocus "$editor" key ctrl+a type Revised
    xdotool key Return sleep .8
    grep -qx Name=Revised "$file"
    test ! -e "$HOME/ran"
  }
  write_launcher
  thunar "$HOME/files" &
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  rename_launcher Thunar
  thunar -q
  write_launcher
  build/explorer "$HOME/files" & pid=$!
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  rename_launcher Explorer
  # The Xfce editor replaces the file. Let the watched listing pick up the new revision.
  xdotool windowfocus "$win" sleep 2 key Home sleep .5 key F2 sleep .45 key --delay 130 Tab Return sleep .4 type Renamed
  xdotool key Return sleep .7
  grep -qx Name=Revised "$HOME/files/Renamed.desktop"
  test ! -e "$file"
  xdotool key ctrl+z sleep .7
  grep -qx Name=Revised "$file"
  xdotool key Home F2 sleep .4
  mv "$file" "$HOME/original"
  write_launcher
  xdotool sleep .5 key Return sleep .7
  if xdotool search --onlyvisible --name "Edit Launcher"; then exit 1; fi
  grep -qx Name=Original "$file"
  test ! -e "$HOME/ran"
  xdotool key ctrl+q
  wait "$pid"
'
