#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  mkdir "$HOME/Source" "$HOME/Archive" "$HOME/Desktop"
  echo upload > "$HOME/Source/example.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key --delay 200 ctrl+d ctrl+2 Home ctrl+shift+d sleep 1
  cmp "$HOME/share/Documents/file name.txt" "$HOME/Downloads/file name.txt"
  visit() {
    xdotool key ctrl+l sleep .3 key ctrl+a
    xdotool type "$HOME/$1"
    xdotool key Return sleep .6
  }
  visit Archive
  xdotool key ctrl+d sleep .3
  visit Source
  click_word() {
    point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -iw "$1" | head -1 | cut -f7,8)
    set -- "$2" $point
    test $# = 3
    xdotool mousemove --window "$win" $(($2/2+5)) $(($3/2+6)) click "$1" sleep .4
  }
  verify_folder() {
    xdotool key --delay 150 ctrl+a ctrl+c
    click_word "$1" 3
    click_word Paste 1
    sleep .6
    cmp "$HOME/Source/example.txt" "$2/example.txt"
    click_word "$1" 3
    click_word folder 1
    xdotool key ctrl+a
    xdotool type child
    xdotool key Return sleep .8
    test -d "$2/child"
    test ! -e "$HOME/Source/child"
  }
  verify_folder Desktop "$HOME/Desktop"
  verify_folder Archive "$HOME/Archive"
  verify_folder Documents "$HOME/share/Documents"
'
