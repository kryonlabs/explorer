#!/bin/sh
set -eu
sdk=../../ziran/ziran
exec sh "$sdk/modules/desktop/tests/sftp.sh" "$sdk/tools/private-display" sh -ec '
  . tests/desktop-waits.inc
  remote="$HOME/share/Batch"
  local="$HOME/received/Batch"
  mkdir -p "$remote/sub/empty" "$HOME/received"
  echo original > "$remote/sub/file with spaces"
  echo hidden > "$remote/.hidden"
  build/explorer --select "${ZX_SFTP}Batch" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.8 key ctrl+x sleep .5 key ctrl+l sleep .4 key ctrl+a type "$HOME/received"
  xdotool key Return sleep 1.3 key ctrl+v sleep 2
  check() {
    wait_absent "$2"
    wait_created "$1/sub/empty"
    grep -qx hidden "$1/.hidden"
    grep -qx original "$1/sub/file with spaces"
  }
  check "$local" "$remote"
  mkdir "$remote"
  echo unrelated > "$remote/keep"
  xdotool key ctrl+z sleep 1.6
  grep -qx unrelated "$remote/keep"
  grep -qx original "$local/sub/file with spaces"
  mv "$remote" "$HOME/other"
  xdotool key ctrl+z sleep 2
  check "$remote" "$local"
  xdotool key ctrl+shift+z sleep 2
  check "$local" "$remote"
  echo "SFTP folder move, occupied destination, retry and redo passed"
  file="$local/sub/file with spaces"
  touch -r "$file" "$HOME/stamp"
  echo modified > "$file"
  touch -r "$HOME/stamp" "$file"
  xdotool key ctrl+z sleep 1.8
  test ! -e "$remote"
  grep -qx modified "$file"
  test -d "$local/sub/empty"
  grep -qx hidden "$local/.hidden"
  import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 2>/dev/null | grep -i "downloaded item changed"
'
