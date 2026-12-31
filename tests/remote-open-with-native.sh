#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 LC_ALL=C
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  printf "[Added Associations]\ntext/plain=test-viewer.desktop;alternate.desktop;local-only.desktop;\n" >> "$XDG_CONFIG_HOME/mimeapps.list"
  sed -i "s|^Exec=|Exec=/bin/sh |" "$XDG_DATA_HOME/applications/alternate.desktop"
  update-desktop-database "$XDG_DATA_HOME/applications"
  export XDG_DATA_DIRS="$XDG_DATA_HOME"
  ln -s /usr/share/mime "$XDG_DATA_HOME/mime"
  ln -s /usr/share/icons "$XDG_DATA_HOME/icons"
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.6 key ctrl+a sleep .3 key alt+Return sleep .6
  properties=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null)
  echo "$properties"
  echo "$properties" | grep -i text/plain
  echo "$properties" | grep -i "Opens with: Test Viewer"
  echo "$properties" | grep -i Default
  xdotool key Escape sleep .4 key shift+F10 sleep .6
  xdotool mousemove --window "$win" 30 30 sleep .2
  words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null)
  echo "$words" | cut -f12 | paste -sd" " -
  if echo "$words" | grep -iq local-only; then exit 1; fi
  xdotool key Down sleep .2 key Return sleep 1
  test "$(cat "$HOME/opened-urialternate")" = "${ZX_DAV}Documents/file%20name.txt"
  test ! -e "$HOME/opened-uri"
  xdotool key ctrl+shift+d sleep 1
  test -f "$HOME/Downloads/file name.txt"
'
