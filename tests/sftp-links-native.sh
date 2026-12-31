#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
sdk=../../ziran/ziran
exec sh "$sdk/modules/desktop/tests/sftp.sh" "$sdk/tools/private-display" sh -ec '
  . tests/desktop-waits.inc
  mkdir -p "$HOME/share/Folder" "$HOME/data/applications" "$HOME/settings"
  ln -s Folder "$HOME/share/alias"
  ln -s alias "$HOME/share/nested"
  ln -s missing "$HOME/share/broken"
  printf "#!/bin/sh\nprintf %%s \"\$1\" > \"\$HOME/opened\"\n" > "$HOME/viewer"
  chmod +x "$HOME/viewer"
  printf "[Desktop Entry]\nType=Application\nName=Viewer\nExec=%s/viewer %%u\nMimeType=text/plain;\n" "$HOME" > "$HOME/data/applications/viewer.desktop"
  printf "[Default Applications]\ntext/plain=viewer.desktop;\n" > "$HOME/settings/mimeapps.list"
  build/explorer --select "${ZX_SFTP}document.txt" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep 1.6
  edit() {
    xdotool key alt+e sleep .5
    point=$(wait_word "$1" head 11)
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+6)) click 1 sleep 1.3
  }
  edit Make
  test "$(readlink "$HOME/share/Link to document.txt")" = document.txt
  xdotool key ctrl+z sleep 1.2
  test ! -L "$HOME/share/Link to document.txt"
  test -f "$HOME/share/document.txt"
  xdotool key ctrl+shift+z sleep 1.2
  test "$(readlink "$HOME/share/Link to document.txt")" = document.txt
  xdotool key ctrl+2 sleep .3 key End sleep .3 key Return sleep 1.2
  test "$(cat "$HOME/opened")" = "${ZX_SFTP}document.txt"
  xdotool key End sleep .3
  edit Duplicate
  test "$(readlink "$HOME/share/shortcut copy")" = document.txt
  xdotool key Home sleep .2 type nested
  xdotool key Return sleep 1.3 key ctrl+shift+n sleep .5 key ctrl+a type Inside
  xdotool key Return sleep 1.3
  wait_created "$HOME/share/Folder/Inside"
  test "$(cat "$HOME/share/document.txt")" = Document
  test -L "$HOME/share/broken"
  echo "Mounted Make link, file launch, no-follow duplicate and nested folder navigation passed"
'
