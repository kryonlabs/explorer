#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 28 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/folders" "$root/programs"
  mkdir -m 640 "$root/folders/a"
  mkdir -m 701 "$root/folders/b"
  mkdir -m 755 "$root/folders/c"
  touch "$root/programs/a" "$root/programs/b"
  chmod 600 "$root/programs/a"
  chmod 644 "$root/programs/b"
  build/explorer /folders /programs & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep .8
  adjust() {
    xdotool key ctrl+a ctrl+shift+e sleep .4
    xdotool key --delay 60 Tab Tab Tab Tab Tab Tab Tab Tab Tab Tab space
    xdotool sleep .3 key Tab Tab Return sleep .9
  }
  check() {
    actual=$(stat -c %a "$root/$1")
    echo "$1 $actual (expected $2)"
    test "$actual" = "$2"
  }
  adjust
  check folders/a 750
  check folders/b 700
  check folders/c 755
  xdotool key ctrl+z sleep .8
  check folders/a 640
  check folders/b 701
  xdotool key ctrl+Tab sleep .5
  adjust
  check programs/a 711
  check programs/b 755
  adjust
  check programs/a 600
  check programs/b 644
  xdotool key ctrl+z sleep .8
  check programs/a 711
  check programs/b 755
  kill "$pid"
'
