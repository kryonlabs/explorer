#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
source=$(mktemp -p "$PWD/build" direct-save.XXXXXX)
trap 'rm -f "$source"' EXIT
cc -o "$source" ../../ziran/ziran/modules/clipboard/tests/direct-save.c $(pkg-config --cflags --libs gtk+-3.0)
export source
../../ziran/ziran/tools/private-app -s "-screen 0 1280x1024x24" timeout 50 sh -ec '
  . tests/desktop-waits.inc
  docs="$ZX_NAMESPACE_ROOT/docs"
  mkdir "$docs"
  # Drag from the source window onto empty space in the file manager.
  drag() {
    "$source" "$@" > "$HOME/events" & sender=$!
    from=$(timeout 8 xdotool search --sync --onlyvisible --name "Direct save source" | head -1)
    xdotool windowmove "$from" 1050 40 sleep .5
    xdotool mousemove --window "$from" 30 30 mousedown 1 sleep .2 mousemove_relative -- -20 20 sleep .2
    xdotool mousemove --window "$win" 500 400 sleep .3 mousemove_relative 3 3 sleep .4 mouseup 1
    for attempt in $(seq 1 60); do
      if grep -q ended "$HOME/events"; then break; fi
      sleep .1
    done
    grep ended "$HOME/events"
    kill "$sender"
    wait "$sender" || true
  }
  saved() {
    drag report.txt
    test "$(cat "$docs/report.txt")" = extracted
  }
  thunar "$docs" &
  win=$(timeout 12 xdotool search --sync --onlyvisible --class Thunar | head -1)
  xdotool windowsize "$win" 960 640 sleep 1
  saved
  thunar -q
  rm "$docs/report.txt"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /docs & pid=$!
  trap "kill $pid" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  wait_folder docs
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1
  saved
  wait_word report.txt >/dev/null
  # Existing files, refusals and open dialogs leave the folder unchanged.
  echo kept > "$docs/report.txt"
  drag report.txt
  test "$(cat "$docs/report.txt")" = kept
  drag refused.txt refuse
  test ! -e "$docs/refused.txt"
  wait_word "could" >/dev/null
  xdotool windowfocus "$win" key ctrl+shift+n sleep .5
  drag modal.txt
  test ! -e "$docs/modal.txt"
'
