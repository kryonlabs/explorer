#!/bin/sh
set -eu
sdk=../../ziran/ziran
exec sh "$sdk/modules/desktop/tests/sftp.sh" "$sdk/tools/private-display" sh -ec '
  file="$HOME/share/document.txt"
  second="$HOME/share/second.txt"
  touch "$second"
  chmod 754 "$second"
  build/explorer --select "${ZX_SFTP}document.txt" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1.7
  words() {
    import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 2>/dev/null
  }
  modes() {
    stat -c "%a %n" "$file" "$second"
    test "$(stat -c %a "$file")" = "$1"
    test "$(stat -c %a "$second")" = "$2"
  }
  # Properties uses the selected server entry, including the original mode.
  xdotool key alt+Return sleep .5
  text=$(words)
  echo "$text" | grep -i "Owner ID"
  echo "$text" | grep -i Permissions
  xdotool key --delay 140 Tab Return sleep .6
  words | grep -i "Change permissions"
  xdotool key ctrl+a type 600
  xdotool key Return sleep 1.3
  modes 600 754
  # A mode change by another client must invalidate the pending request.
  xdotool key --delay 130 ctrl+2 Home ctrl+shift+e sleep .5
  chmod 644 "$file"
  xdotool key ctrl+a type 700
  xdotool key Return sleep 1
  modes 644 754
  words | grep -i "server item changed"
  # Add group write without changing the other bits on either file.
  xdotool key F5 sleep 1 key --delay 150 Home shift+Down ctrl+shift+e sleep .5
  xdotool key --delay 85 Tab Tab Tab Tab Tab space
  xdotool key --delay 85 shift+Tab shift+Tab shift+Tab shift+Tab shift+Tab Return sleep 1.5
  modes 664 774
  xdotool key --delay 150 End ctrl+shift+e sleep .5
  words | grep -i "editable Unix permissions"
  test -L "$HOME/share/shortcut"
  modes 664 774
'
