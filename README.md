# Workspace Matrix

[FORK DESCRIPTION]
*About this fork:* This is completely vibe coded and to be honest the minimum required effort to achieve:
* 1:1 mouse gesture workspace switching like Mac-OS, by holding a button and moving mouse.
* Move smoothly between workspaces in any direction.
* Configurable workspace pixel movement and direction.
* Configurable separators between each workspace.

I don't really agree with publishing completely vibecoded stuff, but it worked for me, and I figured if someone wants to do something similar they shouldn't waste tokens on it.

[ORIGINAL DESCRIPTION]

GNOME shell extension to arrange workspaces in a two dimensional grid with workspace thumbnails.

<p align="center">
   <img src="preview.png" alt="Preview">
</p>
<p align="center">
   <sup>Theme: <a href="https://github.com/mzur/Numix-Complement">Numix-Complement</a></sup>
</p>

This is a clone of the [Workspace Grid](https://github.com/zakkak/workspace-grid) extension. I was not able to wrap my head around Workspace Grid so I started to implement my own extension to get the features I wanted.

## Features

- Configurable number of rows and columns of the workspace grid.
- Workspace thumbnails with live previews of the workspaces (optional).
- Configurable scale of the workspace thumbnails.
- Configurable timeout of the workspace switcher popup.
- Three wraparound modes for navigating workspaces (optional).
- Workspace labels in the workspace switcher popup (optional).
- Workspace overview on <kbd>Super</kbd>+<kbd>W</kbd>.
- Workspace switcher popup on all monitors (optional).
- Workspace grid in the activity overview (optional).
- Hold a mouse button and move the pointer to navigate the grid ([details](#mouse-navigation)).

## Installation

The easiest way to install this extension is via the [GNOME Shell Extensions](https://extensions.gnome.org/extension/1485/workspace-matrix/) website. Alternative installation methods are noted below.

[<img src="https://raw.githubusercontent.com/andyholmes/gnome-shell-extensions-badge/master/get-it-on-ego.svg?sanitize=true" height="100">](https://extensions.gnome.org/extension/1485/workspace-matrix/)

### GNOME Shell Extensions Website Method

1. Visit the [GNOME Shell Extensions](https://extensions.gnome.org/extension/1485/workspace-matrix/) website. Follow the instructions to install the [GNOME native host connector/messaging application](https://wiki.gnome.org/Projects/GnomeShellIntegrationForChrome/Installation) and browser extension.
2. To install Workspace Matrix, click to toggle the "Off" icon on the [extension page](https://extensions.gnome.org/extension/1485/workspace-matrix/). A red "ERROR" icon can safely be [ignored](https://github.com/mzur/gnome-shell-wsmatrix/issues/52). This issue is resolved after a [restart](#how-do-i-restart-gnome-shell) of GNOME Shell.
3. [Restart](#how-do-i-restart-gnome-shell) GNOME Shell.

To configure the extension, return to the [extension page](https://extensions.gnome.org/extension/1485/workspace-matrix/) page and click the blue "tool" icon.

### Manual Linux Method

1. Download the ZIP file of the [latest release](https://github.com/mzur/gnome-shell-wsmatrix/releases) and extract it to `~/.local/share/gnome-shell/extensions/wsmatrix@martin.zurowietz.de` 
2. [Restart](#how-do-i-restart-gnome-shell) GNOME Shell.
3. Run `gnome-extensions enable wsmatrix@martin.zurowietz.de` in the terminal.
4. [Restart](#how-do-i-restart-gnome-shell) GNOME Shell a second time.

### Arch Linux Method

On Arch Linux, use [this AUR](https://aur.archlinux.org/packages/gnome-shell-extension-workspace-matrix):
   ```
   git clone https://aur.archlinux.org/gnome-shell-extension-workspace-matrix.git
   cd gnome-shell-extension-workspace-matrix
   makepkg -sri
   ```

### Nix/NixOS Method

This extension is already on [Nix packages](https://search.nixos.org/packages?channel=23.05&show=gnomeExtensions.workspace-matrix&from=0&size=50&buckets=%7B%22package_attr_set%22%3A%5B%22gnomeExtensions%22%5D%2C%22package_license_set%22%3A%5B%5D%2C%22package_maintainers_set%22%3A%5B%5D%2C%22package_platforms%22%3A%5B%5D%7D&sort=relevance&type=packages&query=matrix), so it should be as simple as installing it with:
```
nix-env -iA nixos.gnomeExtensions.workspace-matrix
```
or this for nix (not NixOS) users:
```
nix-env -iA nixpkgs.gnomeExtensions.workspace-matrix
```

## Mouse navigation

Hold the configured mouse button (default: 10, i.e. "XButton 3") and move the pointer. The desktop slides along with the pointer in both directions, like with a trackpad gesture. When you release the button, it snaps to the closest workspace. A quick flick continues to the next workspace. Press the button again to catch the desktop while it still moves. The wraparound mode applies as usual.

Tap the button without moving to open the popup and keep it open. Click a workspace to switch to it. Tap again, click elsewhere or press <kbd>Esc</kbd> to close the popup.

To change the button, open the preferences, click "Change…" next to "Mouse button" and press the new button.

| Key | Default | Description |
| --- | --- | --- |
| `mouse-button` | `10` | Button number (see [below](#which-number-does-my-mouse-button-have)) |
| `pixels-per-cell-x`, `pixels-per-cell-y` | `0` | Pointer travel per column/row. `0` is half of the width/height of the monitor. |
| `invert-x`, `invert-y` | `false` | Invert the direction |
| `drag-axis-mode` | `free` | `free` (diagonal), `locked` (keeps the first direction) or `dominant` (one direction at a time) |
| `show-switcher-on-drag` | `true` | Show the popup while the button is held |
| `toggle-switcher-on-tap` | `true` | Open or close the popup with a tap (shorter than 300 ms). The tap is not forwarded to the window. |
| `pass-through-click` | `true` | Forward a click without movement to the window. It arrives when the button is released. With `toggle-switcher-on-tap`, this only applies to clicks longer than a tap. |

The gap between moving workspaces can be changed with `separator-thickness` (default `20`) and `separator-color` (default `#000000`). This also applies to switching with the keyboard. The popup shows the same gap at the scale of the thumbnails.

The accent-colored frame in the popup shows which part of the grid is currently visible. The workspace with the subtle white highlight is the one where the desktop would snap to.

The workspace becomes active once it is centered. Until then, you see live copies of the windows.

### Which number does my mouse button have?

Run `sudo libinput debug-events` and press the button. GNOME Shell uses the evdev code minus 267 for the extra buttons:

| evdev | Button number | Common name |
| --- | --- | --- |
| `BTN_SIDE` (275) | 8 | XButton 1 / Back |
| `BTN_EXTRA` (276) | 9 | XButton 2 / Forward |
| `BTN_FORWARD` (277) | 10 | XButton 3 |
| `BTN_BACK` (278) | 11 | |
| `BTN_TASK` (279) | 12 | |

If nothing is printed or a `KEYBOARD_KEY` event is shown, the mouse handles the button itself (e.g. to switch the DPI) or sends a key. Assign a regular mouse button to it first, e.g. with [Piper](https://github.com/libratbag/piper).

### Test checklist

1. Run `gjs -m tests/gridPan.test.js` for the drag arithmetic.
2. Run `journalctl -f /usr/bin/gnome-shell` and keep it open. There should be no new errors in the following steps.
3. [Restart](#how-do-i-restart-gnome-shell) GNOME Shell to load changed code. Disabling and enabling the extension is not enough.
4. Hold the button above a window, the desktop and the panel, and drag. The desktop follows the pointer smoothly. The popup shows immediately, stays visible and disappears after the configured time once you release the button.
5. Drag from a screen edge outwards. The pointer continues from the center of the monitor and returns to where it was on release.
6. Tap the button without moving. The popup opens and stays. Tap again and it closes. Disable `toggle-switcher-on-tap` and click: the application receives the click if `pass-through-click` is enabled.
7. Lock the screen and unlock it, then repeat step 4.
8. Hold the button and run `gnome-extensions disable wsmatrix@martin.zurowietz.de` from the keyboard (or with `sleep 3 &&` in front). The popup must disappear, and mouse and keyboard must work normally. The button must reach applications again.
9. To check for leftovers, press <kbd>Alt</kbd>+<kbd>F2</kbd>, enter `lg` and evaluate the following while the extension is disabled. The results should be `0`, `false` and `undefined`.
   ```
   Main.modalCount
   global.stage.is_grabbed
   Main.uiGroup.get_children().find(a => a.name === 'wsmatrixMouseDrag')
   ```

## Known Issues / FAQ

### How do I restart GNOME Shell?

- If you are running the newer [Wayland](https://wayland.freedesktop.org/) system, log out and log back in.

- If you are running the X.org/X window system, press <kbd>Alt</kbd>+<kbd>F2</kbd>, type <kbd>r</kbd> in the "Run a command" prompt and press <kbd>Enter</kbd>.

### My windows jump between workspaces after the machine was locked or suspended

Disable the extension, set workspaces to "static" in GNOME Tweaks and then enable this extension again. ([#29](https://github.com/mzur/gnome-shell-wsmatrix/issues/29))

### How do I change the keyboard shortcuts?

Take a look at the [wiki](https://github.com/mzur/gnome-shell-wsmatrix/wiki/Custom-keyboard-shortcuts) for the available shortcuts of this extension and how to change them.

### How do I change the workspace labels?

Take a look at the [wiki](https://github.com/mzur/gnome-shell-wsmatrix/wiki/Assigning-custom-labels-to-workspaces) for a how-to.

### How do I manually open the Workspace Matrix preferences window?

Go to the terminal and run `gnome-extensions prefs wsmatrix@martin.zurowietz.de` and the preferences pop-up should appear. Closing this pop-up will save any changes.


## Contributing

Pull requests for issues that are marked as "bug" or "help wanted" are always welcome. If you want to implement any other new feature, please open an issue about this first. See the next section on how to get started with development.

If you want to report a bug, please attach the output of the command `journalctl /usr/bin/gnome-shell`.

## Developing

You can develop this extension "live" while it is installed in GNOME on your system:

1. Uninstall this extension if it is already installed. You can do this via the [GNOME Shell Extensions](https://extensions.gnome.org/extension/1485/workspace-matrix/) website.
2. Fork this repository and clone your fork somewhere, e.g. to `~/code/gnome-shell-wsmatrix`.
3. (optional) If testing a pull request, you may checkout the branch of the pull request using the [`gh`](https://github.com/cli/cli) utility command e.g.:
   ```
   gh pr checkout https://github.com/mzur/gnome-shell-wsmatrix/pull/152
   ```
4. Create a symlink from the repository to the GNOME extensions directory, e.g.:
   ```
   ln -s ~/code/gnome-shell-wsmatrix/wsmatrix@martin.zurowietz.de ~/.local/share/gnome-shell/extensions/wsmatrix@martin.zurowietz.de
   ```
5. Restart GNOME by pressing <kbd>Alt</kbd>+<kbd>F2</kbd> and running the command `r` (X.org) or log out and back in (Wayland). Do this whenever you want to apply and test a change of the code.

To install a copy instead of a symlink, run `make install` and log out and back in. Don't copy files over an installed version with `cp`, because this can crash the running GNOME Shell.

If you change something in the gschema XML file, run `make` to recompile it. The `make` command also builds the ZIP file that can be used for new releases of this extension.
