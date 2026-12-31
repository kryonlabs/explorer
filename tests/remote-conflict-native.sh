#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  . tests/desktop-waits.inc
  echo remote > "$HOME/share/Documents/aaa.txt"
  echo original > "$HOME/Downloads/aaa.txt"
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+a sleep .3 key ctrl+shift+d sleep 1
  test ! -e "$HOME/Downloads/file name.txt"
  point=$(wait_word skip tail 11)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1 sleep 1.2
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  test "$(cat "$HOME/Downloads/aaa.txt")" = original
  test "$(cat "$HOME/share/Documents/aaa.txt")" = remote
  rm "$HOME/Downloads/aaa.txt"
'
