#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/source" "$root/target"
  truncate -s 48M "$root/source/large"
  build/explorer /source /target & pid=$!
  trap "kill $pid || true" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1 key alt+e
  choose() {
    for attempt in 1 2 3; do
      sleep .35
      word=$(import -window "$win" png:- | convert - -resize 180% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i "$1" | head -1 | cut -f7,8)
      if test -n "$word"; then break; fi
    done
    test -n "$word" || { echo "Missing $1"; exit 1; }
    set -- $word
    xdotool mousemove --window "$win" $(($1*10/18+5)) $(($2*10/18+5)) click 1
  }
  choose Preferences
  choose Advanced
  choose intermediate
  xdotool key --delay 180 Escape Home ctrl+c ctrl+Tab ctrl+v
  choose Pause
  sleep .3
  size=$(stat -c %s "$root/target/large")
  test "$size" -gt 0 && test "$size" -lt 50331648 || exit 1
  sleep .4
  test "$(stat -c %s "$root/target/large")" = "$size"
  xdotool key Escape sleep .6
  test ! -e "$root/target/large"
  test "$(stat -c %s "$root/source/large")" = 50331648
'
