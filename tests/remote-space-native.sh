#!/bin/sh
# The status bar and folder properties show a mounted server's free space.
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=en_US.UTF-8
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  read_window() {
    import -window "$win" "$HOME/shot.png"
    if test -n "${SHOT:-}"; then cp "$HOME/shot.png" "$SHOT-$2.png"; fi
    convert "$HOME/shot.png" $1 +repage -resize 220% png:- | tesseract stdin stdout --psm 6 2>/dev/null
  }
  wait_text() {
    for attempt in $(seq 1 6); do
      words=$(read_window "$2" "$3")
      if echo "$words" | grep -Eiq "$1"; then return; fi
      sleep .4
    done
    echo "$words"
    exit 1
  }
  "${EXPLORER_TEST_BINARY:-build/explorer}" "$ZX_DAV" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1
  wait_text "[0-9] ?[KMGT]i?B free" "-gravity south -crop x34+0+0" status
  xdotool key Home sleep .4 key alt+Return sleep .8
  wait_text "Capacity: ?[0-9]" "" properties
  wait_text "Usage: ?[0-9]" "" properties
  cp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
'
