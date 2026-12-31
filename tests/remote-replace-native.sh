#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-display /usr/bin/python3 ../../ziran/ziran/modules/desktop/tests/webdav.py sh -ec '
  mkdir "$HOME/share/Target"
  target="$HOME/share/Target/file name.txt"
  printf "older bytes" > "$target"
  echo original > "$HOME/Downloads/file name.txt"
  build/explorer "${ZX_DAV}Documents/" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.5 key ctrl+a sleep .3 key ctrl+shift+d sleep 1
  replace() {
    point=$(import -window "$win" png:- | convert - +repage -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep -iw Replace | tail -1 | cut -f7,8)
    set -- $point
    test "$#" -eq 2
    xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1 sleep 1.3
  }
  test "$(cat "$HOME/Downloads/file name.txt")" = original
  replace
  local="$HOME/Downloads/file name.txt"
  remote="$HOME/share/Documents/file name.txt"
  cmp "$remote" "$local"
  xdotool key ctrl+z sleep 1.3
  grep -qx original "$local"
  printf changed > "$remote"
  xdotool key ctrl+shift+z sleep 1.3
  test "$(cat "$local")" = "from WebDAV"
  printf "from WebDAV" > "$remote"
  touch -r "$local" "$HOME/stamp"
  printf "edited file" > "$local"
  touch -r "$HOME/stamp" "$local"
  xdotool key ctrl+z sleep 1.3
  test "$(cat "$local")" = "edited file"
  import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 2>/dev/null | grep -i "replaced file changed"
  cat "$remote" > "$local"
  echo "Download replacement undo, independent redo and changed-file refusal passed"
  # The source changed while testing Redo. Select its current server revision.
  xdotool key F5 sleep 1.2 key ctrl+a sleep .4 key ctrl+c sleep .4 key ctrl+l sleep .3 key ctrl+a
  xdotool type "${ZX_DAV}Target/"
  xdotool key Return sleep 1.5 key ctrl+v sleep 1.3
  test "$(cat "$target")" = "older bytes"
  replace
  cmp "$remote" "$target"
  xdotool key ctrl+z sleep 1.5
  test "$(cat "$target")" = "older bytes"
  printf independent > "$remote"
  xdotool key ctrl+shift+z sleep 1.5
  test "$(cat "$target")" = "from WebDAV"
  test "$(cat "$remote")" = independent
  touch -r "$target" "$HOME/stamp"
  printf "other bytes" > "$target"
  touch -r "$HOME/stamp" "$target"
  xdotool key ctrl+z sleep 1.5
  test "$(cat "$target")" = "other bytes"
  test "$(cat "$remote")" = independent
  test -z "$(find "$HOME/share" -name ".zx-*" -print)"
  import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 2>/dev/null | grep -i "replaced file changed"
  echo "Same-server replacement restored the previous bytes and refused a later edit"
'
