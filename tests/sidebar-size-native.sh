#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/alpha/Apple" "$root/alpha/Bravo" "$root/alpha/Delta" "$root/Desktop" "$root/Documents"
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /alpha/Apple & pid=$!
    trap "kill $pid" EXIT
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" windowsize "$win" 960 640 sleep 1 key ctrl+e sleep .7
    words=$(import -window "$win" png:- | convert - -crop 185x620+0+0 +repage -resize 250% -threshold 65% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null)
    echo "$words" | cut -f7,8,12 | grep -E "[a-z]"
  }
  row() {
    y=$(echo "$words" | grep -i "$1" | head -1 | cut -f8)
    test -n "$y"
    echo $((y*2/5))
  }
  launch
  small=$(row Delta)
  before=$((small-$(row Bravo)))
  xdotool key ctrl+q
  wait "$pid"
  trap - EXIT
  db="$XDG_DATA_HOME/ziran/explorer/data.db"
  sqlite3 "$db" "insert or replace into app_state values(\"main\",\"preferences\",1,0,json_object(\"placeSize\",32,\"treeSize\",48))"
  launch
  after=$(row Delta)
  test $((after-$(row Bravo))) -ge 48
  test "$before" -lt 35
  test $(( $(row Documents) - $(row Desktop) )) -ge 32
  xdotool mousemove --window "$win" 119 $((after+6)) click 1 sleep .5 key ctrl+shift+n sleep .4 key ctrl+a
  xdotool type verified
  xdotool key Return sleep .6
  test -d "$root/alpha/Delta/verified"
'
