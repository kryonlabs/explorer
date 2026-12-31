#!/bin/sh
set -eu
sdk=../../ziran/ziran
exec sh "$sdk/modules/desktop/tests/sftp.sh" "$sdk/tools/private-display" sh -ec '
  mkdir "$HOME/send"
  local="$HOME/send/document.txt"
  remote="$HOME/share/document.txt"
  printf uploaded > "$local"
  build/explorer "$HOME/send" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+a sleep .3 key ctrl+c sleep .5 key ctrl+l sleep .4 key ctrl+a
  xdotool type "$ZX_SFTP"
  xdotool key Return sleep 2 key ctrl+v sleep 1.4
  point=$(import -window "$win" png:- | convert - +repage -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep -iw Replace | tail -1 | cut -f7,8)
  set -- $point
  test "$(cat "$remote")" = Document
  xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1 sleep 1.6
  cmp "$local" "$remote"
  xdotool key ctrl+z sleep 1.8
  test "$(cat "$remote")" = Document
  test "$(stat -c %a "$remote")" = 640
  printf changed > "$local"
  xdotool key ctrl+shift+z sleep 1.8
  test "$(cat "$remote")" = uploaded
  echo "SFTP upload replacement, mode restoration and source-independent redo passed"
  touch -r "$remote" "$HOME/stamp"
  printf modified > "$remote"
  touch -r "$HOME/stamp" "$remote"
  xdotool key ctrl+z sleep 1.8
  test "$(cat "$remote")" = modified
  test "$(cat "$local")" = changed
  test "$(readlink "$HOME/share/shortcut")" = document.txt
  test -z "$(find "$HOME/share" -name ".zx-*" -print)"
  import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 2>/dev/null | grep -i "replaced file changed"
'
