#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app -s "-screen 0 1280x1024x24" timeout 40 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/source" "$root/target"
  truncate -s 48M "$root/source/large"
  echo independent > "$root/source/small"
  build/explorer /source /target & pid=$!
  trap "kill $pid || true" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" windowsize "$win" 960 940 sleep 1 key alt+e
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
  choose Parallel
  xdotool key --delay 180 Escape Home ctrl+c ctrl+Tab ctrl+v
  choose Pause
  xdotool key --delay 180 ctrl+Tab End ctrl+c ctrl+Tab ctrl+v sleep .8
  cmp "$root/source/small" "$root/target/small"
  test ! -e "$root/target/large"
  choose Resume
  for i in $(seq 1 90); do test ! -f "$root/target/large" || break; sleep .15; done
  cmp "$root/source/large" "$root/target/large"
  xdotool sleep .5 key ctrl+z sleep 1
  test ! -e "$root/target/large"
  cmp "$root/source/small" "$root/target/small"
  xdotool key ctrl+z sleep 1
  test ! -e "$root/target/small"
'
