import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';
import {MonitorConstraint} from 'resource:///org/gnome/shell/ui/layout.js';
import {WorkspaceGroup} from 'resource:///org/gnome/shell/ui/workspaceAnimation.js';

// Shows the workspaces of one monitor around a continuous position on the grid.
const MonitorView = GObject.registerClass(
class MonitorView extends St.Widget {
    _init(monitor, getWorkspace, separator) {
        super._init({
            clip_to_allocation: true,
            style_class: 'workspace-animation',
            style: separator.style,
        });
        this.add_constraint(new MonitorConstraint({index: monitor.index}));

        this._monitor = monitor;
        this._getWorkspace = getWorkspace;
        this._distanceX = monitor.width + separator.spacing;
        this._distanceY = monitor.height + separator.spacing;
        this._groups = new Map();

        this._container = new Clutter.Actor();
        // Also emitted for each frame of an animation.
        this._container.connect('notify::x', () => this.onMoved?.());
        this._container.connect('notify::y', () => this.onMoved?.());
        this.add_child(this._container);
        // Windows that are on all workspaces don't move.
        this.add_child(new WorkspaceGroup(null, monitor, null));
    }

    // Also correct while the view is animated.
    get position() {
        return [-this._container.x / this._distanceX, -this._container.y / this._distanceY];
    }

    set position([x, y]) {
        this._container.remove_all_transitions();
        this._container.set_position(-Math.round(x * this._distanceX), -Math.round(y * this._distanceY));

        // Up to four workspaces are visible. Create them only when they are needed.
        const visible = new Set();
        for (const cellX of new Set([Math.floor(x), Math.ceil(x)])) {
            for (const cellY of new Set([Math.floor(y), Math.ceil(y)])) {
                const workspace = this._getWorkspace(cellX, cellY);
                if (!workspace)
                    continue;

                let group = this._groups.get(workspace);
                if (!group) {
                    group = new WorkspaceGroup(workspace, this._monitor, null);
                    this._groups.set(workspace, group);
                    this._container.add_child(group);
                }
                group.set_position(cellX * this._distanceX, cellY * this._distanceY);
                visible.add(group);
            }
        }
        this._groups.forEach(group => (group.visible = visible.has(group)));
    }

    animateTo(x, y, duration, onComplete) {
        this._container.ease({
            x: -Math.round(x * this._distanceX),
            y: -Math.round(y * this._distanceY),
            duration,
            mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
            // This finishes a movement of the user, so don't jump to the end even if
            // animations are disabled in GNOME.
            animationRequired: true,
            onComplete,
        });
    }
});

/**
 * Moves the desktop continuously across the workspace grid.
 *
 * This works like the trackpad gesture of GNOME Shell, but on two axes: A workspace can't be
 * partially active, so clones of the windows are shown above the real ones and moved around.
 * The final workspace is activated once it is centered.
 */
export default class WorkspaceScrubber {
    constructor(workspaces) {
        this._workspaces = workspaces;
        this._views = null;
    }

    get active() {
        return this._views !== null;
    }

    get position() {
        return this._views[0].position;
    }

    // Workspace at a cell relative to the origin or null beyond the border of the grid.
    getWorkspace(x, y) {
        const origin = this._origin ?? global.workspace_manager.get_active_workspace();
        return this._workspaces.getWorkspaceAt(origin, x, y);
    }

    begin() {
        if (this._views)
            return;

        this._workspaces.beginScrub();
        this._origin = global.workspace_manager.get_active_workspace();
        const separator = this._workspaces.getSeparator();
        this._views = this._workspaces.getScrubMonitors().map(monitor => {
            const view = new MonitorView(monitor, this.getWorkspace.bind(this), separator);
            Main.uiGroup.insert_child_above(view, global.window_group);
            view.position = [0, 0];
            return view;
        });
        this._views[0].onMoved = () => this._showPosition();

        // The clones are outdated if something else changes the workspaces.
        global.workspace_manager.connectObject(
            'active-workspace-changed', () => this._end(),
            'notify::n-workspaces', () => this._end(),
            this);
        Main.layoutManager.connectObject('monitors-changed', () => this._end(), this);
    }

    moveTo(x, y) {
        this._views?.forEach(view => (view.position = [x, y]));
    }

    _showPosition() {
        if (this._views)
            this._workspaces.showPositionInPopup(this._origin, ...this.position);
    }

    // Stop an animation, so the desktop can be moved on from where it is.
    hold() {
        this.moveTo(...this.position);
    }

    settle(x, y, duration) {
        if (!this._views)
            return;

        if (duration === 0) {
            this._activate(x, y);
            return;
        }

        this._views.forEach((view, index) =>
            view.animateTo(x, y, duration, index === 0 ? () => this._activate(x, y) : undefined));
    }

    // Immediately go to the closest workspace.
    finish() {
        if (this._views)
            this._activate(...this.position.map(Math.round));
    }

    _activate(x, y) {
        const workspace = this.getWorkspace(x, y);
        global.workspace_manager.disconnectObject(this);
        // The clones have to be visible until the real windows are.
        if (workspace)
            Main.wm.actionMoveWorkspace(workspace);
        this._end();
    }

    _end() {
        if (!this._views)
            return;

        global.workspace_manager.disconnectObject(this);
        Main.layoutManager.disconnectObject(this);
        const views = this._views;
        this._views = null;
        this._origin = null;
        views.forEach(view => view.destroy());
        this._workspaces.endScrub();
    }
}
