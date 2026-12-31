#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app timeout 24 sh -ec '
  build/explorer / & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep .9 key F1
  expect_text() {
    for attempt in 1 2 3; do
      sleep .4
      lines=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null)
      if echo "$lines" | grep -iq "$1"; then return; fi
    done
    echo "$lines"
    exit 1
  }
  expect_text "Browse folders"
  xdotool key --delay 160 Escape alt+h Home Return
  expect_text "Browse folders"
  xdotool key --delay 160 Escape alt+h End Return
  expect_text "portable file manager"
  xdotool key --delay 170 Escape ctrl+m F10 Left Home Return
  expect_text "Browse folders"
  kill "$pid"
'
