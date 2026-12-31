#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  echo extra > "$HOME/share/Documents/other.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+1 sleep .5
  inspect() {
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null
  }
  drag() {
    xdotool mousemove --window "$win" 600 405 mousedown 1 sleep .15 mousemove_relative -- -20 -20 sleep .15 mousemove --window "$win" 249 244 sleep .4
  }
  xdotool key Home sleep .3
  drag
  inspect | tee /dev/stderr | grep -i "2 selected"
  xdotool key Escape sleep .2 mouseup 1 sleep .4 key ctrl+shift+d sleep 1
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  test ! -e "$HOME/Downloads/other.txt"
  drag
  xdotool mouseup 1 sleep .3
  inspect | grep -i "2 selected"
  xdotool mousemove --window "$win" 495 408 click 3 sleep .4
  # Read the popup apart from the file labels behind it.
  import -window "$win" png:- | convert - +repage -gravity SouthEast -crop 250x170+0+0 +repage -resize 200% png:- |
    tesseract stdin stdout --psm 6 2>/dev/null | grep -i "Create from template"
'
