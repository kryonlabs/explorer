#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=es_PY.UTF-8 LANGUAGE=es
for scale in 1 2; do
  GDK_SCALE=$scale ../../ziran/ziran/tools/private-app -s '-screen 0 2100x1360x24' timeout 75 sh -ec '
    s=$GDK_SCALE
    for app in thunar explorer; do
      root="$ZX_NAMESPACE_ROOT/$app"
      mkdir -p "$root/Alpha" "$root/Beta"
      printf 123456 > "$root/test.txt"
      if [ "$app" = thunar ]; then
        thunar "$root" & reference=$!; title="thunar.*Thunar"
      else
        "${EXPLORER_TEST_BINARY:-build/explorer}" /explorer & pid=$!
        trap "kill $pid 2>/dev/null || true" EXIT
        title="File Manager"
      fi
      win=$(timeout 12 xdotool search --sync --onlyvisible --name "$title" | head -1)
      xdotool windowsize "$win" $((960*s)) $((640*s)) windowfocus "$win" mousemove --window "$win" $((830*s)) $((455*s)) sleep 1.3
      keys() { xdotool key --delay 230 "$@" sleep .7; }
      status() {
        text=$(import -window root -crop $((960*s))x$((31*s))+0+$((609*s)) +repage png:- |
          convert - -resize $((300/s))% png:- | tesseract stdin stdout --psm 7 2>/dev/null)
        echo "$app $s× $text"
        echo "$text" | grep -Eiq "$1"
      }
      status "2 carpetas.*1 archivo: 6 bytes.*Espacio libre"
      keys Home
      status "Alpha.*carpeta"
      keys shift+Right
      status "Selecci.*2 carpetas"
      keys alt+e s Return
      status "Selecci.*2 carpetas.*1 archivo: 6 bytes"
      keys alt+e s s Return
      status "2 carpetas.*1 archivo: 6 bytes.*Espacio libre"
      if echo "$text" | grep -qi Selecci; then exit 1; fi
      keys End
      status "test.txt.*6 bytes.*documento de texto"
      if [ "$app" = thunar ]; then thunar -q; wait "$reference"; fi
    done
  '
done
