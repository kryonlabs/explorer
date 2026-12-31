#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=es_PY.UTF-8 LANGUAGE=es
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
export HOME="$work" XDG_CONFIG_HOME="$work/config" XDG_STATE_HOME="$work/state" XDG_DATA_HOME="$work/data" XDG_CACHE_HOME="$work/cache" XDG_RUNTIME_DIR="$work/run"
mkdir -m 700 "$XDG_RUNTIME_DIR"
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 38 sh -ec '
  export ZX_NAMESPACE_ROOT=/
  mkdir -p "$HOME/Notas" "$XDG_DATA_HOME/applications" "$XDG_CONFIG_HOME"
  echo original > "$HOME/Notas/ejemplo.txt"
  cat > "$XDG_DATA_HOME/applications/viewer.desktop" <<END
[Desktop Entry]
Type=Application
Name=Viewer
Name[es]=Editor de documentación y correspondencia internacional
Exec=/bin/cp %f $HOME/recibido
MimeType=text/plain;
END
  printf "[Default Applications]\ntext/plain=viewer.desktop;\n" > "$XDG_CONFIG_HOME/mimeapps.list"
  update-desktop-database "$XDG_DATA_HOME/applications"
  for app in thunar explorer; do
    if [ "$app" = thunar ]; then thunar "$HOME/Notas" & reference=$!; title="Notas - Thunar"; else
      "${EXPLORER_TEST_BINARY:-build/explorer}" "$HOME/Notas" & pid=$!; trap "kill $pid 2>/dev/null || true" EXIT; title="File Manager"
    fi
    win=$(timeout 10 xdotool search --sync --onlyvisible --name "$title" | head -1)
    xdotool windowsize "$win" 960 640 windowfocus "$win" mousemove --window "$win" 850 510 sleep 1.2 key Home sleep .4 mousemove --window "$win" 15 12 click 1 sleep .3 key Home sleep .5
    import -window root -crop 820x260+0+0 "$HOME"/$app.png
    xdotool key Escape sleep .4
    if [ "$app" = thunar ]; then thunar -q; wait "$reference"; else
      xdotool key ctrl+m sleep .4 mousemove --window "$win" 20 22 click 1 sleep .4 mousemove --window "$win" 45 56 sleep .5 key Right sleep .3 key Home sleep .4
      import -window root -crop 940x270+0+0 "$HOME"/compact.png
      xdotool mousemove --window "$win" 840 490
      # The fifth command remains clickable in a narrow window.
      xdotool key --delay 180 Escape Escape sleep .4 windowsize "$win" 425 490 sleep .5 key ctrl+a sleep .3 key F10 sleep .5
      xdotool mousemove --window "$win" 60 154 click 1
      . tests/desktop-waits.inc
      wait_copy "$HOME/Notas/ejemplo.txt" "$HOME/recibido"
    fi
  done
  python3 - <<PY
from PIL import Image
from pathlib import Path

def width(name, left):
    image = Image.open(Path.home() / (name + ".png")).convert("RGB")
    # The right border is an gray line spanning several rows.
    for x in range(left + 250, image.width):
        pixel = image.getpixel((x, 80))
        if 160 < min(pixel) and max(pixel) < 225 and sum(
                image.getpixel((x, y)) == pixel for y in range(81, 185)) >= 98:
            return x - left + 1
    raise AssertionError(name + " menu border missing")

reference = width("thunar", 0)
regular = width("explorer", 8)
compact = width("compact", 160)
print(reference, regular, compact)
assert reference > 500 and abs(regular - reference) <= 16 and regular == compact
PY
  for spec in explorer:580x26+8+141 compact:580x26+160+154; do
    convert "$HOME/${spec%:*}.png" -crop "${spec#*:}" +repage -resize 250% png:- |
      tesseract stdin stdout --psm 7 2>/dev/null | grep -i internacional
  done
'
