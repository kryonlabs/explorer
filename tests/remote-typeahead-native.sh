#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py timeout 25 sh -ec '
  mkdir "$HOME/share/CAFÉ" "$HOME/share/Café notes"
  printf "from WebDAV" > "$HOME/share/Café notes/file name.txt"
  build/explorer "$ZX_DAV" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 1.7 key --delay 100 End c a f e x BackSpace Down Return
  sleep 1.2
  xdotool key ctrl+shift+n sleep .4 key ctrl+a
  xdotool type marker
  xdotool key Return sleep 1
  test -d "$HOME/share/Café notes/marker"
  xdotool key --delay 100 Home f i l e space n ctrl+shift+d sleep 1.4
  cmp "$HOME/share/Café notes/file name.txt" "$HOME/Downloads/file name.txt"
'
