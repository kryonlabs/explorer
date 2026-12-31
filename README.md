# Explorer

Explorer is a Kryon file manager written in portable C99, TSX and CSS. Its `.zx` image
runs on Linux and in the browser. The file model and transfer jobs use the
portable `ziran/namespace` package. The runner supplies filesystem access,
desktop handlers, artwork and native clipboard services.

## Build and run

The Linux desktop provider uses GTK 3 and GIO. Install their development
headers, including `gio-unix-2.0`, for native builds. From the Ziran
checkout, restore the versions recorded in `ziran.lock` and check the
installed interfaces before building.

```sh
(cd ../../kryon/explorer && ../../ziran/ziran/ziran install)
PATH="$PWD/node_modules/.bin:$PATH" python3 tools/check-installed-types.py ../../kryon/explorer/tsconfig.json
./ziran check ../../kryon/explorer/explorer.c
./ziran build ../../kryon/explorer/explorer.c --target zx -o ../../kryon/explorer/build/explorer.zx
ZX_NAMESPACE_ROOT="$HOME" ./ziran run ../../kryon/explorer/build/explorer.zx -- --location /Downloads
```

Run `explorer --help` for options or `explorer --version` for build information. `-w` and `--window` are aliases for `--new-window`.

Pass a directory as an absolute path or with `--location`. Relative arguments start in the launch directory when it is inside the namespace and otherwise start in Explorer’s home folder. Use `--` before a filename beginning with a dash. Absolute paths are relative
to the namespace exposed by `ZX_NAMESPACE_ROOT`. With `/` as the root,
Explorer starts in `$HOME`. Places, Alt+Home and `~` use that same directory.
A host can set `ZX_NAMESPACE_HOME` to an absolute path inside a restricted
namespace. Taiji uses `/home`. Without a configured home, a restricted
namespace starts at its root. File System always opens `/` within the namespace.
With a full Linux root and the default home, Places, Send To Desktop and
document templates follow `user-dirs.dirs` in the XDG configuration directory.
Mapping a special folder to Home disables it.
Use the native app for independent windows.

Embedded hosts can register `onDirectoryChanged(listener)` from `src/windows.ts`.
The first window tick and each change of the active folder report an absolute
namespace path, or an empty string for virtual locations, servers and Trash.
For per-window persistence, register `onLocalTabsChanged(listener)` before the
first frame. Pass the five callback arguments back to `restoreLocalTabs` on
startup. They are the local folder paths in left-to-right order, the active
index, the number of left tabs, the inactive pane's selected index and the
left pane percentage (1–99). Both indices are zero-based across the entire
list. Single panes use zero for the left tab count and inactive index.
Duplicate paths retain independent tabs. Missing folders are skipped and an
empty pane is omitted. Restoration acts only on the current window. Supply
the layout before the first frame to apply it after preferences load and
skip normal launch arguments and global session restoration.

```sh
./ziran build ../../kryon/explorer/explorer.c --target native -o ../../kryon/explorer/build/explorer
ZX_NAMESPACE_ROOT="$HOME" ../../kryon/explorer/build/explorer
```

With a full Linux root, a running Explorer accepts `ShowFolders`, `ShowItems` and `ShowItemProperties` requests for local files and supported server addresses over `org.freedesktop.FileManager1` when the name is free. Requests wait for open prompts to close. Use `--select` with server addresses to reveal items in their parent folders. Explorer leaves an existing session owner in place.

With `ZX_NAMESPACE_ROOT=/` the Linux provider uses the user's desktop
Trash. A restricted root keeps its own Trash. An installed Kryon `terminal`
on `PATH` can open the selected directory. The browser uses its own
namespace and reports unavailable desktop features in Help.

In Taiji, Open uses the guest MIME default or asks you to choose an installed
ZX application. Open with changes only this launch. Set default application
asks for confirmation and saves the association inside the guest. Explorer
requires matching `TAIJI_ROOT` and `ZX_NAMESPACE_ROOT` and an absolute Taiji
`SHELL`. A restricted namespace never uses Linux desktop file associations.
Run `tests/guest-apps-native.sh` after building Taiji's desktop to check the
shared Explorer and guest Text Editor on a private display.

Build the web runner from the same image. Run these commands from the Projects root.

```sh
ziran/ziran/ziran build kryon/explorer/build/explorer.zx --target web \
  --sdk-from kryon/explorer/explorer.c -o kryon/explorer/build/explorer-web
cmp kryon/explorer/build/explorer.zx kryon/explorer/build/explorer-web-web.zx
```

Serve `kryon/explorer/build/` over HTTP and open `explorer-web.html`.
Keep the generated JavaScript, module, WebAssembly and ZX files together.

## Everyday commands

Edit → Keyboard shortcuts lets you change alternate bindings separately. For
example, changing Ctrl+R leaves F5 and the dedicated Reload key available.
Escape still cancels the active search or dialog and clears selections.

View → Pathbar buttons and View → Location entry switch between folder buttons and a text address. Select the active option again to hide the navigation toolbar. Ctrl+L, Alt+D, `/` or `~` brings it back while you enter a location. Enter or Escape hides it again. You can assign separate shortcuts to both options and to each main menu.

Type the start of a name in a local or mounted folder to select the first match. Explorer ignores case and accents. Up and Down move between matches, Backspace edits the text and Escape keeps the selection. Enter opens a match. The status bar shows the text until you finish or stop typing for five seconds.

Ctrl+H reveals dotfiles, regular backup files ending in `~` and names listed one per line in a local folder’s `.hidden` file. These rules also apply to recursive searches. Folders ending in `~` remain visible.

Ctrl+S selects matching names in the current view. Use `*` for any text and `?` for a single character. Brackets match literally. Each selection starts with Match case and Match diacritics off, independently of your search preferences.

Name sorting compares numbers by value, so `file2` comes before `file02` and `file10`. The default case-insensitive ordering groups Unicode spellings such as `Straße1` and `STRASSE2`. Enable Sort names case-sensitively in Preferences to distinguish letter case.

Ctrl+F searches recursively by default. Enable Match case or Match diacritics to narrow matches. For example, `cafe` finds `CAFÉ` with both controls off. Search supports `*`, `?` and bracket ranges such as `[a-c]`.

Drag a tab label onto another tab to reorder it or across the divider to transfer it to the other pane. The tab keeps its history and selection. Drag the divider to resize the panes. Double-click it or press Home while it has focus to make the panes equal again.

Open a server address such as `sftp://host/folder/` from the location bar or command line. Press Ctrl+D to save the folder. The Bookmarks menu can import GTK bookmarks with their labels. Omit passwords, queries and fragments from addresses.

Choose View → Side Pane or press Ctrl+E to show the folder tree. The tree follows your current folder under Home or File System. When Home is a separate folder, you can expand and collapse the two roots independently. Shortcut headings and bookmarks appear in Places. Right-click a folder or press Shift+F10 on a focused branch to create a subfolder, paste files, rename the folder or inspect its properties without switching tabs. Press Ctrl+B to return to Places. In Preferences → Display, choose separate icon sizes for Places and the folder tree. Each button cycles from 16 to 1,024 pixels. For large icons, widen the sidebar or hold Shift while scrolling to reach the labels. The desktop provider decodes theme artwork at up to 512 logical pixels. You can show or hide emblems independently in file views, Places and the folder tree. On desktops with theme icons, **Use symbolic icons in the sidebar** applies to Places, bookmarks, devices and the folder tree.

Right-click a local folder in Places or a local or server bookmark to paste files or create a subfolder there. Local shortcuts also offer Properties and, when available, Open Terminal here. Rename bookmark changes only the sidebar label.

Drop folders on the Places or Bookmarks heading to save them without moving them. Drag one bookmark onto another to reorder the list. Right-click the Places, Bookmarks, Devices or Network heading to choose which sidebar entries to show. The sidebar highlights the current bookmark. The Bookmarks menu lists saved folders by name or custom label after Add Bookmark, including hidden entries. Explorer remembers hidden drives by volume UUID when available. Devices without a stable identifier or address can be hidden for the current session.

Open `computer:///` from Go, the sidebar or the location bar to view file systems and mounted devices. Right-click Back or Forward to jump to an earlier location. Right-click a tab or bookmark for actions. Middle-click a folder or a local sidebar shortcut to open it in a new tab. Middle-click a tab to close it. Closing a background tab leaves the active folder and pane unchanged. Go → Previous tab and Go → Next tab cycle within the active pane. Linux uses desktop theme icons for the standard user folders and devices.

Choose Edit → Keyboard shortcuts to filter by command or key and assign shortcuts, including sort fields, sort direction, individual status-bar fields and menu actions without a default key. Focus a field and press F1–F35 with or without modifiers, Ctrl or Alt with a letter, Ctrl with a digit, or a supported navigation shortcut. Shift+F10 opens the context menu and Alt+1 through Alt+9 switch tabs. Delete clears the binding. Explorer checks for conflicts with other commands and custom actions. Search for a bookmark by its name or path to assign it a shortcut. The key follows the folder when you rename or reorder the bookmark. Removing the bookmark frees its key. Save applies your changes across restarts.

| Task | Default keys |
| --- | --- |
| Start an absolute path or a path from Home | `/` or `~` |
| Enter a location, go back or forward, go up | Ctrl+L, Alt+Left or Alt+Right, Alt+Up |
| Expand, enter or collapse a folder in Details view | Ctrl+2, then Right or Left |
| Show hidden files, refresh, search, cancel | Ctrl+H, F5, Ctrl+F, Escape |
| Create a folder, rename, preview, inspect properties | Ctrl+Shift+N, F2, Ctrl+P, Alt+Enter |
| Change permissions for the selection | Ctrl+Shift+E |
| Change the Linux group for the selection | Ctrl+Shift+G |
| Select all, unselect all, invert selection | Ctrl+A, Ctrl+Shift+A, Ctrl+Shift+I |
| Cut, copy, paste | Ctrl+X, Ctrl+C, Ctrl+V |
| Move to Trash, request permanent removal | Delete, Shift+Delete |
| Undo, redo | Ctrl+Z, Ctrl+Shift+Z |
| Open, cycle or close a tab | Ctrl+T, Ctrl+Tab or Ctrl+Page Up/Down, Ctrl+W |
| Close this window or all idle windows in the same desktop session | Ctrl+Q, Ctrl+Shift+W |
| Open selected folders in tabs or windows | Ctrl+Shift+P, Ctrl+Shift+O |
| Reopen closed tab, move tab left or right, jump to tab | Ctrl+Shift+T, Ctrl+Shift+Page Up/Down, Alt+1…9 |
| Open Terminal in the selected folder or current directory | F4 |
| Split the view, switch panes, open a window | F3, F6, Ctrl+N |
| Switch to Places or the folder tree | Ctrl+B, Ctrl+E |
| Zoom in, zoom out or restore normal size | Ctrl++, Ctrl+−, Ctrl+0 |
| Change view, toggle sidebar, focus menus, open Help | Ctrl+1/2/3, F9, F10, F1 |

In Preferences, **Default view** opens new windows in Icons, Details or Compact, or in the last active view. New tabs keep the layout of the tab you opened them from. When Explorer remembers settings for each folder, the default applies to folders without saved settings.

Compact List fills each column from top to bottom in local and mounted folders.
Use Up and Down to follow names in order, Left and Right to cross columns and
Page Up or Page Down to move within a column. The wheel scrolls horizontally.

Press F2 to rename a single item. Typing replaces the name and leaves the extension intact, including combinations such as `.tar.gz`. Ctrl+A selects the entire name. Dotted folder names are selected in full.

Select multiple items and press F2 to open Bulk Rename. Sort by name with A–Z or Z–A, or use the arrows to change numbering order. Clear list empties the preview and keeps the rename rule. In Add files, enter a name pattern such as `*.jpg` and choose Select matches to select across pages. The default `*` selects all eligible items in the folder. Exclude removes an item from the batch without changing the file. Drag local files from another window into the batch, or use Add copied files to include files from the clipboard. In Replace, enable Regular expression to use capture groups such as `$1` and `$2` in the replacement. In Pattern, preview a rename before applying it. Use `{n}` for the name without its last extension, `{e}` for the extension including its dot and `{#}` for the sequence number. `{N}` and `{l}` change the name to upper or lower case. Folder names stay whole.

Use View → Configure columns to show ownership IDs, access and change times, hard link counts and other details. In split view, Edit → Copy to other pane and Move to other pane leave the clipboard alone.

Hold Shift and use the arrows, Home, End or Page Up/Down to expand or shrink a
range. Hold Ctrl with an arrow key to move focus without changing the selection,
even if Shift is held. In Details, the next range starts at the previous anchor.
In Icons and Compact List, it starts at the new focus. Space toggles the focused item.

Each tab owns a paged directory or search cursor. Turn off Include subfolders
to search only the current directory. Explorer remembers this choice separately for local folders and mounted servers. You can also change both defaults in Preferences → Advanced. Explorer reads
one page per frame until the search finishes or you leave the results.
Closing a tab releases its cursor and watch. Linux
watches refresh a folder after changes. Use Refresh on hosts without watches.

The status bar counts visible immediate folders and files and totals visible file sizes. Links to folders count as folders. Select items to see only their details. Mounted folders and search results use the same settings. If a server omits a file size, Explorer leaves out the total. Right-click the status bar to choose selection details, original image dimensions, hidden counts, free space and the folder path. View → Reset folder view clears the active folder’s saved settings. The Go menu includes Desktop, Templates and Trash.

For a selected local folder, press Alt+F then N to choose a registered application. Enter still opens the folder in File Manager. For a local or mounted document, File shows its default application and lists the other registered handlers under Open With. File adjusts its width to the displayed names and shortcuts. Long labels shorten when space is limited. Right-click a single document to see its default application and up to three other registered handlers. Choose Open with another application for the full chooser. On a mounted server, use File → Send To → Download to save a local copy. Choose Open With → Set Default Application for a single document with a known filename type. Confirming changes the desktop association for both local and server files of that type. The selected application must support URIs.

Open Properties with Alt+Enter. For a selected local or mounted item, edit Name and press Enter or click Rename. Escape cancels the draft. Use Emblems and highlighting or Additional properties to work with the inspected local items. You can change local permissions and group, or choose a default application for a local or mounted file. For server documents, Explorer infers the type from the filename without downloading the contents. With nothing selected, Properties describes the current folder. Ctrl+Shift+E changes permissions for selected files or folders. Enter an octal mode or toggle individual permissions. When modes differ, a dash means the permission varies. Click it to grant the permission to all selected items, again to remove it, or a third time to preserve each original setting. Enter a common mode to enable recursive changes. For files, toggle execution while preserving individual read and write permissions. Correct folder permissions restores owner read and entry access and lets group members and others enter only when they can read. With only folders selected, opt into recursion and set a separate file mode. This includes hidden files, skips links and supports undo. Preferences → Advanced can preselect recursion for folders. In that case, enter an enclosed file mode for each operation or clear the option in the dialog. Removing read access can prevent undo on some hosts.

Properties measures folders recursively, including hidden contents. It counts each hard-link name and measures symbolic links without following them. **Size on disk** shows the space allocated to files and links when the filesystem or mounted server provides that information for the entire selection. Directory metadata is excluded. For a local folder, **Capacity** and **Usage** describe the volume that holds it. Sparse files can use less space than their logical size. Close the dialog to stop measuring.

For multiple selections in local and mounted folders, page through names and link targets. Server sizes are marked partial if any file size is unavailable. Items from different folders show their full paths. Selecting a folder and its children counts their contents once.

Right-click a local selection and choose Duplicate or Make link. Explorer numbers copies and links when a name is taken. Duplicating `project.v1` as a folder keeps the whole name and creates `project.v1 copy`. After Ctrl+S, Shift+F10 opens the menu on the matched selection.

Copy and move jobs transfer binary data in chunks. Choose Keep both to edit a conflicting name, Skip to omit that item, or Cancel to abandon the whole batch before it starts. A collision during transfer leaves the
existing destination in place. Cancelling stops the remaining work and
reports items already committed. Undo checks that the destination is still
the item recorded by the job. Open `trash:///` to see deletion dates. Use **Restore selected items** to recover a selection, or **Empty Trash** to remove everything after confirmation. In Trash, Delete and Shift+Delete both ask before permanently removing the selected items. Restore and Show selects recovered files in their original folder.
If the original folder is missing, Explorer asks before recreating it. Undo keeps any
recreated folder that now contains other files. Use Restore to Folder to choose
another existing local folder. If a name is
already taken, keep both with a different name, skip the item or cancel. For regular files,
Replace moves the previous version to Trash and supports undo. Permanent removal cannot be undone.

## Code map

`explorer.c` declares the window. `src/app.c` composes the screen,
`src/views.tsx` and `src/file-list.tsx` render it, and `explorer.css` handles
layout and appearance. `src/store.ts` coordinates file jobs and tab state.
`src/navigation.ts` manages split panes and window requests.

## License

BSD 3-Clause. See [LICENSE](LICENSE).

## Install Explorer and Terminal on Linux

Keep both repositories under `Projects/kryon`. From `Projects/ziran/ziran`, run

```sh
set -e
for name in explorer terminal; do
    app=../../kryon/$name
    (cd "$app" && ../../ziran/ziran/ziran install)
    mkdir -p "$app/build"
    source=$app/$name.tsx
    if [ "$name" = explorer ]; then source=$app/explorer.c; fi
    ./ziran build "$source" --target zx -o "$app/build/$name.zx"
    ./ziran build "$app/build/$name.zx" --target native \
        --sdk-from "$source" -o "$app/build/$name"
done
../../kryon/explorer/install-desktop
```

Pass `explorer` or `terminal` to `install-desktop` to update just that app.
The installer reads `[desktop].icon` from each app’s manifest. It uses GTK 3,
PyGObject and Pillow to install the themed window artwork and preserves existing
launcher arguments and actions. Outside a desktop session set `ZIRAN_ICON_THEME`
to the name of your installed GTK icon theme.

The installer updates the `explorer` and `terminal` commands in `~/.local/bin`
and their desktop entries. Explorer opens your home directory and makes the
local filesystem available. To restrict file browsing, set `ZX_NAMESPACE_ROOT`
when launching Explorer. Press F4 to open Terminal in the selected directory.
Local shells require a host with PTY and drawing support.

## Templates, search and preferences

In local or mounted folders, open File → Create Document and follow the submenus to a template, or select Empty File. Each folder is read when you open it. With the menu bar hidden, hover over File → Create Document in the Menu button’s popup and follow the cascading folders to a template. Use Left to return to the previous level. Explorer checks the selected template for changes before uploading it. Go → Templates offers to create the folder if it is missing. Preferences → Advanced controls the explanation and number of templates per page. File → Open With → Set Default Application asks for confirmation before changing the desktop association.

Use `*` and `?` in a recursive search for filename patterns such as `*.png`. Plain text finds names containing every word in any order. For example, `report march` finds `March-final-report.pdf` in local and mounted folders. Right-click a result to open its containing folder.

Edit → Preferences → Advanced lets you shrink toolbar icons and hide Delete permanently in file menus. Shift+Delete still prompts for confirmation. The action remains available inside Trash and on hosts without Trash.

On compatible X11 desktops, Preferences → Windows lets you use Explorer’s title bar and bottom-right resize handle. The system title bar remains the default. In Advanced you can disable the active folder icon in the window switcher. Sidebar emblems can be hidden independently from file emblems.

Edit → Preferences → Views controls saved folder views. Icons, Details and Compact remember their zoom levels independently. Ctrl+0 restores 64 px, 24 px and 16 px respectively. All three views use twelve sizes from 16 to 1,024 px. Ziran decodes artwork at up to 512 logical pixels. Drag the sidebar edge to change its width. You can stack split panes, keep new folder tabs in the background, and change the middle-click and scroll wheel actions. Turn off Remember window size to start each window at 960 × 640. Explorer keeps up to 128 folder settings and the last 20 closed tabs for reopening during this session.
Enable Reopen folder tabs and split panes to restore local folders, Trash, Recent, Computer and Network in the same namespace on startup. The session omits selections, search terms and server addresses. Explicit launch paths take precedence. New windows can start in split view unless a saved layout is restored. You can also keep the tab bar visible with a single tab. Disabling this setting clears the saved session.
Enable Show folder item counts in Details to count immediate children, including hidden items, in the Size column. Enable Count folder items on mounted servers separately for server folders. Only visible folders are scanned. Linked folders are skipped.

In Display, cycle Date format to Custom and enter a strftime pattern such as `%d %b %Y %H:%M:%S`. Explorer uses the portable C99 formatter in `ziran/lua/os` for this option. Names use the C locale.

Preferences → Windows lets you choose a folder name or full local path and whether to append the application name. In Display, Simple and Short use Today, Yesterday and weekday names for recent dates. Custom with relative dates uses your pattern for older or future dates. Long and ISO 8601 include seconds.

Preferences also lets you change the date order, switch between decimal and binary sizes, sort names by case and hide thumbnails, emblems or highlighting without deleting file marks. All three views support image thumbnails. In Preferences → Display, enable **Fetch thumbnails from mounted servers** to read visible images over the network. The same file-size limit applies. Explorer keeps up to 48 visible server thumbnails in memory across both panes. On Linux, right-click the status bar and choose **Image dimensions** to see the original size of a selected image. The setting starts off and works with local thumbnails hidden. For server images it uses the dimensions from a fetched thumbnail or preview. F12 shows the dimensions in the preview pane. Limit source files to 1, 4, 16 or 32 MiB in Preferences.
Close all windows applies to the same Linux executable, display and filesystem root. Other windows with transfers or unfinished edits stay open.

Right-click a folder tab and choose Detach tab to move its folder into a new window. The original tab closes only after the desktop accepts the launch. Open in new window keeps both tabs. You can also open mounted server folders and the Computer, Network, Recent and Trash views in separate windows.

## Test suite

From `kryon/explorer`, run `python3 tests/suite.py` for the full local suite.
It checks the source and installed types, checks ZX compatibility, builds one
portable image and packages it for Linux and web. It compares the web package’s
ZX bytes with the input image. Interactive browser testing is separate.

The runner discovers every `.cjs`, `.mjs` and `.sh` case in `tests/`. It runs
one case at a time by default, prints the failing output and continues through
independent checks. Use `--jobs 2` or `--jobs 3` for concurrent private displays
when resources permit. Builds, unit tests and embedded desktops stay serial.
Use `--reference` to compare behavior with the installed Thunar. This includes
reading the default shortcuts from a fresh Thunar profile and checking which
Explorer operations they invoke. Separate desktop tests exercise actual file
changes, clipboard selections and navigation on private displays.
A timeout, an unavailable prerequisite or a required build failure
makes the run fail. A failed build blocks dependent tests so a previous binary
cannot supply a passing result.

```sh
python3 tests/suite.py --list
python3 tests/suite.py --reference --jobs 2
python3 tests/suite.py --group unit
python3 tests/suite.py --group sftp --group webdav
python3 tests/suite.py name-sort-native.sh pattern-native.sh
```

Use the checkout and installed packages described above, Python 3.11+, Node
with TypeScript stripping, the Ziran web toolchain and GNU coreutils. Linux
checks use private X displays, D-Bus, xdotool, xclip, SQLite, ImageMagick and
Tesseract with English data. Reference comparisons use Thunar, Xfconf and the
en_US.UTF-8 locale. Desktop cases also exercise installed Thunarx plugins,
GVfs, a supplementary group and a current `../terminal/build/terminal`.
The WebDAV and SFTP fixtures use local shares with libphodav, PyGObject and
OpenSSH. Network namespace support is required. The embedded tests build the
tab fixture and run against a separately built Taiji desktop in a temporary
home. The unit tests exercise state transitions with deterministic providers.

## Devices, servers and custom actions

On Linux with `ZX_NAMESPACE_ROOT=/`, click an unmounted device to mount and open it. Mounted servers appear below Browse Network. Select a server to open its root. Use ⏏ to eject or unmount a device, or right-click its name for all available actions. The available commands depend on the device. Wait for unmount or eject to complete before disconnecting hardware.

Preferences → Advanced can automatically mount newly attached removable drives when Explorer owns the desktop file-manager service and GIO recommends mounting. This is off by default. Existing drives and manually unmounted volumes stay untouched. To use Xfce’s rules for cameras, discs, players, printers and other devices, choose **Manage new devices and media with Xfce** instead. Explorer then starts `thunar-volman` for each device that connects while it owns the desktop file-manager service. **Configure removable drives and media** opens the Xfce settings. Only one of the two options can be on.

Go → Browse Network opens `network:///`. Explorer discovers network locations in the background and cancels discovery when you leave. Select a listed server or share to browse or connect. Use F5 to refresh.

Go → Connect to Server opens the location bar. Enter an address such as `sftp://host/` or `smb://host/share` without a password. GIO uses the desktop authentication prompt. Cancel a pending connection from the status bar.

Switch mounted folders and their search results between Icons (Ctrl+1), Detailed list (Ctrl+2) and Compact list (Ctrl+3). Selection follows the file across views. Properties and date sorting use timestamps supplied by the server. Ctrl+F searches mounted servers by name using the same patterns and case settings as local search. Right-click a result and choose Open Item Location to select it in its folder. Stop search keeps partial results. Escape returns to the folder. Alt+Enter counts files and bytes inside mounted folders, including hidden items. Closing Properties stops the scan. A partial size means some folders or sizes are still outstanding or unavailable.

In a mounted folder, press Enter to open selected documents in their default applications and selected folders in new tabs. With a folder focused, Ctrl+Enter opens just the selected folders in tabs. Right-click a server folder and choose Paste into folder to transfer files without opening it.

Drag from empty space to select server items. Ctrl toggles, Shift adds and Escape restores the previous selection. Right-click empty space for folder commands. Middle-click a path button to open its folder in a tab or window. Drop files on a path button, server bookmark or mounted device to transfer them there. Drag between local and mounted folders in a window to copy, or hold Shift to move. Use Ctrl+C or Ctrl+X and Ctrl+V between server folders, or choose Edit → Copy to other pane. Cut and paste or Move to other pane also works between local storage and a server. Explorer compares the contents of each transferred file before removing its original. Cancelling a folder move can leave items in both locations. Moves between server folders require native server support. Delete asks to move items to server Trash when every selected item supports it. Recovery depends on the server. Otherwise Delete asks for confirmation before permanently removing the selection, including folder contents. Shift+Delete always requests permanent removal. Explorer can undo a move to server Trash only if GIO identifies the original item on the same mount and the server supports restoring it. Undo checks the entire trashed copy and leaves it alone if it changed or its original name is occupied. Permanent deletion cannot be undone.

On servers that expose Unix permissions, Properties and the Details columns show the permission bits and numeric owner and group IDs. Select files or folders and press Ctrl+Shift+E to change permissions when the server supports it. The same editor is available from Properties and the context menu. Select only folders and choose **Apply to contents including hidden files** to set separate modes for folders and enclosed files. Explorer skips symbolic links. Undo restores the original mode of each changed item, including hidden files. Removing access can prevent undo.

To paste into a folder without opening it, select that folder and choose Edit → Paste Into Folder.

Ctrl+Z undoes the most recent recorded operation across local and mounted folders. Ctrl+Shift+Z redoes it. The Edit menu and toolbar tooltips show the next action and item count. On supported servers this covers renames, permission changes, new folders, files and links, copies, uploads, downloads and moves between server folders or between a server and local storage. Undoing a download asks before permanently removing the local copies and works while disconnected. Redo requires access to the original server item. For a copy merge, Undo removes only the new files and subfolders. Redo copies those same additions individually. Existing folders and skipped items stay in place. When a move merges folders or replaces files, Undo restores the source names and any saved originals. It checks for new children and changed files before starting. If the move stops partway through, Undo covers the changes already recorded. If Undo or Redo stops partway through, correct the problem and repeat the shortcut to finish the remaining steps. Transfers out of local Trash lack server undo.

When a copy or move to, from or within a server replaces a regular file, Explorer can keep the previous contents in memory for Undo, including files replaced inside merged folders. Redo restores the copied bytes even if the source changes. Both operations check the destination and refuse to overwrite later edits. Download replacements work offline. Server replacements require access to the mount. The session keeps up to 128 versions, reserving the larger size of each pair, up to 32 MiB per file and 64 MiB total. Move history can hold up to 32,768 individual changes. Older versions expire first. Unreadable files, special permissions or missing server metadata can prevent recovery. This restores contents and ordinary permissions where available. It does not recreate hard links or all metadata. Choose Keep Both to retain both files on disk.

Explorer checks the recorded server revision and refuses to overwrite a name that someone else has taken. After resolving a name conflict, press the shortcut again to retry. Before removing a newly created copy, Explorer checks the names and contents of the entire copy against what it wrote. This can require reading the copy back from the server. Recursive permissions and removal during undo support up to 16,384 entries and 128 folder levels per selected root. Server changes are not atomic. Cancelling an operation or losing access can leave completed changes in place.

Explorer checks the selected server item again before renaming, deleting, moving to Trash, copying, moving or downloading it. If the item changed, refresh the folder with F5 and select it again. The check uses the metadata the server supplies and applies to each selected item, not every descendant. External clipboard or drop requests that supply only addresses have no original revision to check.

When a GVfs backend has no local FUSE path, Explorer lists folders, regular files and symbolic links directly. Open a server link to follow it inside the same mount. Ctrl+Shift+P opens a folder link in a new tab and Ctrl+Shift+O opens it in a new window. Middle-click uses your tab or window preference. These folder commands leave linked documents closed. Use Properties to inspect the link itself. Choose Make link or hold Ctrl+Shift while dragging to create a relative link on the same mount. Duplicate and server copies preserve the original link text, so a relative link can point to a different file in another folder. Explorer never follows server links for previews, copies or folder counts. Renaming or deleting a link acts on the link itself. In Details, click a heading to sort or right-click to configure columns. Narrow mounted panes show Name and, if enabled, Size. Dates unavailable from the server stay blank. Click a breadcrumb to return to an ancestor within the share. Mounted folders follow the same click and hover-selection preferences as local folders. Ctrl+H toggles hidden files and Ctrl+S selects by pattern. Middle-click a folder to open it in a new tab. Ctrl+Shift+P opens selected folders in tabs. Ctrl+O opens selected folders or sends documents to their default URI-capable applications. Choose Open with from the file menu or context menu for a different application. Use Ctrl+Shift+D to save a copy in Downloads. Copy local files or folders and press Ctrl+V in the mounted folder to upload them. Select remote files or folders and choose Download to save them in Downloads. Copies include hidden files and empty folders. Transfers between local and mounted folders stop at links. All transfers stop at special files and leave completed files in place after cancellation or an error. Use Ctrl+Shift+N to make a folder or Rename to change an item’s name. Uploads require server support for moving a staged file into place. For regular files, choose **Replace** to permanently replace the destination or **Keep both** to use a different name. When both items are folders, select **Merge folders** to combine them during a copy or move. For conflicts inside a merge, choose Skip, Keep both or Replace. Skipped items stay in their original folder during moves. Cancelling stops the remaining work and leaves completed copies in place. When merging folders on a server, Explorer checks each transferred file against its source before deleting the source. Explorer reads folders in pages of 512 entries.

Right-click an executable file on the full Linux desktop and choose Run as program. In Preferences → Advanced, you can also ask to run executable shell scripts when opening them. Confirm only programs you trust. Explorer rechecks the file revision and launches it from its parent folder. Choose Run in Terminal to keep the output visible when the program exits. This action excludes symbolic links. Opening a `.desktop` application launcher separately shows the GIO command for confirmation. Explorer rejects a changed launcher and leaves its permissions alone.

Opening a `.desktop` launcher from an application folder runs it directly. For any other launcher, Explorer shows the command first. Choose Run for a single launch or Trust and Run to skip the question until the file changes. Trusting a launcher also marks it executable. Explorer and Xfce applications such as Thunar share this approval. A launcher that links to a folder or server opens in the current tab.

Open with… lists installed applications. Expand **Use a custom command** to add a program that is missing from the list, and select **Use as default for this kind of file** to keep using it. Right-click an application you added to remove it.

With the Xfce launcher editor installed, press F2 on a local `.desktop` file and choose Rename launcher to edit its display name or Rename file to change its filename. Edit Launcher in the context menu opens the same editor directly.

Edit → Configure Custom Actions creates commands for File and the context menu. Filter by file type, semicolon-separated patterns and selection count. Enter a desktop theme icon name such as `folder` or `document-open` to display it beside a command. Use a submenu such as `Tools/Images` to group matching commands. Right and Left move into and out of submenus. The optional description appears when you hover over a command. Enable **Startup notification** for graphical applications that support desktop launch feedback. `%f`, `%d` and `%n` insert the first path, parent and filename. `%F`, `%D` and `%N` insert each value as a separate argument. Only commands with a plural substitution are available for multiple selections. `%%` inserts a percent sign. The executable receives the arguments directly, without shell interpretation.

Actions that accept folders also appear at the end of View → Configure toolbar. Their buttons run on the current folder, even when something inside it is selected. A button shows the action’s theme icon, or its name when it has none.

In the Shortcut field press an available function key or combination such as Ctrl+F7, Shift+F8, Alt+J or Ctrl+Shift+K. Press Delete to remove a binding. Shortcuts use the same filters as the context menu. With no selection they act on the current folder.

## Bulk rename

In mounted folders and server search results, select several items and press F2.
Use File → Additional Actions → Bulk Rename for a single item. Explorer checks for conflicts in the
listing and asks the server to rename each item without replacing existing files.
If a later rename fails, Ctrl+Z can undo the completed renames as a batch.
Start a separate batch for local files.

Select multiple files and press F2, or choose File → Additional Actions → Bulk Rename. Choose Number,
Case, Insert, Remove, Replace, Date or Pattern. You can target the name, extension or
full filename. Switching tools keeps your draft settings until the dialog closes.
Explorer remembers the last submitted tool without saving the text you entered.
Check each page of proposed changes before selecting Rename.
For local files, Explorer checks for collisions and verifies revisions before applying changes.
When numbering shifts, Explorer frees each name before reusing it. For a circular
swap, rename one item separately first.

In Remove, click **By character count** to switch to an end position measured
from the start or end. Positions begin at zero and the end position is excluded.
For example, start at 2 and end 3 characters from the end to keep the first two
and last three characters. Names where those parts overlap stay unchanged.

In Number, start with a digit or a letter. After `z`, the sequence continues
with `aa`, `ab` and so on. Text first and Text last replace the selected part
with your text and the counter. Prefix and Suffix preserve the original text.
Press Ctrl+O to add files. Mark rows and choose Exclude selected to leave
those files unchanged. Delete while focused on a row selector only removes
rows from the batch.

## Extensions and Send To

File lists matching installed extensions directly. With nothing selected they apply to the current folder. If opening Send To changes which extensions are available, reopen File before trying the command again. Right-click a file or folder for Extension actions and Additional properties.
Edit → Extension Settings shows installed preferences providers. File → Additional Actions → Rename
with Extension runs an installed renamer and previews the results in Explorer.
Linux uses the system Thunarx 3 library and installed plugins. They run with the
same permissions as Explorer. The host must expose the full filesystem.

File → Send To offers bookmarks, mounted devices, desktop links, folder shortcuts
and matching desktop handlers from the XDG `Thunar/sendto` directories. Open the submenu to see the available destinations for the selection. Choose a handler to send the selected files directly.

Use Tab to complete a path, then Up or Down to select a suggestion. In a mounted folder, type a relative name or server URL to complete it from previously read folders. Use `..` to go up within the mount and `~/` for local Home. Press Escape
to dismiss it. Right-click the toolbar or choose View → Configure toolbar to hide,
reorder or restore its buttons. The Menu button appears when the menubar is hidden. You can move it and hide the Location Bar independently. Optional buttons include New window, View switcher and all three zoom controls. Select a row and use Move Up or Move Down to change its position. Changes apply immediately. Default Order preserves visibility choices. Symbolic Icons switches toolbar artwork independently of the sidebar.
The Menu button opens File, Edit, View, Go, Bookmarks and Help. Use Up or Down to choose a menu, Right to enter it and Left to go back. Assign **Open application menu** a shortcut to reach all six menus with both bars hidden. F10 opens File directly. Press an underlined letter in a menu to run that command. For example, Alt+F then F creates a folder, Alt+G then P goes to the parent folder, and Alt+E then B selects files by pattern. The View switcher offers just Icons, Detailed List and Compact List.

After building `build/explorer`, run `sh tests/extensions-native.sh` on a Linux
host with Thunarx and the image properties provider. The action, location and
toolbar tests use the same executable and their own private displays.

View → Preview pane (F12) follows the active selection and remembers its visibility. Choose **Move to sidebar** to place it underneath Places or the folder tree, or **Move to right** for a separate pane. When the sidebar is hidden or the window is narrow, the preview uses a separate pane.
It reads up to 2,048 characters from recognized text files no larger than 64 KiB.
On mounted servers, F12 and Ctrl+P read UTF-8 text and images directly into memory.
Images are limited to 32 MiB and 32 megapixels. Changing selection cancels pending
reads. Use Ctrl+Shift+D to save a copy to Downloads.
Ctrl+O opens selected files with their handlers and folders in separate tabs.
Opening more than five items asks for confirmation.

Preferences also controls single-click opening and whether folders appear before
files. Those choices apply to searches and to both panes. For a batch transfer,
Skip all leaves conflicting items alone. Keep both for all picks unused names,
including numbered copies when several items share the same name.

On a full Linux desktop, Places → Recent or `recent:///` opens the desktop’s
recent local files. Successful opens update this list when desktop history is enabled. Choose Open Item Location in Recent, search results or expanded folders to reveal an item in its parent folder. In Recent, **Delete moves the original file to Trash** and Shift+Delete asks to delete it permanently. To clear only the history entry, choose **Remove from Recent** from File or the context menu. You can assign separate keys to Remove from Recent, Move to Trash and an alternate Cut command in Keyboard shortcuts.
File → Additional Actions → Emblems and highlighting applies colors and emblems to selected items.
Explorer stores these marks per namespace. Hard links with the same file ID
share marks.

Opening a symbolic link follows its target inside the configured namespace.
Properties shows the resolved path or the reason resolution failed. Renaming,
copying and deleting a link still operate on the link itself.

Use local `file:` addresses in the location bar or launch arguments. On a full Linux desktop, Bookmarks → Import GTK bookmarks adds local folders, server locations and labels from the GTK 3 bookmarks file. It preserves existing entries and skips addresses containing passwords.
On Linux, `--new-tab` sends local paths to a running Explorer window in the same session, display and filesystem root. Enable **Open new launches in tabs** in Preferences to do this by default. `--new-window` always opens a separate window. `--quit` or `-q` asks idle Explorer windows to close. Run `explorer --daemon` on its own to wait for desktop file-manager requests and `--new-tab` launches without an open window. Closing the window returns that process to waiting. Use `explorer --quit` to stop it. This requires a session bus and window visibility support.

Pass several absolute paths to open each folder in its own tab. `--select`
reveals items in their parent folders. `--bulk-rename` or `-B` opens the
renamer in argument order. Local files can come from several folders. For server addresses,
pass items from one mounted folder per batch. Explorer checks the entire list before
showing the preview and numbers duplicate arguments only once. Without arguments it opens a file picker. Use Add files to include more items across folders in selection order. Changes require
confirmation in the preview. With Remember window size enabled, windows launched with `-B` or `--bulk-rename` retain their own size and maximized state. Opening Bulk Rename with F2 keeps the current window settings.

When copying or moving folders, Merge folders combines their contents and asks about
conflicting children. Merge all folders repeats that choice for nested and sibling folders in this transfer. File replacements still need a separate choice. Compare sizes and modification dates before replacing. Moves send emptied source folders to Trash after their children move. Skipped files stay in place. Replace and Replace all files require distinct regular
files and a Trash service. Explorer checks revisions, stages incoming content
and keeps the previous file in Trash for undo. It leaves the destination intact
if a transfer is cancelled during staging.

## File operations

Edit → File operations shows the current server transfer, waiting copies and recent results. Additional downloads, uploads and server copies wait in order. Remove a waiting batch before it starts or cancel the active batch independently. Queued jobs read the source when they start. Moves and deletions require an idle server. Pause stops streamed copies at a file or buffer boundary. Resume continues the transfer. A final verification or rename already in progress can finish while the remaining items stay paused. The byte count includes nested files and resets for each selected item. Verification reads do not increase it. When an item fails in a batch, choose **Skip** to continue with the next item or **Cancel remaining** to stop. Skipping leaves existing destination files untouched. If the destination name already exists, edit the suggested name and choose **Keep both**. **Skip all** and **Keep both for all** apply only to name conflicts in this batch. Explorer tries up to 100 numbered names before asking again. **Replace all files** permanently replaces conflicting regular files. **Merge all folders** combines matching folders and asks about nested conflicts. Inside a merge, each “all” choice applies only within the current folder tree. These choices do not carry over to queued batches. Use **Duplicate** to copy a server item in its own folder.

In Preferences → Advanced, **Use intermediate files** defaults to Always. Server
transfers only writes local copies under their final names as they grow. Never
for new files also writes directly to and from servers, including between mounted
folders. Replacements always use an intermediate file. Direct transfers can expose
incomplete data to other apps. An abrupt exit or a failed server write can leave
an incomplete file behind.

Enable Verify local copies before saving in Edit → Preferences to read back regular files before committing local copies and cross-filesystem moves. This adds read time and can use filesystem caches. The comparison also applies to nested files. Moves that only rename an entry skip this check.

Enable **Verify copies to and from servers** separately for downloads, uploads and copies between mounted folders. Explorer reads both sides after copying, which adds network traffic. If verification fails, it reports the error and keeps both copies for inspection. Moves between local and mounted storage always verify files before removing the originals.

In Preferences → Advanced, choose **Parallel copies** to control when a second independent copy can start. The default runs one at a time. Independent copies permits two jobs even on external storage. Local files only excludes known removable and server mounts. Same local filesystem requires both jobs to use one filesystem. Idle local filesystems requires the two jobs to use separate filesystems. These modes compare filesystem identifiers, so partitions on one physical drive can count separately. Explorer splits its work between the two jobs. Moves, name conflicts and overlapping paths stay in the queue. Each job has separate pause and cancel controls under Edit → File operations. Undo follows completion order.

Pause or resume an operation from the status bar. Paste additional files while a job runs to queue them in order. Explorer records the source revisions and checks for destination conflicts as each batch starts. Edit → File operations lists waiting batches and recent results for this session. You can remove a waiting batch, cancel the active job or clear the list of results. Clearing results keeps the undo history.
On Linux X11, you can drag a file out of an archive manager or browser that saves directly into the folder you drop it on. An existing file with that name stays untouched. On mounted servers, the status bar and the Properties of a folder show free space when the server reports it. When Catfish is installed, **Search with Catfish** in the Search dialog opens it for the current folder.

On Linux X11, drag files onto a folder tab, a sidebar folder, a bookmark or a mounted device to copy there without changing tabs. Drop onto Trash to confirm the move. Hold Shift when dropping within the same window to move the files instead.
