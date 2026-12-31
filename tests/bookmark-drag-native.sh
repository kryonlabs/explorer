#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 38 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/Source/Apple" "$root/Source/Birch" "$root/Source/Cedar"
  echo keep > "$root/Source/Cedar/keep"
  launch() {
    "${EXPLORER_BIN:-build/explorer}" /Source & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep 1 key ctrl+2 sleep .6
  }
  sidebar() {
    import -window "$win" png:- | convert - -crop 169x510+0+72 +repage -resize 250% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f8,12
  }
  row() {
    point=$(echo "$words" | grep -iw "$1" | head -1 | cut -f1)
    test -n "$point" || exit 1
    echo $((point*2/5+78))
  }
  drag() {
    xdotool mousemove --window "$win" "$1" "$2" mousedown 1 sleep .15 mousemove_relative 24 0 sleep .2 mousemove --window "$win" 60 "$3" sleep .2 mousemove_relative 2 0 sleep .15 mouseup 1 sleep .7
  }
  launch
  words=$(sidebar)
  xdotool key ctrl+a sleep .35
  drag 244 119 "$(row Places)"
  words=$(sidebar)
  drag 55 "$(row Apple)" "$(row Cedar)"
  xdotool getwindowname "$win" | grep Source
  xdotool key ctrl+q; wait "$pid"
  launch
  words=$(sidebar)
  test "$(row Birch)" -lt "$(row Cedar)"
  test "$(row Cedar)" -lt "$(row Apple)"
  xdotool mousemove --window "$win" 50 "$(row Cedar)" click 1 sleep .5
  xdotool getwindowname "$win" | grep Cedar
  test "$(cat "$root/Source/Cedar/keep")" = keep
  test -d "$root/Source/Apple" && test -d "$root/Source/Birch"
  kill "$pid"
'
