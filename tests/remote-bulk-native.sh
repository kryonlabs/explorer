#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  folder="$HOME/share/Documents"
  mkdir "$folder/Inbox"
  echo second > "$folder/second.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5
  # The folder has never been opened. Paste into it without leaving Documents.
  xdotool key --delay 200 ctrl+2 Home Down ctrl+shift+d sleep 1
  cmp "$folder/file name.txt" "$HOME/Downloads/file name.txt"
  xdotool key --delay 200 ctrl+c Home shift+F10 sleep .4
  xdotool key --delay 140 Home Down Down Down Return sleep 1.3
  cmp "$folder/file name.txt" "$folder/Inbox/file name.txt"
  xdotool key --delay 220 ctrl+a F2 sleep .7 key Return sleep 1.8
  cmp "$HOME/Downloads/file name.txt" "$folder/Inbox-1/file name.txt"
  cmp "$HOME/Downloads/file name.txt" "$folder/file name-2.txt"
  grep -qx second "$folder/second-3.txt"
  test ! -e "$folder/file name.txt"
  test ! -e "$folder/second.txt"
  test ! -d "$folder/Inbox"
  xdotool key ctrl+z sleep 2
  cmp "$HOME/Downloads/file name.txt" "$folder/Inbox/file name.txt"
  cmp "$HOME/Downloads/file name.txt" "$folder/file name.txt"
  grep -qx second "$folder/second.txt"
  test ! -e "$folder/Inbox-1"
  xdotool key ctrl+shift+z sleep 2
  cmp "$HOME/Downloads/file name.txt" "$folder/Inbox-1/file name.txt"
  cmp "$HOME/Downloads/file name.txt" "$folder/file name-2.txt"
  grep -qx second "$folder/second-3.txt"
'
