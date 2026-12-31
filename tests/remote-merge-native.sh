#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  mkdir -p "$HOME/share/Documents/Batch/Notes" "$HOME/Downloads/Batch/Notes"
  mkdir -p "$HOME/share/Documents/Batch/Notes/New/Empty"
  echo secret > "$HOME/share/Documents/Batch/Notes/New/.hidden"
  echo from-server > "$HOME/share/Documents/Batch/Notes/file"
  echo original > "$HOME/Downloads/Batch/Notes/keep"
  echo prior > "$HOME/Downloads/Batch/Notes/overlap"
  echo replacement > "$HOME/share/Documents/Batch/Notes/overlap"
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key Home sleep .3 key ctrl+shift+d sleep 1
  test ! -e "$HOME/Downloads/Batch/Notes/file"
  point=$(import -window "$win" png:- | convert - +repage -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep -iw merge | head -1 | cut -f7,8)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1 sleep 1
  point=$(import -window "$win" png:- | convert - +repage -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep -iw replace | tail -1 | cut -f7,8)
  set -- $point
  grep -qx prior "$HOME/Downloads/Batch/Notes/overlap"
  xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1 sleep 1.3
  grep -qx replacement "$HOME/Downloads/Batch/Notes/overlap"
  cmp "$HOME/share/Documents/Batch/Notes/file" "$HOME/Downloads/Batch/Notes/file"
  grep -qx original "$HOME/Downloads/Batch/Notes/keep"
  local="$HOME/Downloads/Batch/Notes"
  echo later > "$local/later"
  xdotool key ctrl+z sleep .4 key Tab sleep .2 key Return sleep 1.6
  test ! -e "$local/New"
  test ! -e "$local/file"
  grep -qx prior "$local/overlap"
  grep -qx original "$local/keep"
  grep -qx later "$local/later"
  echo newer > "$HOME/share/Documents/Batch/Notes/overlap"
  echo unrelated > "$HOME/share/Documents/Batch/Notes/added"
  xdotool key ctrl+shift+z sleep 1.7
  test ! -e "$local/added"
  test -d "$local/New/Empty"
  grep -qx secret "$local/New/.hidden"
  grep -qx from-server "$local/file"
  grep -qx original "$local/keep"
  grep -qx later "$local/later"
  grep -qx replacement "$local/overlap"
  grep -qx newer "$HOME/share/Documents/Batch/Notes/overlap"
  echo "Merged additions and replacements restored independently of later changes"
  rm -r "$HOME/Downloads/Batch"
  xdotool key End sleep .3 key ctrl+shift+d sleep 1
'
