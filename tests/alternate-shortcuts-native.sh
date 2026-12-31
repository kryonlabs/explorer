#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  mkdir -p "$ZX_NAMESPACE_ROOT/Browse/Inside"
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" /Browse & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowfocus "$win" sleep 1
  }
  click_word() {
    for attempt in 1 2 3; do
      sleep .4
      words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep "^5" | cut -f7,8,12)
      point=$(echo "$words" | grep -iw "$1" | head -1)
      if test -n "$point"; then
        set -- $point "${2:-0}"
        xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+6+$4)) click 1 sleep .3
        return
      fi
    done
    echo "$words"
    exit 1
  }
  launch
  xdotool key alt+e
  click_word Keyboard
  # The filter is directly above the first action.
  click_word Rename -36
  xdotool type BrowserBack
  xdotool sleep .4 key Tab sleep .3 key F7 sleep .4
  click_word Save
  xdotool key ctrl+q
  wait "$pid"
  launch
  xdotool key --delay 140 Home Return sleep .6 key XF86Back sleep .5
  xdotool getwindowname "$win" | grep "^Inside "
  xdotool key F7 sleep .5
  xdotool getwindowname "$win" | grep "^Browse "
  for key in BackSpace alt+Left; do
    xdotool key XF86Forward sleep .5
    xdotool getwindowname "$win" | grep "^Inside "
    xdotool key "$key" sleep .5
    xdotool getwindowname "$win" | grep "^Browse "
  done
  xdotool key ctrl+q
  wait "$pid"
'
