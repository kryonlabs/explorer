#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 75 sh -ec '
  check_frame() {
    for attempt in $(seq 1 20); do
      import -window "$win" "$HOME/frame.png"
      if python3 - "$HOME/frame.png" $size <<"PY"
from PIL import Image, ImageChops
import sys
im = Image.open(sys.argv[1]).convert("RGB")
if im.size != tuple(map(int, sys.argv[2:])):
    sys.exit(1)
for box in [(207, 76, 271, 140), (0, 75, 170, 350)]:
    if len(set(im.crop(box).getdata())) <= 10:
        sys.exit(1)
# A displaced drive can still overlap the sample and pass the color count.
drive = im.crop((188, 74, 290, 140))
background = Image.new("RGB", drive.size, drive.getpixel((0, 0)))
bounds = ImageChops.difference(drive, background).getbbox()
if not bounds:
    sys.exit(1)
left, top, right, bottom = bounds
if abs((left + right) / 2 - drive.width / 2) > 4 or abs((top + bottom) / 2 - drive.height / 2) > 8:
    sys.exit(1)
# Reject black bands even when the drive and sidebar are still visible.
if im.convert("L").histogram()[0] > im.width * im.height * .01:
    sys.exit(1)
PY
      then return 0; fi
      if test "$attempt" = 20; then
        echo "Incomplete Computer repaint $1 on round $round at $size" >&2
        if test -n "${SHOT:-}"; then cp "$HOME/frame.png" "$SHOT-failed.png"; fi
        exit 1
      fi
      sleep .1
    done
  }
  for round in 1 2 3 4 5; do
    "${EXPLORER_TEST_BINARY:-build/explorer}" computer:/// & pid=$!
    win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    for size in "960 640" "800 600" "960 640"; do
      xdotool windowsize "$win" $size
      sleep .3
      check_frame before-selection
      # Both the drive and the sidebar must survive the next selection repaint.
      xdotool windowfocus "$win" mousemove --window "$win" 700 480 click 1 mousemove --window "$win" 239 108 click 1 mousemove --window "$win" 800 500
      check_frame after-selection
    done
    xdotool getwindowname "$win" | tee /dev/stderr | grep -q "^Computer "
    xdotool key ctrl+q
    wait "$pid"
  done
'
