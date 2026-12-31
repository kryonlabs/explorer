#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 24 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/one" "$root/two words" "$root/three"
  touch "$root/three/keep" "$root/three/reveal"
  build/explorer --new-tab /one & first=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  sleep 1
  build/explorer --new-tab "/two words"
  sleep .5
  test "$(xdotool search --onlyvisible --name "File Manager")" = "$win"
  create() {
    xdotool windowfocus "$win" key ctrl+shift+n sleep .4 key ctrl+a
    xdotool type created
    xdotool key Return sleep .6
    test -d "$root/$1/created"
  }
  xdotool getwindowname "$win" | grep "two words"
  create "two words"
  xdotool key ctrl+Tab sleep .4
  xdotool getwindowname "$win" | grep "one"
  create one
  build/explorer --new-tab --select /three/reveal
  sleep .5
  xdotool windowfocus "$win" key Delete sleep .7
  test -f "$root/three/keep"
  test ! -e "$root/three/reveal"
  build/explorer --new-window --new-tab /three & second=$!
  sleep 1
  test "$(xdotool search --onlyvisible --name "File Manager" | wc -l)" = 2
  build/explorer --quit
  wait "$first"
  wait "$second"
'
