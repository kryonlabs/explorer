#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
for language in es en; do
  export LANGUAGE=$language
  if test "$language" = es; then export LC_ALL=es_PY.UTF-8; else export LC_ALL=en_US.UTF-8; fi
  for scale in 1 2; do
    GDK_SCALE=$scale ../../ziran/ziran/tools/private-app -s '-screen 0 2100x1360x24' timeout 75 sh -ec '
      s=$GDK_SCALE
      if test "$LANGUAGE" = es; then
        computer=Equipo; drive="Sistema de archivos"; files="archivos?"; kind=montable
      else
        computer=Computer; drive="File System"; files="files?"; kind=mountable
      fi
      for app in thunar explorer; do
        if [ "$app" = thunar ]; then
          thunar computer:/// & reference=$!; title=".*Thunar"
        else
          "${EXPLORER_TEST_BINARY:-build/explorer}" computer:/// & pid=$!
          trap "kill $pid 2>/dev/null || true" EXIT
          title="File Manager"
        fi
        win=$(timeout 12 xdotool search --sync --onlyvisible --name "$title" | head -1)
        xdotool windowsize "$win" $((960*s)) $((640*s)) windowfocus "$win" mousemove --window "$win" $((830*s)) $((455*s)) sleep 1.3
        status() {
          text=$(import -window root -crop $((960*s))x$((31*s))+0+$((609*s)) +repage png:- |
            convert - -resize $((300/s))% png:- | tesseract stdin stdout --psm 7 2>/dev/null)
          echo "$app $s× $text"
          echo "$text" | grep -Eiq "$1"
        }
        xdotool getwindowname "$win" | grep -F "$computer "
        status "[0-9]+ $files: 0 bytes"
        xdotool mousemove --window "$win" $((239*s)) $((108*s)) click 1 sleep .6
        status "$drive.*root.link.*$kind"
        xdotool key Return
        timeout 10 xdotool search --onlyvisible --sync --name "^$drive " >/dev/null
        if [ "$app" = thunar ]; then
          kill "$reference"
          wait "$reference" || test "$?" = 143
        fi
      done
    '
  done
done
