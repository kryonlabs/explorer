#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=C.UTF-8
exec ../../ziran/ziran/tools/private-app timeout 36 sh -ec '
  mkdir -p "$ZX_NAMESPACE_ROOT/Notes/Index/Letters"
  for app in thunar explorer; do
    if [ "$app" = thunar ]; then
      thunar "$ZX_NAMESPACE_ROOT/Notes/Index" &
      title="Index - Thunar"
    else
      "${EXPLORER_TEST_BINARY:-build/explorer}" /Notes/Index & pid=$!
      trap "kill $pid 2>/dev/null || true" EXIT
      title="File Manager"
    fi
    win=$(timeout 10 xdotool search --sync --onlyvisible --name "$title" | head -1)
    xdotool windowsize "$win" 960 640 windowfocus "$win" mousemove --window "$win" 850 500 sleep 1.4
    for mode in e b; do
      xdotool key ctrl+$mode sleep .8
      words=$(import -window "$win" -crop 164x420+0+70 +repage png:- | convert - -resize 250% png:- | tesseract stdin stdout --psm 6 2>/dev/null)
      echo "$app $mode $words"
      test "$(echo "$words" | grep -ic System)" -eq 1
      if [ "$mode" = e ]; then
        if echo "$words" | grep -Eiq "Places|Devices|Folders"; then exit 1; fi
      else
        echo "$words" | grep -iq Places
        echo "$words" | grep -iq Devices
      fi
    done
    if [ "$app" = thunar ]; then thunar -q; fi
  done
'
