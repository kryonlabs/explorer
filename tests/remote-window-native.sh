#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  build/explorer "$ZX_DAV" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+a sleep .4 key ctrl+shift+o
  for i in $(seq 1 50); do
    other=$(xdotool search --onlyvisible --name "File Manager" | grep -vx "$win" | head -1)
    test -z "$other" || break
    sleep .2
  done
  test -n "$other"
  child=$(xdotool getwindowpid "$other")
  trap "kill $pid $child" EXIT
  xdotool windowfocus "$other" sleep 1.5 key ctrl+a sleep .4 key ctrl+o sleep 2
  test "$(cat "$HOME/opened-uri")" = "${ZX_DAV}Documents/file%20name.txt"
  test ! -e "$HOME/Downloads/file name.txt"
  xdotool key ctrl+shift+d sleep 1
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
