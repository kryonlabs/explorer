#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/alpha/beta" "$root/alpha/newbranch"
  echo original > "$root/alpha/beta/example.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /alpha/beta & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1 key ctrl+e sleep .6
  menu() {
    y=$(import -window "$win" png:- | convert - -crop 175x600+0+0 -resize 250% -threshold 65% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i newbranch | head -1 | cut -f8)
    test -n "$y"
    xdotool mousemove --window "$win" 98 $((y*2/5+6)) click 3 sleep .4
  }
  choose() {
    point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -iw "$1" | head -1 | cut -f7,8)
    set -- $point
    test $# = 2
    xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+6)) click 1 sleep .4
  }
  name_folder() {
    xdotool key ctrl+a
    xdotool type "$1"
    xdotool key Return sleep .7
  }
  xdotool key --delay 120 ctrl+a ctrl+c
  menu
  # A watch refresh shifts the row before the menu action runs.
  mkdir "$root/alpha/another"
  sleep .6
  choose Paste
  cmp "$root/alpha/beta/example.txt" "$root/alpha/newbranch/example.txt"
  menu
  choose "folder"
  name_folder child
  test -d "$root/alpha/newbranch/child"
  xdotool key ctrl+shift+n sleep .3
  name_folder stayed
  test -d "$root/alpha/beta/stayed"
  menu
  xdotool key --delay 100 Home Down Return sleep .5 key ctrl+shift+n sleep .3
  name_folder opened
  test -d "$root/alpha/newbranch/opened"
  xdotool key ctrl+w sleep .5
  menu
  choose Rename
  name_folder renamed
  test ! -e "$root/alpha/newbranch"
  test -d "$root/alpha/renamed/child"
  test -d "$root/alpha/beta/stayed"
'
