#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 55 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  mkdir -p "$root/home"; cd "$root/home"
  mkdir apple apricot banana CAFÉ Straße zebra
  cd - >/dev/null
  export ZX_NAMESPACE_HOME=/home
  check() {
    expected=$1; shift
    xdotool key End sleep .15 key --delay 80 "$@" sleep .25 key Return sleep .45
    title=$(xdotool getwindowname "$win")
    echo "$* -> $title"
    test "${title%% *}" = "$expected"
    if test "$expected" != home; then xdotool key alt+Up sleep .4; fi
  }
  exercise() {
    xdotool windowfocus "$win" sleep .9
    check apple a
    check apricot a Down Down
    check apple a Down Up
    check home a a
    check apple a x BackSpace
    check apricot a p r Escape
    check apple a p r BackSpace
    check CAFÉ c a f e
    check Straße s t r a s s e
  }
  thunar "$root/home" &
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  exercise
  thunar -q
  "${EXPLORER_TEST_BINARY:-build/explorer}" & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  exercise
  kill "$pid"
'
