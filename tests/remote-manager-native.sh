#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  echo hidden > "$HOME/share/Documents/.hidden"
  echo spare > "$HOME/share/Documents/spare.txt"
  build/explorer --select "${ZX_DAV}Documents/.hidden" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key F2 sleep .3
  xdotool type renamed.txt
  xdotool key Return sleep 1
  grep -qx hidden "$HOME/share/Documents/renamed.txt"
  xdotool key --delay 140 s Escape F2 sleep .4 type updated
  xdotool key Return sleep 1
  grep -qx spare "$HOME/share/Documents/updated.txt"
  name=org.freedesktop.FileManager1
  gdbus wait --session --timeout 5 "$name"
  send() {
    gdbus call --session --dest "$name" --object-path /org/freedesktop/FileManager1 --method "$name.$1" "[\"${ZX_DAV}$2\"]" ""
    sleep 1
  }
  send ShowFolders Documents/
  xdotool key ctrl+shift+n sleep .3 key ctrl+a
  xdotool type marker
  xdotool key Return sleep 1
  test -d "$HOME/share/Documents/marker"
  send ShowItemProperties Documents/updated.txt
  xdotool type externally
  xdotool key Return sleep 1
  grep -qx spare "$HOME/share/Documents/externally.txt"
  test ! -e "$HOME/share/Documents/updated.txt"
  send ShowItemProperties Documents/file%20name.txt
  import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 2>/dev/null | grep -i "11 bytes"
  xdotool key Escape sleep .4
  send ShowItems Documents/file%20name.txt
  xdotool key ctrl+shift+d sleep 1
'
