#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 32 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  touch "$root/a22.txt" "$root/B33.txt" "$root/c44.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" --bulk-rename /a22.txt /B33.txt /c44.txt & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep .9
  words() {
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12
  }
  press() {
    for attempt in 1 2 3; do
      text=$(words)
      point=$(echo "$text" | grep -Ei "${1}[.]?$" | ${3:-head} -1)
      if test -n "$point"; then break; fi
      sleep .3
    done
    if test -z "$point"; then echo "$text"; exit 1; fi
    set -- $point "${2:-6}"
    xdotool mousemove --window "$win" $(($1/2+8)) $(($2/2+$4)) click 1 sleep .4
  }
  press "Ex[ce]lude"
  press Replace
  press "Regular.*"
  press Ignore
  press Find 30
  xdotool type --delay 110 "([a-z])([0-9]+)"
  press Replace 30 tail
  xdotool type --delay 110 "\$2-\$1"
  sleep .5
  press Rename 6 tail
  test -f "$root/a22.txt"
  test -f "$root/33-B.txt"
  test -f "$root/44-c.txt"
'
