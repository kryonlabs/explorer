#!/bin/sh
set -eu
sdk=../../ziran/ziran
exec sh "$sdk/modules/desktop/tests/sftp.sh" "$sdk/tools/private-display" sh -ec '
  folder="$HOME/share/Batch"
  mkdir -p "$folder/sub" "$HOME/outside"
  touch "$folder/.hidden" "$folder/sub/file" "$HOME/outside/keep"
  ln -s ../../outside "$folder/link"
  ln -s ../document.txt "$folder/file-link"
  chmod 600 "$HOME/share/document.txt"
  chmod 700 "$folder"
  chmod 711 "$folder/sub"
  chmod 600 "$folder/.hidden" "$HOME/outside/keep"
  chmod 604 "$folder/sub/file"
  modes() {
    actual=$(stat -c %a "$folder" "$folder/sub" "$folder/.hidden" "$folder/sub/file" "$HOME/outside/keep" | paste -sd " ")
    echo "Modes $actual"
    test "$actual" = "$1 600"
    test "$(readlink "$folder/link")" = ../../outside
    test "$(readlink "$folder/file-link")" = ../document.txt
    test "$(stat -c %a "$HOME/share/document.txt")" = 600
    grep -qx Document "$HOME/share/document.txt"
  }
  build/explorer --select "${ZX_SFTP}Batch" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.7 key ctrl+shift+e sleep .5 key ctrl+a type 750
  xdotool key --delay 80 Tab Tab Tab Tab Tab Tab Tab Tab Tab Tab space
  xdotool sleep .4 key Tab ctrl+a type 640
  xdotool key Tab Tab Return sleep 1.8
  modes "750 750 640 640"
  xdotool key ctrl+z sleep 2.5
  modes "700 711 600 604"
  xdotool key ctrl+shift+z sleep 2.5
  modes "750 750 640 640"
  # A later change by another client must stop the undo before any descendants.
  chmod 755 "$folder"
  xdotool key ctrl+z sleep 1.5
  modes "755 750 640 640"
  import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 2>/dev/null | grep -i "server item changed"
'
