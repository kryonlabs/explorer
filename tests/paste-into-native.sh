#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=C.UTF-8
exec ../../ziran/ziran/tools/private-app timeout 45 sh -ec '
  . tests/desktop-waits.inc
  folder="$ZX_NAMESPACE_ROOT/Paste"
  mkdir -p "$folder/Target"
  echo original > "$folder/Source.txt"
  paste() {
    xdotool windowsize "$win" 960 640 windowfocus "$win" sleep .9 \
      key --delay 250 End ctrl+c Home alt+e sleep .6
    # Both applications put Paste Into Folder between Copy and Paste.
    xdotool mousemove --window "$win" 112 150 click 1
    wait_copy "$folder/Source.txt" "$folder/Target/Source.txt"
  }
  thunar "$folder" &
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "Paste - Thunar" | head -1)
  paste
  thunar -q
  rm "$folder/Target/Source.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Paste & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  wait_folder Paste
  paste
  xdotool key ctrl+q
  wait "$pid"
  trap - EXIT
'
