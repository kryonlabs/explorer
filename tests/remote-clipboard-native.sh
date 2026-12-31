#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  mkdir "$HOME/share/Target" "$HOME/share/Moved"
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5
  transfer() {
    xdotool key ctrl+a sleep .4 key "$1" sleep .4 key ctrl+l sleep .3 key ctrl+a
    xdotool type "$2"
    xdotool key Return sleep 1.5 key ctrl+v sleep 1.5
  }
  transfer ctrl+c "${ZX_DAV}Target/"
  cmp "$HOME/share/Documents/file name.txt" "$HOME/share/Target/file name.txt"
  transfer ctrl+x "${ZX_DAV}Moved/"
  test ! -e "$HOME/share/Target/file name.txt"
  cmp "$HOME/share/Documents/file name.txt" "$HOME/share/Moved/file name.txt"
  transfer ctrl+c "$HOME/Downloads"
  cmp "$HOME/share/Moved/file name.txt" "$HOME/Downloads/file name.txt"
  xdotool key ctrl+z sleep .4 key Escape sleep .3
  cmp "$HOME/share/Moved/file name.txt" "$HOME/Downloads/file name.txt"
  xdotool key ctrl+z sleep .4 key Tab sleep .2 key Return sleep 1.2
  test ! -e "$HOME/Downloads/file name.txt"
  xdotool key ctrl+shift+z sleep 1.2
  cmp "$HOME/share/Moved/file name.txt" "$HOME/Downloads/file name.txt"
  echo "Download undo and redo passed"
  transfer ctrl+x "${ZX_DAV}Target/"
  test ! -e "$HOME/Downloads/file name.txt"
  cmp "$HOME/share/Documents/file name.txt" "$HOME/share/Target/file name.txt"
  xdotool key ctrl+z sleep 1.2
  test ! -e "$HOME/share/Target/file name.txt"
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  xdotool key ctrl+shift+z sleep 1.2
  test ! -e "$HOME/Downloads/file name.txt"
  cmp "$HOME/share/Documents/file name.txt" "$HOME/share/Target/file name.txt"
  echo "Move to server undo and redo passed"
  transfer ctrl+x "$HOME/Downloads"
  test ! -e "$HOME/share/Target/file name.txt"
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  xdotool key ctrl+z sleep 1.2
  test ! -e "$HOME/Downloads/file name.txt"
  cmp "$HOME/share/Documents/file name.txt" "$HOME/share/Target/file name.txt"
  xdotool key ctrl+shift+z sleep 1.2
  test ! -e "$HOME/share/Target/file name.txt"
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  echo "Move to local undo and redo passed"
'
