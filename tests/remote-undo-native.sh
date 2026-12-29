#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  . tests/desktop-waits.inc
  wait_removed() {
    for n in $(seq 1 40); do
      if test ! -e "$1"; then return 0; fi
      sleep .1
    done
    echo "Undo did not remove $1" >&2
    return 1
  }
  folder="$HOME/share/Documents"
  mkdir "$HOME/local"
  build/explorer --select "${ZX_DAV}Documents/file%20name.txt" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep 1.6 key ctrl+shift+d sleep 1.2
  wait_copy "$folder/file name.txt" "$HOME/Downloads/file name.txt"
  xdotool key --delay 150 Home F2 sleep .5 type renamed
  xdotool key Return sleep 1.2
  wait_copy "$folder/renamed.txt" "$HOME/Downloads/file name.txt"
  xdotool key ctrl+z sleep 1.2
  wait_copy "$folder/file name.txt" "$HOME/Downloads/file name.txt"
  xdotool key ctrl+shift+z sleep 1.2
  wait_copy "$folder/renamed.txt" "$HOME/Downloads/file name.txt"
  # Never replace a new occupant of the original name. Explicit retry is safe.
  echo unrelated > "$folder/file name.txt"
  xdotool key ctrl+z sleep 1.2
  grep -qx unrelated "$folder/file name.txt"
  wait_copy "$folder/renamed.txt" "$HOME/Downloads/file name.txt"
  mv "$folder/file name.txt" "$HOME/saved"
  xdotool key ctrl+z sleep 1.2
  wait_copy "$folder/file name.txt" "$HOME/Downloads/file name.txt"
  echo "Rename and conflict retry passed"
  create() {
    xdotool key ctrl+shift+n sleep .5 key ctrl+a type "$1"
    xdotool key Return sleep 1.2
  }
  create Project
  wait_created "$folder/Project"
  xdotool key ctrl+l sleep .4 key ctrl+a type "$HOME/local"
  xdotool key Return
  wait_folder local
  create Local
  wait_created "$HOME/local/Local"
  xdotool key ctrl+z sleep .8
  wait_removed "$HOME/local/Local"
  wait_created "$folder/Project"
  xdotool key ctrl+z sleep 1.3
  wait_removed "$folder/Project"
  xdotool key ctrl+shift+z sleep 1.3
  wait_created "$folder/Project"
  wait_removed "$HOME/local/Local"
  xdotool key ctrl+shift+z sleep .8
  wait_created "$HOME/local/Local"
  echo "Local and server history order passed"
  echo unrelated > "$folder/Project/keep"
  xdotool key ctrl+z sleep .8 key ctrl+z sleep 1.2
  wait_removed "$HOME/local/Local"
  grep -qx unrelated "$folder/Project/keep"
  echo "Preserved unrelated content on undo"
'
