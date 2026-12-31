#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-app -s "-screen 0 1280x1024x24" timeout 50 sh -ec '
  xfwm4 --compositor=off & wm=$!
  trap "kill $wm || true" EXIT
  until xprop -root _NET_SUPPORTING_WM_CHECK | grep -q "window id"; do sleep .1; done
  launch() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    xdotool windowactivate --sync "$win" sleep 1
  }
  launch
  xdotool windowsize "$win" 960 840 sleep .6 key alt+e
  choose() {
    for attempt in 1 2 3; do
      sleep .35
      word=$(import -window "$win" png:- | convert - -resize 180% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i "$1" | head -1 | cut -f7,8)
      if test -n "$word"; then break; fi
    done
    test -n "$word" || { echo "Missing $1"; exit 1; }
    set -- $word
    xdotool mousemove --window "$win" $(($1*10/18+5)) $(($2*10/18+5)) click 1
  }
  choose Preferences
  choose Windows
  choose Manager
  xdotool sleep .6 key Escape sleep .5
  frame() {
    xprop -id "$win" _MOTIF_WM_HINTS | tee /dev/stderr | grep -q "0x2, 0x0, 0x0"
  }
  frame
  xdotool key ctrl+q
  wait "$pid"
  launch
  frame
  geometry() { eval "$(xdotool getwindowgeometry --shell "$win")"; echo "$X $Y $WIDTH $HEIGHT"; }
  geometry
  left=$X
  xdotool mousemove --window "$win" 230 14 mousedown 1 sleep .35 mousemove_relative 55 35 sleep .3 mouseup 1 sleep .5
  geometry
  test "$X" -gt "$left"
  width=$WIDTH
  xdotool mousemove --window "$win" $((WIDTH-6)) $((HEIGHT-6)) mousedown 1 sleep .35 mousemove_relative 45 25 sleep .3 mouseup 1 sleep .5
  geometry
  test "$WIDTH" -gt "$width"
  press() { xdotool mousemove --window "$win" $((WIDTH-$1)) 16 click 1 sleep .7; }
  press 54
  xprop -id "$win" _NET_WM_STATE | grep MAXIMIZED_HORZ
  geometry
  press 54
  geometry
  press 90
  xprop -id "$win" WM_STATE | grep Iconic
  xdotool windowmap "$win" windowactivate --sync "$win" sleep .5
  press 18
  wait "$pid"
'
