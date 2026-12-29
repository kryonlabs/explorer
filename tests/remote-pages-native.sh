#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  for n in $(seq 1 520); do echo x > "$HOME/share/Documents/$n.bin"; done
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 2
  check_count() {
    xdotool key ctrl+a sleep .4 key alt+Return sleep .6
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null | grep -Ei "Files: *$1|$1 selected items"
    xdotool key Escape sleep .4
  }
  check_count 521
  xdotool key ctrl+f sleep .4 key ctrl+a
  xdotool type "*.bin"
  xdotool key Return sleep 2
  check_count 520
  xdotool key ctrl+f sleep .4 key ctrl+a
  xdotool type "*.txt"
  xdotool key Return sleep 2 key ctrl+a sleep .4 key ctrl+shift+d sleep 1.5
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
