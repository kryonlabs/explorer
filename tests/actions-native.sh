#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" ZX_NAMESPACE_ROOT="$temp/files"
mkdir "$ZX_NAMESPACE_ROOT"
unset DESKTOP_STARTUP_ID
cat >"$temp/check-startup" <<'EOF'
#!/bin/sh
set -eu
test -n "$DESKTOP_STARTUP_ID"
cp -- "$1" copied.txt
EOF
chmod +x "$temp/check-startup"
export PATH="$temp:$PATH"
../../ziran/ziran/tools/private-display timeout 20 sh -ec '
  root="$ZX_NAMESPACE_ROOT"
  echo example > "$root/two words.txt"
  export ZX_NAMESPACE_ROOT=/
  build/explorer --location "$root" & pid=$!
  sleep 1
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowsize "$win" 960 640 windowfocus --sync "$win" sleep .4
  click() { xdotool mousemove --window "$win" "$1" "$2" click 1; sleep .2; }
  xdotool key alt+e
  sleep .2
  y=$(import -window "$win" png:- | convert - -resize 200% png:- | tesseract stdin stdout --psm 6 tsv 2>/dev/null | grep -i Configure | head -1 | cut -f8)
  test -n "$y"
  click 76 $((y/2+6))
  click 242 356
  click 240 187
  xdotool type CopyTest
  click 536 187
  xdotool type Tools/Files
  click 240 252
  xdotool type "check-startup %f"
  click 460 392
  xdotool type folder
  click 536 463
  xdotool key ctrl+shift+k
  click 274 572
  click 623 572
  sleep .3
  kill "$pid"
  wait "$pid" || true
  build/explorer --location "$root" & pid=$!
  sleep 1
  win=$(xdotool search --sync --onlyvisible --name Explorer | head -1)
  xdotool windowsize "$win" 960 640 windowfocus --sync "$win" sleep .4
  xdotool key Home ctrl+shift+k
  sleep .6
  cmp "$root/two words.txt" "$root/copied.txt"
  rm "$root/copied.txt"
  xdotool key F5
  sleep .6
  xdotool key Home shift+F10
  sleep .3
  xdotool key Home
  sleep .2
  xdotool key Down
  sleep .5
  xdotool key --delay 300 Right Right Left Right
  sleep .3
  xdotool key Return
  sleep .5
  cmp "$root/two words.txt" "$root/copied.txt"
  echo other > "$root/another.txt"
  rm "$root/copied.txt"
  xdotool key F5 sleep .6 key ctrl+a sleep .3 key ctrl+shift+k sleep .6
  test ! -e "$root/copied.txt"
  kill "$pid"
'
