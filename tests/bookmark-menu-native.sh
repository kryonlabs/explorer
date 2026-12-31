#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=C.UTF-8
exec ../../ziran/ziran/tools/private-app timeout 40 sh -ec '
  . tests/desktop-waits.inc
  mkdir -p "$ZX_NAMESPACE_ROOT/Docs/Notebook"
  mkdir -p "$XDG_CONFIG_HOME/gtk-3.0"
  touch "$XDG_CONFIG_HOME/gtk-3.0/bookmarks"
  open_first() {
    xdotool windowsize "$win" 960 640 windowfocus "$win" mousemove --window "$win" 800 500 sleep 1
    xdotool key --delay 200 Home ctrl+d sleep 1 key alt+b sleep .5
    # Add Bookmark precedes the saved folders in both menus.
    xdotool key --delay 180 Home Down Return sleep .6
  }
  thunar "$ZX_NAMESPACE_ROOT/Docs" &
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "Docs - Thunar" | head -1)
  open_first
  xdotool getwindowname "$win" | grep -F "Notebook - Thunar"
  thunar -q
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Docs & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  wait_folder Docs
  open_first
  wait_folder Notebook
  # Sample clear space in the bookmark row, away from its text and icon.
  color() { import -window "$win" -crop "1x1+140+217" +repage png:- | convert - -depth 8 -format "%[hex:p{0,0}]" info:; }
  test "$(color)" = 3584E4
  xdotool key alt+Up sleep .5
  wait_folder Docs
  test "$(color)" != 3584E4
'
