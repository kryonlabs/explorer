#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 75 sh -ec '
  for round in 1 2 3 4 5; do
    "${EXPLORER_TEST_BINARY:-build/explorer}" computer:/// & pid=$!
    win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
    xdotool windowsize "$win" 960 640 windowfocus "$win" mousemove --window "$win" 800 500
    for size in "960 640" "800 600" "960 640"; do
      xdotool windowsize "$win" $size
      # Both the drive and the sidebar must survive the next selection repaint.
      xdotool sleep .3 mousemove --window "$win" 700 480 click 1 mousemove --window "$win" 239 108 click 1 mousemove --window "$win" 800 500
      for attempt in $(seq 1 20); do
        import -window "$win" "$HOME/frame.png"
        if python3 - "$HOME/frame.png" $size <<"PY"
from PIL import Image
import sys
im = Image.open(sys.argv[1]).convert("RGB")
if im.size != tuple(map(int, sys.argv[2:])):
    sys.exit(1)
for box in [(207, 76, 271, 140), (0, 75, 170, 350)]:
    if len(set(im.crop(box).getdata())) <= 10:
        sys.exit(1)
PY
        then break; fi
        if test "$attempt" = 20; then
          echo "Incomplete Computer repaint on round $round at $size" >&2
          if test -n "${SHOT:-}"; then cp "$HOME/frame.png" "$SHOT-failed.png"; fi
          exit 1
        fi
        sleep .1
      done
    done
    xdotool getwindowname "$win" | tee /dev/stderr | grep -q "^Computer "
    xdotool key ctrl+q
    wait "$pid"
  done
'
