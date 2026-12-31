#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  folder="$HOME/share/Documents"
  base="${ZX_DAV}Documents/"
  mkdir "$folder/Alpha"
  echo hidden > "$folder/.hidden.txt"
  echo last > "$folder/Zulu.txt"
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" "$@" & pid=$!
    trap "kill $pid" EXIT
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep 1.8
  }
  stop() { kill "$pid"; wait "$pid" || true; trap - EXIT; }
  check_error() {
    text=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 2>/dev/null)
    echo "$text" | grep -i "$1" || { echo "$text"; exit 1; }
    test -f "$folder/Zulu.txt"
    test ! -f "$folder/Zulu-1.txt"
    stop
  }
  launch --select "${base}file%20name.txt"
  xdotool key ctrl+shift+d sleep 1
  cmp "$HOME/Downloads/file name.txt" "$folder/file name.txt"
  stop
  launch -B "${base}Zulu.txt" "${base}missing.txt"
  check_error "missing"
  launch -B "${base}Zulu.txt" "${base}Alpha/other.txt"
  check_error "one server folder"
  launch "${base}Zulu.txt" --bulk-rename "${base}file%20name.txt" "${base}Alpha/" "${base}.hidden.txt" "${base}Zulu.txt"
  test -f "$folder/Zulu.txt"
  test -d "$folder/Alpha"
  xdotool key Return sleep 2
  grep -qx last "$folder/Zulu-1.txt"
  cmp "$HOME/Downloads/file name.txt" "$folder/file name-2.txt"
  test -d "$folder/Alpha-3"
  grep -qx hidden "$folder/.hidden-4.txt"
  test ! -e "$folder/Zulu.txt"
  test ! -e "$folder/file name.txt"
  test ! -e "$folder/.hidden.txt"
  test ! -e "$folder/Alpha"
'
