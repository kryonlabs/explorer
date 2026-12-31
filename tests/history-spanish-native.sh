#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=es_PY.UTF-8 LANGUAGE=es
for scale in 1 2; do
  GDK_SCALE=$scale ../../ziran/ziran/tools/private-app -s '-screen 0 2100x1360x24' timeout 65 sh -ec '
    s=$GDK_SCALE
    for app in thunar explorer; do
      root="$ZX_NAMESPACE_ROOT/$app"
      mkdir -p "$root/Alpha" "$root/Beta"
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
      history() {
        keys alt+e
        text=$(import -window root -crop $((760*s))x$((30*s))+0+$((610*s)) +repage png:- |
          convert - -resize $((300/s))% png:- | tesseract stdin stdout --psm 7 2>/dev/null)
        echo "$app $s× $text"
        echo "$text" | grep -Ei "$1.*Renombrar.*1 archivo"
        keys h
      }
      keys Home F2
      xdotool key ctrl+a type Gamma
      keys Return
      test -d "$root/Gamma"
      history Deshacer
      test -d "$root/Alpha"
      test ! -e "$root/Gamma"
      history Rehacer
      test -d "$root/Gamma"
      test ! -e "$root/Alpha"
      if [ "$app" = thunar ]; then thunar -q; wait "$reference"; fi
    done
  '
done
