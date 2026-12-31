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
# The first matching name must be Alpha regardless of directory order.
recipient() {
  mkdir "$HOME/$1"
  mkdir -p "$3/Thunar/sendto"
  cat > "$3/Thunar/sendto/$1.desktop" <<END
[Desktop Entry]
Type=Application
Name=ZX Test $1
Exec=/usr/bin/cp -- %F $HOME/$1
MimeType=$2;
END
}
# Desktop discovery reads user entries before the system data directories.
export XDG_DATA_DIRS="$work/system:${XDG_DATA_DIRS:-/usr/local/share:/usr/share}"
recipient Zulu text/plain "$XDG_DATA_HOME"
recipient Aardvark image/png "$XDG_DATA_HOME"
recipient Alpha text/plain "$work/system"
../../ziran/ziran/tools/private-display timeout 32 sh -ec '
  "${EXPLORER_TEST_BINARY:-build/explorer}" "$HOME/files" & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 mousemove --window "$win" 885 550 windowfocus "$win" sleep 1
  keys() { xdotool key --delay 200 "$@" sleep .6; }
  keys Home alt+f s z x Escape Escape
  for handler in Alpha Zulu Aardvark; do
    test ! -e "$HOME/$handler/first item.txt"
  done
  keys ctrl+a alt+f s z x Return
  for file in "$HOME/files/"*.txt; do
    cmp "$file" "$HOME/Alpha/${file##*/}"
    test ! -e "$HOME/Zulu/${file##*/}"
    test ! -e "$HOME/Aardvark/${file##*/}"
  done
  echo "Send To opened a matching XDG provider with both selected files"
'
