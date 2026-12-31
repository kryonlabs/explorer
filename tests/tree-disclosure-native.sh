#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=es_PY.UTF-8 LANGUAGE=es
for scale in 1 2; do
  GDK_SCALE=$scale ../../ziran/ziran/tools/private-app -s '-screen 0 2100x1360x24' timeout 40 sh -ec '
    s=$GDK_SCALE
    export ZX_NAMESPACE_HOME=/home
    for root in "$HOME" "$ZX_NAMESPACE_ROOT/home"; do
      mkdir -p "$root/Notes/Index/Letters" "$root/Notes/Zero/.hidden-child"
      echo content > "$root/Notes/Zero/file.txt"
    done
    for app in thunar explorer; do
      if [ "$app" = thunar ]; then
        thunar "$HOME/Notes/Index" & title="Index.*Thunar"
      else
        "${EXPLORER_TEST_BINARY:-build/explorer}" /home/Notes/Index & pid=$!
        trap "kill $pid 2>/dev/null || true" EXIT
        title="File Manager"
      fi
      win=$(timeout 10 xdotool search --sync --onlyvisible --name "$title" | head -1)
      xdotool windowsize "$win" $((960*s)) $((640*s)) windowfocus "$win" mousemove --window "$win" 850 500 sleep 1.2 key ctrl+e sleep 1.5
      capture() {
        import -window "$win" -crop $((164*s))x$((310*s))+0+0 +repage "$HOME/$app-$1.png"
      }
      click() {
        xdotool mousemove --window "$win" $(($1*s)) $(($2*s)) click 1 mousemove --window "$win" 850 500 sleep 1
      }
      capture closed
      click 45 157
      capture open
      # A leaf has no expander. Its indentation selects the directory.
      click 64 182
      capture leaf
      if [ "$app" = thunar ]; then thunar -q; fi
    done
    python3 - "$HOME" "$s" <<"PY"
from PIL import Image
from pathlib import Path
import sys
home, s = Path(sys.argv[1]), int(sys.argv[2])
for app in ("thunar", "explorer"):
    def frame(state):
        return Image.open(home / (app + "-" + state + ".png")).convert("RGB")
    for state in ("closed", "open"):
        image = frame(state)
        arrow = image.crop((37*s,149*s,54*s,166*s)).convert("L").point(lambda p: 255 if p > 178 else 0)
        x,y,r,b = arrow.getbbox()
        print(app, s, state, r-x, b-y)
        assert (b-y > r-x) if state == "closed" else (r-x > b-y)
        # File-only folder Zero, then empty Letters, in the same vertical slot.
        left = 37 if state == "closed" else 55
        blank = image.crop((left*s,175*s,(left+16)*s,190*s)).convert("L")
        assert blank.getextrema()[0] > 215
    row = frame("leaf").getpixel((4*s,182*s))
    assert row[2] - row[0] > 50, row
PY
  '
done
