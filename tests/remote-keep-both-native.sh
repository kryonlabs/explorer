#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  . tests/desktop-waits.inc
  echo original > "$HOME/Downloads/file name.txt"
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+a sleep .3 key ctrl+shift+d sleep 1 key ctrl+a
  xdotool type "Alternate.txt"
  xdotool key Return sleep 1
  wait_copy "$HOME/share/Documents/file name.txt" "$HOME/Downloads/Alternate.txt"
  test "$(cat "$HOME/Downloads/file name.txt")" = original
  mv "$HOME/Downloads/Alternate.txt" "$HOME/Downloads/file name.txt"
  xdotool key ctrl+a sleep .3 key alt+e sleep .5
  point=$(wait_word duplicate head 11)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1 sleep 1
  wait_copy "$HOME/share/Documents/file name.txt" "$HOME/share/Documents/file name copy.txt"
'
