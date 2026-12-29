#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  source="$HOME/share/Documents/Batch/Notes"
  target="$HOME/Downloads/Batch/Notes"
  mkdir -p "$source" "$target"
  for name in first second; do
    echo "new $name" > "$source/$name.txt"
    echo original > "$target/$name.txt"
    echo taken > "$target/$name copy.txt"
  done
  echo fresh > "$source/third.txt"
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  choose() {
    point=$(import -window "$win" png:- | convert - +repage -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep -w "$1" | head -1 | cut -f7,8)
    test -n "$point"
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1 sleep 1
  }
  xdotool windowfocus "$win" sleep 1.5 key Home sleep .3 key ctrl+shift+d sleep 1
  choose Merge
  choose Keep
  for name in first second; do
    cmp "$source/$name.txt" "$target/$name copy 2.txt"
    grep -qx original "$target/$name.txt"
    grep -qx taken "$target/$name copy.txt"
  done
  cmp "$source/third.txt" "$target/third.txt"
  xdotool key Home sleep .3 key ctrl+shift+d sleep 1
  choose Merge
  choose Replace
  for name in first second third; do cmp "$source/$name.txt" "$target/$name.txt"; done
  rm -r "$HOME/Downloads/Batch"
  target="$HOME/share/Target/Batch/Notes"
  mkdir -p "$target"
  echo original > "$target/first.txt"
  xdotool key Home sleep .3 key ctrl+x sleep .4 key ctrl+l sleep .3 key ctrl+a
  xdotool type "${ZX_DAV}Target/"
  xdotool key Return sleep 1.5 key ctrl+v sleep 1
  choose Merge
  choose Keep
  test ! -e "$HOME/share/Documents/Batch"
  grep -qx original "$target/first.txt"
  grep -qx "new first" "$target/first copy.txt"
  grep -qx "new second" "$target/second.txt"
  grep -qx fresh "$target/third.txt"
  xdotool key alt+Left sleep 1.5 key End sleep .3 key ctrl+shift+d sleep 1
'
