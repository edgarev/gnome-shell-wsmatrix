import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Shell from 'gi://Shell';
import St from 'gi://St';
import WorkspaceScrubber from './workspaceScrubber.js';
import {GridPan} from './gridPan.js';

// How long to wait for the events of a replayed click before giving up on them.
const REPLAY_TIMEOUT_MS = 250;

// A button that is released sooner than this, without movement, was tapped and not held.
const TAP_TIMEOUT_MS = 300;

const ANY_PRIMARY_BUTTON_MASK =
    Clutter.ModifierType.BUTTON1_MASK |
    Clutter.ModifierType.BUTTON2_MASK |
    Clutter.ModifierType.BUTTON3_MASK;

/**
 * Navigates the workspace grid while a mouse button is held.
 *
 * How the button is intercepted: Mutter sends button events above a Wayland window
 * directly to the client. Neither 'captured-event' of the stage nor Clutter.Event.add_filter()
 * ever see them. But for each input event Mutter first resets the idle time, which
 * synchronously runs the (one-shot) "user active" watches of the core idle monitor, and
 * only then decides if the event is sent to the client. So we use such a watch to look at
 * the current event and, if it is a press of our button, take a modal grab. The press and
 * everything that follows then goes to the shell and not to the client.
 *
 * The movement itself is done by GridPan (arithmetic) and WorkspaceScrubber (display).
 */
export default class MouseDragNavigator {
    /**
     * @param {Gio.Settings} settings
     * @param {WorkspaceManagerOverride} workspaces - does the actual navigation
     */
    constructor(settings, workspaces) {
        this._settings = settings;
        this._workspaces = workspaces;
        this._scrubber = new WorkspaceScrubber(workspaces);
        this._watchId = 0;
        this._drag = null;
        this._replayDeadline = 0;
    }

    enable() {
        this._idleMonitor = global.backend.get_core_idle_monitor();
        this._seat = global.stage.get_context().get_backend().get_default_seat();
        // Receives (and thereby swallows) all input during a drag.
        this._grabActor = new Clutter.Actor({name: 'wsmatrixMouseDrag', reactive: true});
        Main.uiGroup.add_child(this._grabActor);
        this._addWatch();
    }

    disable() {
        if (this._watchId) {
            this._idleMonitor.remove_watch(this._watchId);
            this._watchId = 0;
        }

        this._endDrag();
        this._scrubber.finish();
        this._workspaces.hideDragPopup(true);
        this._grabActor.destroy();
        this._grabActor = null;
        this._virtualPointer?.run_dispose();
        this._virtualPointer = null;
        this._idleMonitor = null;
        this._seat = null;
    }

    _addWatch() {
        this._watchId = this._idleMonitor.add_user_active_watch(() => {
            // The watch is removed when it fires. Add the next one first, so an error
            // below can't stop us from seeing the button release.
            this._addWatch();

            const event = Clutter.get_current_event();
            if (event)
                this._handleEvent(event);
        });
    }

    _handleEvent(event) {
        switch (event.type()) {
        case Clutter.EventType.MOTION:
            if (this._drag && !this._drag.releaseId)
                this._onMotion(...event.get_coords(), event.get_time());
            break;
        case Clutter.EventType.BUTTON_PRESS:
            if (event.get_button() === this._settings.get_int('mouse-button') && !this._isReplay())
                this._onPress(event);
            break;
        case Clutter.EventType.BUTTON_RELEASE:
            if (this._drag?.button === event.get_button())
                this._onRelease(event.get_time());
            else if (event.get_button() === this._settings.get_int('mouse-button'))
                this._replayDeadline = 0;
            break;
        }
    }

    _onPress(event) {
        // The release of a previous drag got lost.
        if (this._drag)
            this._endDrag();

        // The preferences window is waiting for a button press.
        if (Date.now() < this._settings.get_int64('mouse-button-listen-until'))
            return;

        // Don't interfere with window moves, drag and drop or text selection.
        if (global.display.is_grabbed() || event.get_state() & ANY_PRIMARY_BUTTON_MASK)
            return;

        if (global.workspace_manager.n_workspaces <= 1 || !Main.sessionMode.hasWorkspaces)
            return;

        const wasToggled = this._workspaces.isPopupToggled();
        // A popup that is still open holds a modal grab of its own.
        this._workspaces.hideDragPopup(true);

        // Stay out of the way of the overview, menus, dialogs and the lock screen.
        if (Main.actionMode !== Shell.ActionMode.NORMAL)
            return;

        this._beginDrag(event, wasToggled);
    }

    _beginDrag(event, wasToggled) {
        const [x, y] = event.get_coords();
        const settings = this._settings;
        const [cellX, cellY] = this._getCellSize(this._getMonitorAt(x, y) ?? Main.layoutManager.primaryMonitor);
        const grab = Main.pushModal(this._grabActor, {actionMode: Main.actionMode});

        this._drag = {
            button: event.get_button(),
            pressTime: event.get_time(),
            wasToggled,
            startX: x,
            startY: y,
            lastX: x,
            lastY: y,
            pendingWarp: null,
            warped: false,
            releaseId: 0,
            showPopup: settings.get_boolean('show-switcher-on-drag'),
            grab,
            // Something else (e.g. a system dialog) took over the input.
            revokedId: grab.connect('notify::revoked', () => {
                if (grab.revoked) {
                    this._endDrag();
                    this._scrubber.finish();
                    this._workspaces.hideDragPopup(true);
                }
            }),
            pan: new GridPan({
                hasCell: (cellX, cellY) => this._scrubber.getWorkspace(cellX, cellY) !== null,
                cellX,
                cellY,
                invertX: settings.get_boolean('invert-x'),
                invertY: settings.get_boolean('invert-y'),
                axisMode: settings.get_enum('drag-axis-mode'),
                threshold: St.Settings.get().drag_threshold,
            }),
        };

        // The desktop still moves from the previous drag. Catch it.
        if (this._scrubber.active) {
            this._scrubber.hold();
            this._drag.pan.resume(...this._scrubber.position);
        }

        if (this._drag.showPopup)
            this._workspaces.showDragPopup();
    }

    _getMonitorAt(x, y) {
        return Main.layoutManager.monitors.find(m =>
            x >= m.x && x < m.x + m.width && y >= m.y && y < m.y + m.height);
    }

    // Pointer travel per column and row. 0 in the settings is half of the monitor.
    _getCellSize(monitor) {
        // The settings are in logical pixels, like the monitor size in the preferences.
        const scale = St.ThemeContext.get_for_stage(global.stage).scale_factor;
        const x = this._settings.get_int('pixels-per-cell-x') * scale;
        const y = this._settings.get_int('pixels-per-cell-y') * scale;

        return [x || monitor.width / 2, y || monitor.height / 2];
    }

    _onMotion(x, y, time) {
        const drag = this._drag;

        // Motion that was already queued when we moved the pointer still has the old
        // position. The pointer was moved once an event is closer to the new position.
        if (drag.pendingWarp) {
            const [warpX, warpY] = drag.pendingWarp;
            if (Math.hypot(x - warpX, y - warpY) < Math.hypot(x - drag.lastX, y - drag.lastY)) {
                drag.lastX = warpX;
                drag.lastY = warpY;
                drag.pendingWarp = null;
            }
        }

        const dx = x - drag.lastX;
        const dy = y - drag.lastY;
        drag.lastX = x;
        drag.lastY = y;

        drag.pan.move(dx, dy, time);
        if (drag.pan.dragging) {
            this._scrubber.begin();
            this._scrubber.moveTo(drag.pan.x, drag.pan.y);
            this._updatePopup(Math.round(drag.pan.x), Math.round(drag.pan.y));
        }

        if (!drag.pendingWarp)
            this._keepOffScreenEdge(x, y);
    }

    // The pointer stops at the screen edge, so there would be no more travel to follow.
    // Continue from the center of the monitor in this case.
    _keepOffScreenEdge(x, y) {
        const monitor = this._getMonitorAt(x, y);
        if (!monitor)
            return;

        const isOuterEdge = direction =>
            global.display.get_monitor_neighbor_index(monitor.index, direction) === -1;

        let warpX = x;
        let warpY = y;

        if ((x < monitor.x + 1 && isOuterEdge(Meta.DisplayDirection.LEFT)) ||
            (x >= monitor.x + monitor.width - 1 && isOuterEdge(Meta.DisplayDirection.RIGHT)))
            warpX = monitor.x + Math.floor(monitor.width / 2);

        if ((y < monitor.y + 1 && isOuterEdge(Meta.DisplayDirection.UP)) ||
            (y >= monitor.y + monitor.height - 1 && isOuterEdge(Meta.DisplayDirection.DOWN)))
            warpY = monitor.y + Math.floor(monitor.height / 2);

        if (warpX === x && warpY === y)
            return;

        this._drag.pendingWarp = [Math.round(warpX), Math.round(warpY)];
        this._drag.warped = true;
        this._seat.warp_pointer(...this._drag.pendingWarp);
    }

    _onRelease(time) {
        this._drag.releaseTime = time;
        // Mutter has yet to deliver this event. Keep the grab until then, or the client
        // would receive a release without a press.
        this._drag.releaseId ||= GLib.idle_add(GLib.PRIORITY_HIGH, () => {
            this._drag.releaseId = 0;
            this._finishDrag();
            return GLib.SOURCE_REMOVE;
        });
    }

    _finishDrag() {
        const {button, pan, pressTime, releaseTime, wasToggled} = this._drag;

        if (pan.dragging) {
            const {x, y, duration} = pan.settle(releaseTime);
            this._updatePopup(x, y);
            this._endDrag();
            this._workspaces.hideDragPopup(false);
            this._scrubber.settle(x, y, duration);
            return;
        }

        this._endDrag();
        if (this._settings.get_boolean('toggle-switcher-on-tap') && releaseTime - pressTime < TAP_TIMEOUT_MS) {
            this._workspaces.hideDragPopup(true);
            if (!wasToggled)
                this._workspaces.showToggledPopup();
        } else if (this._settings.get_boolean('pass-through-click')) {
            this._workspaces.hideDragPopup(true);
            this._replayClick(button);
        } else {
            this._workspaces.hideDragPopup(false);
        }
    }

    // Mark the workspace that would be activated now.
    _updatePopup(x, y) {
        const workspace = this._scrubber.getWorkspace(x, y);
        if (!this._drag.showPopup || !workspace || workspace === this._drag.nearest)
            return;

        this._drag.nearest = workspace;
        this._workspaces.showDragPopup();
        this._workspaces.highlightInPopup(workspace.index());
    }

    // Safe to call at any time. Leaves the popup alone.
    _endDrag() {
        if (!this._drag)
            return;

        const {grab, revokedId, releaseId, warped, startX, startY} = this._drag;
        this._drag = null;
        if (releaseId)
            GLib.source_remove(releaseId);
        grab.disconnect(revokedId);
        Main.popModal(grab);

        if (warped)
            this._seat.warp_pointer(Math.round(startX), Math.round(startY));
    }

    // The client never saw the press, so send it a complete click.
    _replayClick(button) {
        this._virtualPointer ??= this._seat.create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
        this._replayDeadline = GLib.get_monotonic_time() + REPLAY_TIMEOUT_MS * 1000;
        const time = GLib.get_monotonic_time();
        this._virtualPointer.notify_button(time, button, Clutter.ButtonState.PRESSED);
        this._virtualPointer.notify_button(time, button, Clutter.ButtonState.RELEASED);
    }

    _isReplay() {
        return GLib.get_monotonic_time() < this._replayDeadline;
    }
}
