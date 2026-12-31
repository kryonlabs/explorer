#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" XDG_CACHE_HOME="$temp/cache" ZX_NAMESPACE_ROOT=/
mkdir "$temp/bin" "$temp/Media"
for name in thunar-volman thunar-volman-settings; do
  printf '#!/bin/sh\necho "%s $*" >> "$HOME/log"\n' "$name" > "$temp/bin/$name"
  chmod 700 "$temp/bin/$name"
done
# Only this private network namespace receives the device events.
PATH="$temp/bin:$PATH" ../../ziran/ziran/tools/private-display -s "-screen 0 1280x1024x24" dbus-run-session -- timeout 50 unshare -Urn sh -ec '
  . tests/desktop-waits.inc
  plug() { python3 ../../ziran/ziran/modules/desktop/tests/udev-event.py add block "/devices/test/$1"; }
  logged() {
    for attempt in $(seq 1 40); do
      if grep -q "$1" "$HOME/log" 2>/dev/null; then return 0; fi
      sleep .1
    done
    echo "Expected $1" >&2
    return 1
  }
  explorer() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" "$HOME/Media" & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
    wait_folder Media
    xdotool windowfocus "$win" windowsize "$win" 960 980 sleep .8
  }
  choose() {
    point=$(wait_word "$1" "${2:-head}")
    set -- $point
    xdotool mousemove --window "$win" $(($1/2+8)) $(($2/2+5)) click 1 sleep .5
  }
  explorer
  # The namespace also maps this user to root.
  import -window "$win" png:- | convert - -crop 960x32+0+28 +repage -negate -resize 200% png:- | tesseract stdin stdout --psm 7 2>/dev/null | grep "root account"
  plug before
  sleep 1.5
  test ! -e "$HOME/log"
  xdotool key alt+e sleep .5
  choose Preferences
  choose Advanced
  choose Configure
  logged "thunar-volman-settings"
  xdotool windowfocus "$win"
  choose Manage
  if [ -n "${SHOT:-}" ]; then import -window "$win" "$SHOT-volman.png"; fi
  xdotool key Escape sleep 1.5
  plug during
  logged "thunar-volman --device-added /sys/devices/test/during"
  xdotool windowfocus "$win" key ctrl+q
  wait "$pid"
  explorer
  sleep 1.5
  plug after
  logged "thunar-volman --device-added /sys/devices/test/after"
  if grep before "$HOME/log"; then exit 1; fi
'
