#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/docs" "$root/project.v1"
  echo original > "$root/docs/notes.txt"
  echo preserve > "$root/docs/notes copy.txt"
  echo preserve > "$root/docs/Link to notes.txt"
  echo content > "$root/project.v1/file"
  build/explorer /docs & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1 key ctrl+2 sleep .4
  action() {
    xdotool key ctrl+s sleep .3
    xdotool type "$1"
    xdotool key Return sleep .4 key shift+F10 sleep .5
    point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -iw "$2" | head -1 | cut -f7,8)
    set -- $point
    test $# = 2
    xdotool mousemove --window "$win" $(($1/2+4)) $(($2/2+5)) click 1 sleep .8
  }
  action notes.txt Duplicate
  cmp "$root/docs/notes.txt" "$root/docs/notes copy 2.txt"
  grep -qx preserve "$root/docs/notes copy.txt"
  xdotool key ctrl+z sleep .6
  test ! -e "$root/docs/notes copy 2.txt"
  xdotool key ctrl+shift+z sleep .6
  cmp "$root/docs/notes.txt" "$root/docs/notes copy 2.txt"
  action notes.txt Make
  test -L "$root/docs/Link 2 to notes.txt"
  cmp "$root/docs/notes.txt" "$root/docs/Link 2 to notes.txt"
  grep -qx preserve "$root/docs/Link to notes.txt"
  xdotool key alt+Up sleep .5
  action project.v1 Duplicate
  cmp "$root/project.v1/file" "$root/project.v1 copy/file"
'
