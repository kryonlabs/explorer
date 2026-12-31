#!/bin/sh
set -eu
sdk=../../ziran/ziran
exec sh "$sdk/modules/desktop/tests/sftp.sh" "$sdk/tools/private-display" sh -ec '
  mkdir -p "$HOME/share/Folder" "$HOME/data/applications" "$HOME/settings"
  ln -s Folder "$HOME/share/Portal"
  printf "#!/bin/sh\ntouch \"\$HOME/opened\"\n" > "$HOME/viewer"
  chmod +x "$HOME/viewer"
  printf "[Desktop Entry]\nType=Application\nName=Viewer\nExec=%s/viewer %%u\nMimeType=text/plain;\n" "$HOME" > "$HOME/data/applications/viewer.desktop"
  printf "[Default Applications]\ntext/plain=viewer.desktop;\n" > "$HOME/settings/mimeapps.list"
  build/explorer --select "${ZX_SFTP}Portal" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  words() {
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 2>/dev/null
  }
  mkdir_here() {
    echo "Checking $1 in $2"
    xdotool key ctrl+shift+n sleep .5 key ctrl+a type "$1"
    xdotool key Return sleep 1.2
    test -d "$HOME/share/$2$1" || { words; find "$HOME/share" -type d; exit 1; }
  }
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1.7 key ctrl+shift+p sleep 1.5
  mkdir_here InTab Folder/
  xdotool key alt+1 sleep 1
  mkdir_here Original ""
  xdotool key ctrl+2 sleep .4 key Home sleep .5
  point=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null | grep -iw Portal | head -1 | cut -f7,8)
  test -n "$point" || { words; exit 1; }
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+5)) click 2 sleep 1.5
  mkdir_here Middle Folder/
  xdotool key alt+1 sleep 1 key End sleep .3 key ctrl+shift+p sleep 1.2
  test ! -e "$HOME/opened"
  words | grep -i "link points to a file" || { words; exit 1; }
  xdotool key Home sleep .2 type Portal
  xdotool key ctrl+shift+o
  for i in $(seq 1 50); do
    other=$(xdotool search --onlyvisible --name "File Manager" | grep -vx "$win" | head -1)
    test -z "$other" || break
    sleep .2
  done
  test -n "$other"
  child=$(xdotool getwindowpid "$other")
  trap "kill $pid $child 2>/dev/null || true" EXIT
  xdotool windowfocus "$other" sleep 1.5
  mkdir_here InWindow Folder/
  test ! -e "$HOME/opened"
  echo "SFTP folder link tab, original tab, middle click and separate window passed"
'
