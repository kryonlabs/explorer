#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  trash="$XDG_DATA_HOME/Trash"
  mkdir -pm 700 "$trash" "$trash/files" "$trash/info"
  echo rescued > "$trash/files/report.txt.2"
  printf "[Trash Info]\nPath=$HOME/report.txt\nDeletionDate=2026-01-01T12:00:00\n" > "$trash/info/report.txt.2.trashinfo"
  build/explorer "$HOME" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1
  visit() {
    xdotool key ctrl+l sleep .3 key ctrl+a
    xdotool type "$1"
    xdotool key Return sleep 1.3
  }
  visit trash:///
  xdotool key --delay 150 Home ctrl+c sleep .3
  visit "$ZX_DAV"
  xdotool key ctrl+v sleep 1.3
  cmp "$trash/files/report.txt.2" "$HOME/share/report.txt"
  test -f "$trash/info/report.txt.2.trashinfo"
  visit trash:///
  xdotool key --delay 150 Home ctrl+x sleep .3
  visit "${ZX_DAV}Documents/"
  xdotool key ctrl+v sleep 1.5
  test "$(cat "$HOME/share/Documents/report.txt")" = rescued
  test ! -e "$trash/files/report.txt.2"
  test ! -e "$trash/info/report.txt.2.trashinfo"
  xdotool key ctrl+s sleep .4 key ctrl+a
  xdotool type "file name.txt"
  xdotool key Return sleep .5 key ctrl+shift+d sleep 1
'
