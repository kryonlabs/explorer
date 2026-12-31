#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  folder="$HOME/share/Documents"
  printf first > "$folder/alpha.txt"
  build/explorer --select "${ZX_DAV}Documents/alpha.txt" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  check_changed() {
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 2>/dev/null | grep -i "server item changed"
  }
  # Same path and same size, new ETag. Keep the new file under its own name.
  xdotool windowfocus "$win" sleep 1.5 key F2 sleep .4
  printf other > "$HOME/next"
  mv "$HOME/next" "$folder/alpha.txt"
  xdotool type beta
  xdotool key Return sleep 1
  grep -qx other "$folder/alpha.txt"
  test ! -e "$folder/beta.txt"
  check_changed
  xdotool key F5 sleep 1 key Home sleep .2 key Delete sleep .4
  printf third > "$HOME/next"
  mv "$HOME/next" "$folder/alpha.txt"
  xdotool key Tab sleep .2 key Return sleep 1
  grep -qx third "$folder/alpha.txt"
  check_changed
  # A newly selected revision can be changed through Properties and removed.
  xdotool key F5 sleep 1 key Home sleep .2 key alt+Return sleep .5
  xdotool type beta
  xdotool key Return sleep 1
  grep -qx third "$folder/beta.txt"
  test ! -e "$folder/alpha.txt"
  xdotool key Home sleep .2 key Delete sleep .4 key Tab sleep .2 key Return sleep 1
  test ! -e "$folder/beta.txt"
  xdotool key Home sleep .2 key ctrl+shift+d sleep 1
  cmp "$folder/file name.txt" "$HOME/Downloads/file name.txt"
'
