#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=C.UTF-8
work=$(mktemp -d)
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
export HOME="$work" XDG_DATA_HOME="$work/data" XDG_CONFIG_HOME="$work/config" XDG_STATE_HOME="$work/state" XDG_CACHE_HOME="$work/cache" ZX_NAMESPACE_ROOT=/
mkdir -p "$HOME/files" "$HOME/Desktop" "$XDG_DATA_HOME/Thunar/sendto"
echo original > "$HOME/files/first item.txt"
echo second > "$HOME/files/second item.txt"
cat > "$XDG_DATA_HOME/Thunar/sendto/recipient.desktop" <<END
[Desktop Entry]
Type=Application
Name=ZX Test Recipient
Exec=/usr/bin/cp -- %F $HOME/received
MimeType=text/plain;
END
mkdir "$HOME/received"
../../ziran/ziran/tools/private-display timeout 32 sh -ec '
  "${EXPLORER_TEST_BINARY:-build/explorer}" "$HOME/files" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 mousemove --window "$win" 885 550 windowfocus "$win" sleep 1
  keys() { xdotool key --delay 200 "$@" sleep .6; }
  keys Home alt+f s z x Escape Escape
  test ! -e "$HOME/received/first item.txt"
  keys ctrl+a alt+f s z x Return
  for file in "$HOME/files/"*.txt; do
    cmp "$file" "$HOME/received/${file##*/}"
  done
  echo "Send To opened a matching XDG provider with both selected files"
'
