#!/bin/sh
set -eu
unset DISPLAY WAYLAND_DISPLAY XAUTHORITY DBUS_SESSION_BUS_ADDRESS
export HARMONY_DESKTOP_RECOVERY=0
work=$(mktemp -d)
trap 'python3 -c "import shutil,sys; shutil.rmtree(sys.argv[1])" "$work"' EXIT
export HOME="$work" XDG_DATA_HOME="$work/data" XDG_CONFIG_HOME="$work/config" XDG_STATE_HOME="$work/state" ZX_NAMESPACE_ROOT=/
../../ziran/ziran/tools/private-display timeout 20 sh -ec '
  mkdir "$HOME/files"
  cd "$HOME/files"
  file="print value;test"
  printf "#!/bin/sh\ntest -t 1 && pwd > launched\n" > "$file"
  chmod 700 "$file"
  cd - >/dev/null
  build/explorer "$HOME/files" & pid=$!
  win=$(xdotool search --sync --onlyvisible --name "File Manager" | head -1)
  xdotool windowfocus "$win" sleep .8 key Home shift+F10 sleep .4 key --delay 100 Home Down Return sleep .4 key Tab Tab Return
  for i in 1 2 3 4 5; do
    sleep .5
    if test -f "$HOME/files/launched"; then break; fi
  done
  test "$(cat "$HOME/files/launched")" = "$HOME/files"
  kill "$pid"
'
