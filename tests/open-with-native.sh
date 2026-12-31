#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
work=$(mktemp -d)
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
export HOME="$work" XDG_DATA_HOME="$work/data" XDG_CONFIG_HOME="$work/config" XDG_STATE_HOME="$work/state" ZX_NAMESPACE_ROOT=/ LC_ALL=C
mkdir -p "$HOME/docs" "$XDG_DATA_HOME/applications" "$XDG_CONFIG_HOME"
echo original > "$HOME/docs/example file.txt"
for app in Viewer Editor; do
  cat > "$XDG_DATA_HOME/applications/$app.desktop" <<END
[Desktop Entry]
Type=Application
Name=$app
Exec=/bin/cp %f $HOME/$app
MimeType=text/plain;
END
done
cat > "$HOME/record-folder" <<'END'
#!/bin/sh
printf '%s\n' "$1" > "$HOME/received-folder"
END
chmod +x "$HOME/record-folder"
cat > "$XDG_DATA_HOME/applications/Zinnia.desktop" <<END
[Desktop Entry]
Type=Application
Name=Zinnia
Exec=$HOME/record-folder %f
MimeType=inode/directory;
END
cat > "$XDG_CONFIG_HOME/mimeapps.list" <<'END'
[Default Applications]
text/plain=Viewer.desktop;
[Added Associations]
inode/directory=Zinnia.desktop;
text/plain=Viewer.desktop;Editor.desktop;
END
../../ziran/ziran/tools/private-display timeout 35 sh -ec '
  "${EXPLORER_TEST_BINARY:-build/explorer}" "$HOME/docs" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  # Follow Thunar’s File > Open With path and choose the first alternative.
  xdotool windowfocus "$win" windowsize "$win" 960 640 mousemove --window "$win" 900 550 sleep 1
  xdotool key --delay 205 Home alt+f Down Down Down Down Down Right Home Return sleep .7
  cmp "$HOME/docs/example file.txt" "$HOME/Editor"
  test ! -f "$HOME/Viewer"
  mv "$HOME/Editor" "$HOME/from-menu"
  # Fit the full menu and move the focus border off the default app for OCR.
  xdotool windowfocus "$win" windowsize "$win" 960 900 sleep 1 key Home shift+F10 sleep .3 key Down sleep .3
  words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 11 tsv 2>/dev/null)
  echo "$words" | grep -i Viewer
  point=$(echo "$words" | grep -i Editor | head -1 | cut -f7,8)
  set -- $point
  xdotool mousemove --window "$win" $(($1/2+5)) $(($2/2+5)) click 1 sleep .7
  cmp "$HOME/docs/example file.txt" "$HOME/Editor"
  test ! -f "$HOME/Viewer"
  xdotool key ctrl+o sleep .8
  cmp "$HOME/docs/example file.txt" "$HOME/Viewer"
  grep -q example%20file.txt "$XDG_DATA_HOME/recently-used.xbel"
  # Properties offers the registered alternatives inline. Nothing is saved
  # until the existing default-application confirmation is accepted.
  xdotool windowfocus "$win" key Home alt+Return sleep .5
  click_handler() {
    words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null)
    point=$(echo "$words" | grep -iw "$1" | head -1 | cut -f7,8)
    if [ -z "$point" ]; then echo "$words" | cut -f12; exit 1; fi
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+6)) $(($2/2+6)) click 1 sleep .45
  }
  click_handler Viewer
  click_handler Editor
  grep -q "^text/plain=Viewer.desktop;" "$XDG_CONFIG_HOME/mimeapps.list"
  xdotool key Tab Return sleep .7
  grep -q "^text/plain=Editor.desktop" "$XDG_CONFIG_HOME/mimeapps.list"
  # A folder still opens normally with Return. File > Open With also lists
  # directory handlers, including the default one, through the N mnemonic.
  xdotool key Escape sleep .3
  mkdir "$HOME/docs/Example Folder"
  xdotool key F5 sleep .8 key --delay 220 Home alt+f n z Return sleep .7
  grep -Fx "$HOME/docs/Example Folder" "$HOME/received-folder"
  xdotool key --delay 180 Home Return sleep .5
  xdotool getwindowname "$win" | grep -F "Example Folder"
'
