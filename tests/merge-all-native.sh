#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 30 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  for name in Alpha Bravo; do
    mkdir -p "$root/source/$name/nested" "$root/target/$name/nested"
    echo moved > "$root/source/$name/nested/note.txt"
    echo original > "$root/target/$name/nested/note.txt"
    echo hidden > "$root/source/$name/nested/.extra"
    touch -t 202401021122 "$root/target/$name/nested/note.txt"
    touch -t 202501021122 "$root/source/$name/nested/note.txt"
  done
  "${EXPLORER_BIN:-build/explorer}" /source /target & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep .8 key --delay 200 ctrl+a ctrl+x ctrl+Tab ctrl+v sleep .6
  xdotool key Tab Tab Return sleep .7
  text=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null)
  echo "$text" | grep -i Existing | grep 2024
  echo "$text" | grep -i Incoming | grep 2025
  xdotool key Tab Tab Return sleep 1.3
  for name in Alpha Bravo; do
    test ! -e "$root/source/$name"
    grep -qx moved "$root/target/$name/nested/note.txt"
    grep -qx hidden "$root/target/$name/nested/.extra"
  done
  xdotool key ctrl+z sleep 1.2
  for name in Alpha Bravo; do
    grep -qx moved "$root/source/$name/nested/note.txt"
    grep -qx hidden "$root/source/$name/nested/.extra"
    grep -qx original "$root/target/$name/nested/note.txt"
    test ! -e "$root/target/$name/nested/.extra"
  done
'
