#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=C.UTF-8
exec ../../ziran/ziran/tools/private-app timeout 35 sh -ec '
  mkdir -p "$ZX_NAMESPACE_ROOT/Artwork"
  capture() {
    xdotool windowsize "$win" 960 640 windowfocus "$win" mousemove --window "$win" 850 520 sleep 1
    import -window "$win" -crop 960x43+0+27 +repage "$HOME/$1.png"
    xdotool key ctrl+m sleep .6
    import -window "$win" -crop 960x43+0+0 +repage "$HOME/$1-hidden.png"
  }
  thunar "$ZX_NAMESPACE_ROOT/Artwork" &
  win=$(timeout 10 xdotool search --sync --onlyvisible --name "Artwork - Thunar" | head -1)
  capture thunar
  thunar -q
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Artwork & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  capture explorer
  xdotool key ctrl+q
  wait "$pid"
  trap - EXIT
  python3 - <<PY
from pathlib import Path
from PIL import Image

def mask(image, center):
    return {(x,y) for x in range(center-14,center+14) for y in range(6,36)
            if max(image.getpixel((x,y))) < 195}

for suffix in ("", "-hidden"):
    reference, actual = [Image.open(Path.home() / (app+suffix+".png")).convert("RGB")
                         for app in ("thunar", "explorer")]
    for center in [22,59,96,133]+([170] if suffix else [])+[937]:
        expected, observed = mask(reference, center), mask(actual, center)
        delta = len(expected ^ observed)
        print(suffix, center, len(expected), len(observed), delta)
        assert expected and delta <= len(expected)*0.12, (suffix, center, delta)
    for x in (3, 600):
        assert actual.getpixel((x,20)) == reference.getpixel((x,20))
PY
'
