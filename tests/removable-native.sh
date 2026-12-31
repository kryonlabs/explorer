#!/bin/sh
# Safely remove a USB stick offered by a private disk service.
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1 LC_ALL=en_US.UTF-8
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/docs"
export work HOME="$work" XDG_CONFIG_HOME="$work/config" XDG_DATA_HOME="$work/data" \
  XDG_STATE_HOME="$work/state" UDISKS_LOG="$work/log" ZX_NAMESPACE_ROOT=/
../../ziran/ziran/tools/private-display /usr/bin/python3 \
  ../../ziran/ziran/modules/desktop/tests/udisks.py timeout 45 sh -ec '
  # Print the middle of the first sidebar row holding a word.
  row() {
    import -window "$win" "$work/shot.png"
    convert "$work/shot.png" -crop "${2:-72x530+42+75}" +repage -resize 300% "$work/side.png"
    tesseract "$work/side.png" stdout --psm 6 tsv 2>/dev/null |
      awk -F "\t" -v word="$1" "\$12 ~ word { print int((\$8 + \$10 / 2) / 3 + 75); exit }"
  }
  wait_row() {
    for attempt in $(seq 1 20); do
      y=$(row "$@")
      if test -n "$y"; then return; fi
      sleep .4
    done
    if test -n "${SHOT:-}"; then cp "$work/shot.png" "$SHOT-missing.png"; fi
    echo "Missing $1"
    exit 1
  }
  "${EXPLORER_TEST_BINARY:-build/explorer}" computer:/// & pid=$!
  trap "kill $pid 2>/dev/null || true" EXIT
  win=$(timeout 12 xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowsize "$win" 960 640 windowfocus "$win"
  wait_row STICK
  # Inspect the Computer pane separately from the duplicate sidebar labels.
  for attempt in $(seq 1 12); do
    pane=$(import -window "$win" png:- | convert - -crop 770x515+180+74 +repage -resize 200% png:- | tesseract stdin stdout --psm 6 2>/dev/null)
    if echo "$pane" | grep -iwq STICK && echo "$pane" | grep -iwq DISC; then break; fi
    sleep .25
  done
  echo "$pane"
  for name in STICK DISC; do
    test "$(echo "$pane" | grep -iow "$name" | wc -l)" = 1
  done
  wait_row STICK
  xdotool mousemove --window "$win" 70 "$y" click 3 sleep .6
  wait_row Remove 128x530+36+75
  if test -n "${SHOT:-}"; then cp "$work/shot.png" "$SHOT-menu.png"; fi
  xdotool mousemove --window "$win" 70 "$y" click 1
  for attempt in $(seq 1 30); do
    if test -e "$work/log"; then break; fi
    sleep .1
  done
  test "$(cat "$work/log")" = "PowerOff stick"
  sleep 2
  test -z "$(row STICK)"
'
