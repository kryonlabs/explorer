#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=es_PY.UTF-8 LANGUAGE=es
for scale in 1 2; do
  GDK_SCALE=$scale ../../ziran/ziran/tools/private-app -s '-screen 0 2100x1360x24' timeout 40 sh -ec '
    s=$GDK_SCALE
    export ZX_NAMESPACE_HOME=/home
    for root in "$HOME" "$ZX_NAMESPACE_ROOT/home"; do
      mkdir -p "$root/Notes/Index"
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
      xdotool windowsize "$win" $((960*s)) $((640*s)) windowfocus "$win" mousemove --window "$win" 850 500 sleep 1.2
      check_pane() {
        if [ "$app" = thunar ]; then
          actual=$(xfconf-query -c thunar -p /last-side-pane)
          expected=THUNAR_SIDEPANE_TYPE_$1
        else
          actual=$(sqlite3 "$XDG_DATA_HOME/ziran/explorer/data.db" "select json_extract(text, \"\$.tree\") from app_state where key=\"preferences\"")
          expected=$2
        fi
        echo "$app $s× $actual (expected $expected)"
        test "$actual" = "$expected"
      }
      labels() {
        import -window root -crop $(($1*s))x$(($2*s))+$(($3*s))+$(($4*s)) +repage png:- |
          convert - -resize $((300/s))% png:- | tesseract stdin stdout --psm 6 2>/dev/null
      }
      xdotool key --delay 240 alt+v p r sleep 1
      check_pane TREE 1
      xdotool mousemove --window "$win" $((84*s)) $((132*s)) click 3 sleep .7
      menu=$(labels 250 405 87 134)
      echo "$menu"
      for text in Abrir "Crear una carpeta" Copiar Propiedades; do
        echo "$menu" | grep -qi "$text"
      done
      xdotool key Escape sleep .4 mousemove --window "$win" 850 500 key --delay 240 alt+v p a sleep .8
      check_pane SHORTCUTS 0
      xdotool key alt+a sleep .6
      menu=$(labels 310 125 0 27)
      echo "$menu"
      echo "$menu" | grep -qi "Ventana nueva"
      xdotool key Escape
      if [ "$app" = thunar ]; then thunar -q; fi
    done
  '
done
