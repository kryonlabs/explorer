#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 26 sh -ec '
  export LC_ALL=en_US.UTF-8
  docs="$ZX_NAMESPACE_ROOT/docs"
  mkdir "$docs"
  truncate -s 16777216 "$docs/large.bin"
  printf data | dd of="$docs/large.bin" conv=notrunc status=none
  check_size() {
    text=$(import -window "$1" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null)
    echo "$text" | grep -iF "16.8 MB (16,777,216 bytes)"
    if test "$#" = 2; then echo "$text" | grep -iF "$2"; fi
  }
  xfconf-query -c thunar -p /misc-file-size-binary -n -t bool -s false
  thunar "$docs" &
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  xdotool windowfocus "$win" sleep .8 key Home sleep .3 key alt+Return sleep .5
  check_size "$(xdotool search --sync --onlyvisible --name Properties | head -1)"
  thunar -q
  build/explorer /docs & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowfocus "$win" sleep .9 key Home sleep .3 key alt+Return sleep .5
  check_size "$win"
  xdotool key Escape sleep .2 key ctrl+shift+a sleep .3 key alt+Return sleep .6
  check_size "$win" "Files and other items: 1"
'
