#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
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
cat > "$XDG_CONFIG_HOME/mimeapps.list" <<'END'
[Default Applications]
text/plain=Viewer.desktop;
[Added Associations]
text/plain=Viewer.desktop;Editor.desktop;
END
../../ziran/ziran/tools/private-display timeout 20 sh -ec '
  build/explorer "$HOME/docs" & pid=$!
  trap "kill $pid" EXIT
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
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
'
