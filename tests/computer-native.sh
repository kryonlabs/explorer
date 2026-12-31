#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 90 sh -ec '
  capture() {
    sleep 1
    for attempt in $(seq 1 30); do
      import -window "$win" "$HOME/$app-$1.png"
      if test "$1" != icons; then break; fi
      # Desktop artwork arrives after the first frame.
      colors=$(convert "$HOME/$app-$1.png" -crop 64x64+207+76 +repage -format %k info:)
      if test "$colors" -gt 10; then break; fi
      sleep .25
    done
    if test -n "${SHOT:-}"; then cp "$HOME/$app-$1.png" "$SHOT-$app-$1.png"; fi
  }
  expect_folder() {
    for attempt in $(seq 1 25); do
      title=$(xdotool getwindowname "$win")
      case "$title" in "$1 "*) return 0;; esac
      sleep .1
    done
    echo "Expected $1 in $app, saw $title" >&2
    exit 1
  }
  check() {
    xdotool windowsize "$win" 960 640 windowfocus "$win" mousemove --window "$win" 800 500 sleep .8
    capture icons
    xdotool mousemove --window "$win" 458 230 mousedown 1 sleep .15 mousemove --window "$win" 358 184 sleep .15 mousemove --window "$win" 223 93 sleep .25 mouseup 1
    capture band
    xdotool mousemove --window "$win" 458 230 click 1 sleep .25
    capture cleared
    xdotool mousemove --window "$win" 239 108 click 1 mousemove --window "$win" 800 500
    expect_folder Computer
    capture selected
    if test "$app" = actual; then
      xdotool key --delay 100 Delete shift+Delete F2 sleep .3
      expect_folder Computer
      capture protected
    fi
    xdotool key ctrl+2
    capture details
    xdotool key ctrl+3
    capture compact
    if test "$app" = reference; then return; fi
    xdotool key ctrl+1 sleep .4 key Home sleep .3 key Return sleep .5
    expect_folder "File System"
    xdotool key alt+Left sleep .6
    expect_folder Computer
    xdotool mousemove --window "$win" 239 108 click --repeat 2 --delay 120 1 sleep .5
    expect_folder "File System"
  }
  app=reference
  thunar computer:/// & ref=$!
  win=$(xdotool search --sync --onlyvisible --class Thunar | head -1)
  check
  kill "$ref"
  wait "$ref" || test "$?" = 143
  app=actual
  "${EXPLORER_TEST_BINARY:-build/explorer}" computer:/// & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  check
  xdotool key ctrl+q
  wait "$pid"
  for app in reference actual; do
    convert "$HOME/$app-selected.png" -gravity South -crop x30+0+0 +repage -resize 250% png:- |
      tesseract stdin stdout --psm 7 | grep -Fi "(root.link) | mountable"
  done
  python3 - "$HOME" <<"PY"
from pathlib import Path
from PIL import Image, ImageChops, ImageStat
import sys

root = Path(sys.argv[1])
def shot(app, mode):
    return Image.open(root / f"{app}-{mode}.png").convert("RGB")

def ink(image, box):
    tile = image.crop(box)
    bounds = ImageChops.difference(tile, Image.new("RGB", tile.size, tile.getpixel((0, 0)))).getbbox()
    assert bounds, (image, box)
    return tile.crop(bounds), bounds

# Measure the drive itself and its caption separately from the surrounding UI.
for box in [(188, 74, 290, 140), (188, 141, 290, 170)]:
    ref, expected = ink(shot("reference", "icons"), box)
    actual, observed = ink(shot("actual", "icons"), box)
    print("Computer", box, expected, observed, flush=True)
    assert max(abs(a-b) for a, b in zip(expected, observed)) <= 4
    if box[1] == 74:
        assert actual.size == ref.size
        assert max(ImageStat.Stat(ImageChops.difference(ref, actual)).mean) < 3

# The selected Places row starts just below the heading. Compare its height
# and the theme artwork separately from the background and label.
def places(image):
    strip = image.crop((0, 86, 160, 132))
    red, _, blue = strip.split()
    bounds = ImageChops.subtract(blue, red).point(lambda n: 255 if n > 70 else 0).getbbox()
    assert bounds
    top, bottom = bounds[1] + 86, bounds[3] + 86
    icon, rect = ink(image, (9, top + 1, 42, bottom - 1))
    return top, bottom, icon
rt, rb, reference = places(shot("reference", "icons"))
at, ab, actual = places(shot("actual", "icons"))
print("Places", (rt, rb, reference.size), (at, ab, actual.size), flush=True)
assert abs(rt - at) <= 3 and abs((rb - rt) - (ab - at)) <= 1
assert actual.size == reference.size

# Compare the selected area in each mode, allowing for font and theme differences.
def selection(image):
    area = image.crop((171, 70, 951, 190))
    red, _, blue = area.split()
    bounds = ImageChops.subtract(blue, red).point(lambda n: 255 if n > 70 else 0).getbbox()
    assert bounds, "No selection"
    return bounds

for app in ("reference", "actual"):
    assert selection(shot(app, "band")) == selection(shot(app, "selected"))
    region = (188, 74, 290, 170)
    assert ImageStat.Stat(ImageChops.difference(shot(app, "icons").crop(region), shot(app, "cleared").crop(region))).mean[0] < 4
for mode in ("selected", "details", "compact"):
    expected = selection(shot("reference", mode))
    observed = selection(shot("actual", mode))
    print(mode, expected, observed, flush=True)
    for axis in (0, 1):
        assert abs(expected[axis] - observed[axis]) <= 6
        extent = expected[axis+2] - expected[axis]
        assert abs(extent - (observed[axis+2] - observed[axis])) <= 10
assert selection(shot("actual", "protected")) == selection(shot("actual", "selected"))
PY
'
