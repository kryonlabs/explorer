#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0 OMP_THREAD_LIMIT=1
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
export HOME="$temp" XDG_DATA_HOME="$temp/data" XDG_CONFIG_HOME="$temp/config" XDG_STATE_HOME="$temp/state" XDG_CACHE_HOME="$temp/cache" ZX_NAMESPACE_ROOT=/
../../ziran/ziran/tools/private-display dbus-run-session -- timeout 55 sh -ec '
  . tests/desktop-waits.inc
  for app in First Second; do
    mkdir -p "$HOME/$app"
    printf "[Desktop Entry]\nType=Application\nName=Probe\nExec=/usr/bin/touch %s/%s-ran\n" "$HOME" "$app" > "$HOME/$app/Probe.desktop"
    chmod 600 "$HOME/$app/Probe.desktop"
  done
  mkdir -p "$HOME/Links/Target"
  printf "[Desktop Entry]\nType=Link\nName=Folder\nURL=file://%s/Links/Target\n" "$HOME" > "$HOME/Links/Alink.desktop"
  ran() {
    for attempt in $(seq 1 30); do
      if [ -e "$HOME/$1-ran" ]; then rm "$HOME/$1-ran"; return 0; fi
      sleep .1
    done
    echo "$1 launcher did not run" >&2
    return 1
  }
  explorer() {
    "${EXPLORER_TEST_BINARY:-build/explorer}" "$1" & pid=$!
    trap "kill $pid 2>/dev/null || true" EXIT
    win=$(timeout 12 xdotool search --sync --onlyvisible --name Explorer | head -1)
    wait_folder "${1##*/}"
    xdotool windowfocus "$win" windowsize "$win" 960 640 sleep .8
  }
  quit() { xdotool windowfocus "$win" key ctrl+q; wait "$pid"; trap - EXIT; }
  # Thunar can close another window during a search, so search again.
  find_window() {
    for attempt in $(seq 1 60); do
      found=$(xdotool search --onlyvisible --name "$1" 2>/dev/null | head -1)
      if [ -n "$found" ]; then echo "$found"; return 0; fi
      sleep .2
    done
    echo "No window named $1" >&2
    return 1
  }
  browse() {
    thunar "$1" &
    main=$(find_window "${1##*/} - Thunar")
    xdotool windowfocus "$main" sleep 1 key Home sleep .3 key Return sleep .8
  }
  # Approve in Explorer. The second launch asks nothing and Thunar agrees.
  explorer "$HOME/First"
  xdotool key Home Return sleep .6
  wait_word Trust head 11 exact
  # Cancel has the focus, followed by Run and Trust and Run.
  xdotool key --delay 150 Tab Tab Return
  ran First
  test -x "$HOME/First/Probe.desktop"
  xdotool sleep .4 key Home Return
  ran First
  # An edit withdraws the approval.
  sed -i s/Name=Probe/Name=Edited/ "$HOME/First/Probe.desktop"
  xdotool key F5 sleep .6 key Home Return sleep .8
  test ! -e "$HOME/First-ran"
  wait_word Trust head 11 exact
  xdotool key Escape sleep .3
  sed -i s/Name=Edited/Name=Probe/ "$HOME/First/Probe.desktop"
  quit
  browse "$HOME/First"
  ran First
  # Approve in Thunar, then launch from Explorer.
  browse "$HOME/Second"
  test ! -e "$HOME/Second-ran"
  prompt=$(find_window Attention)
  xdotool windowfocus "$prompt" sleep .3 key alt+s
  ran Second
  thunar -q
  explorer "$HOME/Second"
  xdotool key Home Return
  ran Second
  quit
  explorer "$HOME/Links"
  xdotool key End Return
  wait_folder Target
  quit
  echo "Launcher approval matches Xfce"
'
