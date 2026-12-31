#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=C.UTF-8
exec ../../ziran/ziran/tools/private-app timeout 55 sh -ec '
  . tests/desktop-waits.inc
  root=$ZX_NAMESPACE_ROOT
  mkdir -p "$root/Desktop" "$root/Templates" "$root/Letters/Folder"
  "${EXPLORER_TEST_BINARY:-build/explorer}" /Letters & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  wait_folder Letters
  xdotool windowsize "$win" 960 640 mousemove --window "$win" 870 550 windowfocus "$win" sleep .9
  keys() { xdotool key --delay 220 "$@" sleep .45; }
  keys Home alt+f s Home Down Return
  test -L "$root/Desktop/Folder"
  echo "Send To placed a link on the desktop"
  keys Home alt+f s Home Return
  sqlite3 "$XDG_DATA_HOME/ziran/explorer/data.db" "select text from app_state where key=\"bookmarks\"" | grep -F /Letters/Folder
  # A template added after the first File menu opening must be visible now.
  echo content > "$root/Templates/Letter.txt"
  keys alt+f d Home Return
  xdotool key ctrl+a type Proposal.txt
  keys Return
  cmp "$root/Templates/Letter.txt" "$root/Letters/Proposal.txt"
  echo "Create Document used template contents"
  mkdir -p "$root/Templates/Business/Quotes"
  echo nested > "$root/Templates/Business/Quotes/Letter.txt"
  keys alt+f d Home Right Right Left Right Return
  xdotool key ctrl+a type Quote.txt
  keys Return
  cmp "$root/Templates/Business/Quotes/Letter.txt" "$root/Letters/Quote.txt"
  echo "Nested template survived backtracking"
  for i in $(seq 1 12); do echo "$i" > "$root/Templates/Form$i.txt"; done
  keys alt+f d End Up Return
  xdotool key ctrl+a type Last.txt
  keys Return
  cmp "$root/Templates/Letter.txt" "$root/Letters/Last.txt"
  echo "Last template accessible beyond ten entries"
  keys alt+f d e
  xdotool key ctrl+a type Empty.txt
  keys Return
  test -f "$root/Letters/Empty.txt"
  test ! -s "$root/Letters/Empty.txt"
  echo "Empty File created a zero-byte file"
'
