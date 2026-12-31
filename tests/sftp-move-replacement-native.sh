#!/bin/sh
set -eu
sdk=../../ziran/ziran
exec sh "$sdk/modules/desktop/tests/sftp.sh" "$sdk/tools/private-display" sh -ec '
  . tests/desktop-waits.inc
  folder="$HOME/send"
  app=${EXPLORER_TEST_BINARY:-build/explorer}
  title="File Manager"
  if [ "$0" = embedded ]; then
    # The SFTP fixture supplies a private HOME with desktop network access.
    # The restricted namespace is checked separately in embedded-tabs-native.sh.
    test "$ZX_NAMESPACE_ROOT" = /
    unset ZX_NAMESPACE_HOME
    mkdir "$HOME/left"
    folder="$HOME/right"
    app=build/embedded-tabs
    title="^Embedded .*/left,.*/left,.*/right,.* 2-2-1-36$"
  fi
  mkdir "$folder"
  local="$folder/document.txt"
  remote="$HOME/share/document.txt"
  printf uploaded > "$local"
  chmod 604 "$local"
  "$app" "$folder" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "$title" | head -1)
  if [ "$0" = embedded ]; then
    test "$(xdotool getwindowname "$win")" = "Embedded $HOME/left,$HOME/left,$HOME/right,$HOME 2-2-1-36"
  fi
  xdotool windowsize "$win" 960 640 windowfocus "$win" sleep 1.5 key ctrl+a sleep .3 key ctrl+x sleep .5 key ctrl+l sleep .4 key ctrl+a
  xdotool type "$ZX_SFTP"
  xdotool key Return sleep 2 key ctrl+v sleep 1.4
  point=$(wait_word Replace tail 11)
  set -- $point
  test "$(cat "$remote")" = Document
  xdotool mousemove --window "$win" $(($1/2+7)) $(($2/2+6)) click 1 sleep 1.7
  test ! -e "$local"
  test "$(cat "$remote")" = uploaded
  check_move_label() {
    xdotool key alt+e sleep .5
    text=$(history_labels)
    printf "%s\n" "$text" | grep -Ei "$1 Move .*1 item" || { echo "$text" >&2; exit 1; }
    xdotool key Escape sleep .3
  }
  check_move_label Undo
  printf occupied > "$local"
  xdotool key ctrl+z sleep 1.6
  test "$(cat "$local")" = occupied
  test "$(cat "$remote")" = uploaded
  check_move_label Undo
  mv "$local" "$HOME/occupied"
  xdotool key ctrl+z sleep 1.8
  test "$(cat "$local")" = uploaded
  test "$(stat -c %a "$local")" = 604
  test "$(cat "$remote")" = Document
  test "$(stat -c %a "$remote")" = 640
  check_move_label Redo
  xdotool key ctrl+shift+z sleep 1.8
  test ! -e "$local"
  test "$(cat "$remote")" = uploaded
  touch -r "$remote" "$HOME/stamp"
  printf modified > "$remote"
  touch -r "$HOME/stamp" "$remote"
  xdotool key ctrl+z sleep 1.6
  test ! -e "$local"
  test "$(cat "$remote")" = modified
  test "$(readlink "$HOME/share/shortcut")" = document.txt
  test -z "$(find "$HOME/share" "$folder" -name ".zx-*" -print)"
  import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 2>/dev/null | grep -i "moved item changed"
  echo "SFTP replacement move, conflict retry, modes, redo and changed bytes passed"
' "${1:-standalone}"
