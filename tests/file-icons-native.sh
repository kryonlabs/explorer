#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
exec ../../ziran/ziran/tools/private-app timeout 45 sh -ec '
  docs="$ZX_NAMESPACE_ROOT/docs"
  mkdir -p "$docs/Folder"
  echo plain > "$docs/Note.txt"
  echo "%PDF-1.4" > "$docs/Guide.pdf"
  echo "#!/bin/sh" > "$docs/Test.sh"
  chmod +x "$docs/Test.sh"
  echo "<html>" > "$docs/Page.html"
  ln -s Folder "$docs/Shortcut"
  capture() {
    win=$(xdotool search --sync --onlyvisible --name "$1" | head -1)
    xdotool windowsize "$win" 1080 600 windowfocus "$win" mousemove --window "$win" 1000 540 sleep 2
    import -window "$win" "$HOME/$2.png"
    if test -n "${SHOT:-}"; then import -window "$win" "$SHOT-$2.png"; fi
  }
  thunar "$docs" &
  capture "docs - Thunar" reference
  thunar -q
  "${EXPLORER_TEST_BINARY:-build/explorer}" /docs & pid=$!
  trap "kill $pid" EXIT
  capture "File Manager" actual
  python3 tests/file-icons.py "$HOME"
'
