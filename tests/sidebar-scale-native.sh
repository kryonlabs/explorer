#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=es_PY.UTF-8 LANGUAGE=es
for scale in 1 2; do
  GDK_SCALE=$scale ../../ziran/ziran/tools/private-app -s '-screen 0 2100x1360x24' timeout 36 sh -ec '
    s=$GDK_SCALE
    mkdir -p "$HOME/Notes/Index/Letters" "$ZX_NAMESPACE_ROOT/home/Notes/Index/Letters" "$ZX_NAMESPACE_ROOT/Outside"
    export ZX_NAMESPACE_HOME=/home
    for app in thunar explorer; do
      if [ "$app" = thunar ]; then
        thunar "$HOME/Notes/Index" &
        title="Index.*Thunar"
      else
        "${EXPLORER_TEST_BINARY:-build/explorer}" /home/Notes/Index & pid=$!
        trap "kill $pid 2>/dev/null || true" EXIT
        title="File Manager"
      fi
      win=$(timeout 10 xdotool search --sync --onlyvisible --name "$title" | head -1)
      xdotool windowsize "$win" $((960*s)) $((640*s)) windowfocus "$win" mousemove --window "$win" 850 500 sleep 1.3
      for mode in e b; do
        xdotool key ctrl+$mode sleep .9
        file="$HOME/$app-$mode.png"
        import -window "$win" -crop $((164*s))x$((325*s))+0+$((70*s)) +repage "$file"
        text=$(convert "$file" -resize $((300/s))% png:- | tesseract stdin stdout --psm 6 2>/dev/null)
        echo "$app $mode $s $text"
        echo "$text" | grep -iq Equipo
        echo "$text" | grep -iq Papelera
        if [ "$mode" = e ]; then
          echo "$text" | grep -iq Notes
          # Collapse Home without navigating. Reopening it must list Notes again.
          toggle() {
            xdotool mousemove --window "$win" $(($1*s)) $(($2*s)) click 1 mousemove --window "$win" 850 500 sleep .6
            import -window "$win" -crop $((164*s))x$((325*s))+0+$((70*s)) +repage png:- | convert - -resize $((300/s))% png:- | tesseract stdin stdout --psm 6 2>/dev/null
          }
          collapsed=$(toggle 9 107)
          echo "$collapsed" | grep -iq Papelera
          if echo "$collapsed" | grep -iq Notes; then exit 1; fi
          if [ "$app" = explorer ]; then
            # The closed Home root, Trash and File System follow Computer.
            toggle 6 157 | grep -iq Outside
          fi
          reopened=$(toggle 9 107)
          echo "$reopened" | grep -iq Notes
          if [ "$app" = explorer ]; then echo "$reopened" | grep -iq Outside; fi
        else
          echo "$text" | grep -iq Lugares
          echo "$text" | grep -iq Dispositivos
          echo "$text" | grep -iq "Sistema de archivos"
        fi
      done
      if [ "$app" = thunar ]; then thunar -q; fi
    done
    python3 - "$HOME" "$s" <<"PY"
from pathlib import Path
from PIL import Image
import sys
home, scale = Path(sys.argv[1]), int(sys.argv[2])
def computer(app):
    image = Image.open(home / (app + "-e.png")).convert("L")
    # Selection on Index covers the indentation as well as the label.
    assert image.getpixel((3*scale, 87*scale)) == image.getpixel((148*scale, 87*scale)) < 220
    # Compare the first root label independently of desktop icon artwork.
    ink = image.crop((38*scale, 0, 130*scale, 25*scale)).point(lambda x: 255 if x < 140 else 0)
    left, top, right, bottom = ink.getbbox()
    density = ink.histogram()[255] / ((right-left)*(bottom-top))
    print(app, scale, left, top, right, bottom, density)
    return (left, top, right, bottom), density
reference, bold = computer("thunar")
actual, density = computer("explorer")
assert max(abs(a-b) for a,b in zip(actual, reference)) <= 3*scale
assert density >= .8*bold
PY
  '
done
