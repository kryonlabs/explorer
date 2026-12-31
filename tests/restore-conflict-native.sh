#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 40 sh -ec '
  . tests/desktop-waits.inc
  root="$ZX_NAMESPACE_ROOT"
  mkdir "$root/source" "$root/alternate"
  echo old > "$root/source/a.txt"
  "${EXPLORER_TEST_BINARY:-${EXPLORER_BIN:-build/explorer}}" /source & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  wait_folder source
  xdotool windowfocus "$win" sleep .8 key Home Delete
  wait_absent "$root/source/a.txt"
  echo new > "$root/source/a.txt"
  enter() {
    xdotool key ctrl+a
    xdotool type "$1"
    xdotool key Return
    sleep 1
  }
  trash() {
    xdotool key ctrl+l
    sleep .3
    enter trash:///
  }
  restore() {
    xdotool key Home shift+F10
    sleep .4
    xdotool key --delay 110 Home Down "$@" Return
    sleep .5
  }
  trash
  restore
  xdotool key Escape
  sleep .3
  test "$(cat "$root/source/a.txt")" = new
  restore
  enter rescued.txt
  test "$(cat "$root/source/a.txt")" = new
  test "$(cat "$root/source/rescued.txt")" = old
  xdotool getwindowname "$win" | grep -i source
  xdotool key ctrl+z
  sleep .8
  test ! -e "$root/source/rescued.txt"
  trash
  restore Down
  enter /missing
  test ! -e "$root/missing"
  enter /alternate
  test "$(cat "$root/alternate/rescued.txt")" = old
  xdotool getwindowname "$win" | grep -i alternate
  xdotool key ctrl+z
  sleep .8
  test ! -e "$root/alternate/rescued.txt"
  xdotool key ctrl+shift+z
  sleep .8
  test "$(cat "$root/alternate/rescued.txt")" = old
  xdotool key Home Delete sleep .8
  test ! -e "$root/alternate/rescued.txt"
  echo replacement > "$root/alternate/rescued.txt"
  trash
  restore
  xdotool key Tab Return sleep 1
  test "$(cat "$root/alternate/rescued.txt")" = old
  xdotool key ctrl+z sleep .8
  test "$(cat "$root/alternate/rescued.txt")" = replacement
  xdotool key ctrl+shift+z sleep .8
  test "$(cat "$root/alternate/rescued.txt")" = old
'
