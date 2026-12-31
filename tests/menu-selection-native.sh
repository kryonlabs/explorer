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
      echo text > "$root/test.txt"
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
      labels() {
        import -window root -crop $(($1*s))x$(($2*s))+$(($3*s))+$(($4*s)) +repage png:- |
          convert - -resize $((250/s))% png:- | tesseract stdin stdout --psm 6 2>/dev/null
      }
      verify_folders() {
        echo "$app $s× $1"
        echo "$menu"
        if [ "$1" = folders ]; then
          if [ "$app" = thunar ]; then
            echo "$menu" | grep -qi "2 New Tabs"
            echo "$menu" | grep -qi "2 New Windows"
          else
            echo "$menu" | grep -qi "2 pesta.* nuevas"
            echo "$menu" | grep -qi "2 ventanas nuevas"
          fi
        else
          if echo "$menu" | grep -Eqi "(pesta.* nueva|ventana.* nueva|New Tab|New Window)"; then exit 1; fi
        fi
      }
      keys Home shift+Right
      for kind in folders mixed; do
        if [ "$kind" = mixed ]; then
          # Thunar assigns S to both selection actions and cycles the focus.
          if [ "$app" = thunar ]; then keys ctrl+a; else keys alt+e s; fi
        fi
        keys alt+a
        menu=$(labels 243 192 3 136)
        verify_folders "$kind"
        echo "$menu" | grep -qi "Enviar a"
        keys Escape
        xdotool mousemove --window "$win" $((240*s)) $((110*s)) click 3 sleep .6
        menu=$(labels 245 485 242 108)
        verify_folders "$kind"
        echo "$menu" | grep -qi "Renombrar.*archivos"
        if echo "$menu" | grep -qi "Pegar en la carpeta"; then exit 1; fi
        keys Escape
        xdotool mousemove --window "$win" $((830*s)) $((455*s))
      done
      if [ "$app" = thunar ]; then thunar -q; wait "$reference"; fi
    done
  '
done
