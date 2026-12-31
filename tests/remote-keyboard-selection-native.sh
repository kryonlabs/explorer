#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py timeout 35 sh -ec '
  mkdir "$HOME/share/Range"
  for name in a b c d z; do echo "$name" > "$HOME/share/Range/$name"; done
  printf "from WebDAV" > "$HOME/share/Range/file name.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Range/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.7 key ctrl+2 sleep .5
  # Ctrl moves focus from b to d. The subsequent range still starts at b.
  xdotool key --delay 130 Home Down ctrl+Down ctrl+Down shift+Down Right ctrl+shift+d
  for attempt in $(seq 1 50); do
    test -f "$HOME/Downloads/file name.txt" && break
    sleep .15
  done
  for name in b c d "file name.txt"; do cmp "$HOME/share/Range/$name" "$HOME/Downloads/$name"; done
  test "$(ls -A "$HOME/Downloads" | wc -l)" = 4
  rm "$HOME/Downloads/b" "$HOME/Downloads/c" "$HOME/Downloads/d"
'
