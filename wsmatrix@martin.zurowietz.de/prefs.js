import Adw from 'gi://Adw';
import Gdk from 'gi://Gdk';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk';
import {ExtensionPreferences, gettext as _} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

const LISTEN_TIMEOUT_SECONDS = 10;

const BUTTON_NAMES = {
    2: 'Middle',
    3: 'Right',
    8: 'XButton 1 / Back',
    9: 'XButton 2 / Forward',
    10: 'XButton 3',
};

export default class Prefs extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        let settings = this.getSettings();
        // Avoid garbage collection before window close.
        window._settings = settings;

        const page = new Adw.PreferencesPage();

        let group = new Adw.PreferencesGroup({
            title: _('General Settings'),
        });
        page.add(group);

        group.add(this._createSpinRow('Number of columns', 'num-columns', {
            value: 2,
            lower: 1,
            upper: 36,
            step_increment: 1,
        }, settings));

        group.add(this._createSpinRow('Number of rows', 'num-rows', {
            value: 2,
            lower: 1,
            upper: 36,
            step_increment: 1,
        }, settings));

        group.add(this._createComboRow('Wraparound mode', 'wraparound-mode', [
            'None',
            'Next/Previous',
            'Rows/Columns',
            'Next/Previous Bordered',
        ], settings));

        group = new Adw.PreferencesGroup({
            title: _('Popup Settings'),
        });
        page.add(group);

        group.add(this._createSwitcherRow('Show popup', 'show-popup', settings));

        group.add(this._createSpinRow('Time to show the popup (ms)', 'popup-timeout', {
            value: 600,
            lower: 0,
            upper: 5000,
            step_increment: 10,
        }, settings));

        group.add(this._createSwitcherRow('Show workspace thumbnails in popup', 'show-thumbnails', settings));

        group.add(this._createSwitcherRow('Show workspace names in popup', 'show-workspace-names', settings));

        group.add(this._createSwitcherRow('Select workspaces with mouse hover in popup', 'enable-popup-workspace-hover', settings));

        group.add(this._createSpinRow('Scale of workspace switcher popup', 'scale', {
            value: 0.5,
            lower: 0.01,
            upper: 1.0,
            step_increment: 0.01,
            digits: 2,
        }, settings));

        group.add(this._createSwitcherRow('Show popup for all monitors', 'multi-monitor', settings));

        group = new Adw.PreferencesGroup({
            title: _('Overview Settings'),
        });
        page.add(group);

        group.add(this._createSwitcherRow('Show workspace grid in overview', 'show-overview-grid', settings));

        group = new Adw.PreferencesGroup({
            title: _('Switching Animation'),
        });
        page.add(group);

        group.add(this._createSpinRow('Separator thickness between workspaces (px)', 'separator-thickness', {
            value: 20,
            lower: 0,
            upper: 500,
            step_increment: 5,
        }, settings));

        group.add(this._createColorRow('Separator color', 'separator-color', settings));

        group = new Adw.PreferencesGroup({
            title: _('Mouse Navigation'),
            description: _('Hold a mouse button and move the pointer to slide the desktop across the workspace grid, like on a trackpad.'),
        });
        page.add(group);

        group.add(this._createMouseButtonRow(window, settings));

        group.add(this._createDistanceRow(window, 'Horizontal distance per workspace (px)',
            'pixels-per-cell-x', 'width', settings));

        group.add(this._createDistanceRow(window, 'Vertical distance per workspace (px)',
            'pixels-per-cell-y', 'height', settings));

        group.add(this._createSwitcherRow('Invert horizontal direction', 'invert-x', settings));

        group.add(this._createSwitcherRow('Invert vertical direction', 'invert-y', settings));

        group.add(this._createComboRow('Movement', 'drag-axis-mode', [
            'Free (diagonal)',
            'Locked to first direction',
            'Dominant direction only',
        ], settings));

        group.add(this._createSwitcherRow('Show popup while holding the button', 'show-switcher-on-drag', settings));

        group.add(this._createSwitcherRow('Tap the button to open or close the popup', 'toggle-switcher-on-tap', settings));

        group.add(this._createSwitcherRow('Forward clicks without movement to the window', 'pass-through-click', settings));

        window.add(page);
    }

    // The default (stored as 0) is half of the size of the monitor.
    _createDistanceRow(window, title, settingsKey, dimension, settings) {
        const row = new Adw.SpinRow({
            title: _(title),
            adjustment: new Gtk.Adjustment({lower: 20, upper: 10000, step_increment: 10}),
        });
        const resetButton = new Gtk.Button({
            icon_name: 'edit-undo-symbolic',
            tooltip_text: _('Reset to half of the monitor size'),
            valign: Gtk.Align.CENTER,
            css_classes: ['flat'],
        });
        resetButton.connect('clicked', () => settings.reset(settingsKey));
        row.add_suffix(resetButton);

        let monitor = window.get_display().get_monitors().get_item(0);
        let updating = false;
        const getDefault = () => Math.round(monitor.get_geometry()[dimension] / 2);

        const update = () => {
            const value = settings.get_int(settingsKey);
            updating = true;
            row.value = value || getDefault();
            updating = false;
            // Keep its space while hidden, so it doesn't appear under the pointer on the + button.
            const changed = value !== 0 && value !== getDefault();
            resetButton.opacity = changed ? 1 : 0;
            resetButton.sensitive = changed;
        };

        row.connect('notify::value', () => {
            if (!updating)
                settings.set_int(settingsKey, row.value === getDefault() ? 0 : row.value);
        });
        settings.connect(`changed::${settingsKey}`, update);
        // Show the default for the monitor of this window.
        window.connect('realize', () => {
            window.get_surface().connect('enter-monitor', (_surface, entered) => {
                monitor = entered;
                update();
            });
        });
        update();

        return row;
    }

    // A row that shows the current button and can listen for a new one.
    _createMouseButtonRow(window, settings) {
        const row = new Adw.ActionRow({title: _('Mouse button')});
        const listenButton = new Gtk.ToggleButton({valign: Gtk.Align.CENTER});
        row.add_suffix(listenButton);
        let timeoutId = 0;

        const update = () => {
            const button = settings.get_int('mouse-button');
            const name = BUTTON_NAMES[button];
            row.subtitle = listenButton.active
                ? _('Press the button now, with the pointer in this window')
                : name ? `${button} (${_(name)})` : `${button}`;
            listenButton.label = listenButton.active ? _('Cancel') : _('Change…');
        };

        listenButton.connect('toggled', () => {
            if (timeoutId) {
                GLib.source_remove(timeoutId);
                timeoutId = 0;
            }

            // Tell the shell to not intercept the current button in the meantime.
            settings.set_int64('mouse-button-listen-until',
                listenButton.active ? Date.now() + LISTEN_TIMEOUT_SECONDS * 1000 : 0);

            if (listenButton.active) {
                timeoutId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, LISTEN_TIMEOUT_SECONDS, () => {
                    timeoutId = 0;
                    listenButton.active = false;
                    return GLib.SOURCE_REMOVE;
                });
            }

            update();
        });

        // GTK uses the same button numbers as Clutter. Note that GTK ignores the first left
        // click after a press of button 10 or higher. This happens in any GTK window.
        const controller = new Gtk.EventControllerLegacy({
            propagation_phase: Gtk.PropagationPhase.CAPTURE,
        });
        controller.connect('event', (_controller, event) => {
            if (!listenButton.active || event.get_event_type() !== Gdk.EventType.BUTTON_PRESS)
                return Gdk.EVENT_PROPAGATE;

            const button = event.get_button();
            // The left button is needed to use the desktop (and the cancel button).
            if (button === Gdk.BUTTON_PRIMARY)
                return Gdk.EVENT_PROPAGATE;

            settings.set_int('mouse-button', button);
            listenButton.active = false;
            return Gdk.EVENT_STOP;
        });
        window.add_controller(controller);

        settings.connect('changed::mouse-button', update);
        window.connect('close-request', () => {
            listenButton.active = false;
            return false;
        });
        update();

        return row;
    }

    _createSpinRow(title, settingsKey, options, settings) {
        let digits = options.digits ?? 0;
        delete options.digits;
        const row = new Adw.SpinRow({
            title: _(title),
            // subtitle: _('Whether to show the panel indicator'),
            adjustment: new Gtk.Adjustment(options),
            digits: digits,
        });
        settings.bind(settingsKey, row, 'value', Gio.SettingsBindFlags.DEFAULT);

        return row;
    }

    _createComboRow(title, settingsKey, strings, settings) {
        const row = new Adw.ComboRow({
            title: _(title),
        });
        row.set_model(new Gtk.StringList({strings}));
        row.selected = settings.get_enum(settingsKey);
        row.connect('notify::selected', (row) => {
            settings.set_enum(settingsKey, row.selected);
        });

        return row;
    }

    _createColorRow(title, settingsKey, settings) {
        const row = new Adw.ActionRow({title: _(title)});
        const rgba = new Gdk.RGBA();
        rgba.parse(settings.get_string(settingsKey));
        const button = new Gtk.ColorDialogButton({
            // A transparent separator would show the windows behind it.
            dialog: new Gtk.ColorDialog({with_alpha: false}),
            rgba,
            valign: Gtk.Align.CENTER,
        });
        button.connect('notify::rgba', () => {
            const {red, green, blue} = button.rgba;
            const hex = [red, green, blue].map(c => Math.round(c * 255).toString(16).padStart(2, '0'));
            settings.set_string(settingsKey, `#${hex.join('')}`);
        });
        row.add_suffix(button);
        row.activatable_widget = button;

        return row;
    }

    _createSwitcherRow(title, settingsKey, settings) {
        const row = new Adw.SwitchRow({
            title: _(title),
        });
        settings.bind(settingsKey, row, 'active', Gio.SettingsBindFlags.DEFAULT);

        return row;
    }
}
