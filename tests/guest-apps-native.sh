#!/bin/bash
set -euo pipefail
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
(cd ../../taijios/taiji && python3 -B tools/image.py --install "$work")
export TAIJI_ROOT="$work/lib/taiji/root" SHELL="$work/lib/taiji/host/taiji"
# Exercise this checkout through Rill's Explorer entry point.
../../ziran/ziran/ziran build ../rill/desktop/explorer.tsx --target zx -o "$TAIJI_ROOT/bin/explorer.zx"
# Build with the checkout’s installed package cache before isolating the guest.
export HOME="$work" XDG_DATA_HOME="$work/data" XDG_CONFIG_HOME="$work/config" XDG_STATE_HOME="$work/state" XDG_CACHE_HOME="$work/cache" LC_ALL=C.UTF-8
export ZX_NAMESPACE_ROOT="$TAIJI_ROOT" ZX_NAMESPACE_HOME=/home
apps="$TAIJI_ROOT/home/.local/share/applications"
mkdir -p "$apps" "$TAIJI_ROOT/docs" "$XDG_CONFIG_HOME" "$XDG_DATA_HOME/applications"
export file="/docs/it's \"quoted\" \$(echo test);\\name.txt"
echo example > "$TAIJI_ROOT$file"
cat > "$apps/guest.desktop" <<END
[Desktop Entry]
Type=Application
Name=GuestReader
Exec=/bin/hello.zx
MimeType=text/plain;
END
cat > "$XDG_DATA_HOME/applications/host.desktop" <<END
[Desktop Entry]
Type=Application
Name=HostReader
Exec=/usr/bin/touch $work/host-opened
MimeType=text/plain;
END
printf '[Default Applications]\ntext/plain=host.desktop;\n' > "$XDG_CONFIG_HOME/mimeapps.list"
export expected=$(python3 -c 'import json,os; print("Arguments: "+json.dumps([os.environ["file"]]))')
"$SHELL" --handlers "$file"
../../ziran/ziran/tools/private-display timeout 45 bash -eu <<'GUI'
"$SHELL" -c "explorer /docs" > "$HOME/output" & pid=$!
trap 'kill "$pid" || true' EXIT
win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
xdotool windowfocus "$win" sleep 1 key Home
click_word() {
  sleep .6
  words=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null)
  point=$(echo "$words" | awk -v word="$1" 'index($12,word) == 1 {print int(($7+$9/2)/2), int(($8+$10/2)/2)}' | tail -1)
  if [ -z "$point" ]; then echo "$words" | cut -f12 | xargs -0; cat "$HOME/output"; exit 1; fi
  xdotool mousemove --window "$win" $point click 1 sleep .4
}
xdotool key ctrl+o
click_word GuestReader
grep -F "$expected" "$HOME/output"
test ! -e "$TAIJI_ROOT/home/.config/rill/file-types.json"
xdotool key shift+F10
click_word default
click_word GuestReader
xdotool key Tab Return sleep 1
grep -F guest.desktop "$TAIJI_ROOT/home/.config/rill/file-types.json"
xdotool key ctrl+o sleep 1
test "$(grep -Fc "$expected" "$HOME/output")" = 2
xdotool key shift+F10
click_word with
click_word Editor
editor=$(timeout 6 xdotool search --sync --onlyvisible --name 'Text Editor' | head -1)
xdotool getwindowname "$editor" | grep -F "$file"
xdotool windowclose "$editor" sleep .4
xdotool windowfocus "$win"
# An absolute link to an existing host file must never launch the guest default.
echo outside > "$HOME/outside.txt"
ln -s "$HOME/outside.txt" "$TAIJI_ROOT/docs/zzz.txt"
xdotool key F5 sleep .8 key End ctrl+o sleep 1
test "$(grep -c 'Arguments:' "$HOME/output")" = 2
grep -F guest.desktop "$TAIJI_ROOT/home/.config/rill/file-types.json"
GUI
test ! -e "$work/host-opened"
printf '[Default Applications]\ntext/plain=host.desktop;\n' | cmp - "$XDG_CONFIG_HOME/mimeapps.list"
