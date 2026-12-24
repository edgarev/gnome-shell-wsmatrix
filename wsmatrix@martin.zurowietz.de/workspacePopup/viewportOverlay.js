import Clutter from 'gi://Clutter';
import GObject from 'gi://GObject';
import St from 'gi://St';
import {WINDOW_ANIMATION_TIME} from 'resource:///org/gnome/shell/ui/workspaceAnimation.js';

// Up to four workspaces are visible at once, see getFrames().
const MAX_FRAMES = 4;

// A rectangle with the size of one item. The position is in cells, e.g. a column of 0.5 is
// halfway between the first and the second one.
const ViewportFrame = GObject.registerClass({
    Properties: {
        'column': GObject.ParamSpec.double(
            'column', 'column', 'column',
            GObject.ParamFlags.READWRITE,
            -Infinity, Infinity, 0),
        'row': GObject.ParamSpec.double(
            'row', 'row', 'row',
            GObject.ParamFlags.READWRITE,
            -Infinity, Infinity, 0),
    },
}, class ViewportFrame extends St.Widget {
    _init() {
        this._column = 0;
        this._row = 0;
        this._pitchX = 0;
        this._pitchY = 0;
        super._init({style_class: 'wsmatrix-viewport'});
    }

    get shown() {
        return this.opacity > 0;
    }

    set shown(shown) {
        this.opacity = shown ? 255 : 0;
    }

    get column() {
        return this._column;
    }

    set column(column) {
        this._column = column;
        this._updateTranslation();
    }

    get row() {
        return this._row;
    }

    set row(row) {
        this._row = row;
        this._updateTranslation();
    }

    // Distance between two neighboring cells in px.
    setPitch(x, y) {
        this._pitchX = x;
        this._pitchY = y;
        this._updateTranslation();
    }

    // A translation doesn't need a new layout of the whole popup for each movement.
    _updateTranslation() {
        this.set_translation(this._column * this._pitchX, this._row * this._pitchY, 0);
    }
});

/**
 * Shows which part of the workspace grid is visible on the screen.
 *
 * This is placed above the WorkspaceSwitcherPopupList and covers the area of its items.
 */
export default GObject.registerClass(
class ViewportOverlay extends St.Widget {
    _init(list) {
        super._init({clip_to_allocation: true});
        this._list = list;
        // The workspace that the frame moves to (or is at), if there is one.
        this._target = null;
        // Unused frames are transparent. Adding or showing them later would need a new layout
        // of the whole popup in the middle of a movement.
        this._frames = Array.from({length: MAX_FRAMES}, () => new ViewportFrame());
        this._frames.forEach(frame => this.add_child(frame));
    }

    // Immediately show frames at these [column, row] positions, see getFrames().
    place(positions) {
        this._target = null;
        this._frames.forEach((frame, index) => {
            frame.remove_all_transitions();
            frame.shown = index < positions.length;
            if (frame.shown)
                [frame.column, frame.row] = positions[index];
        });
    }

    placeAt(index) {
        this.place([this._list.getCell(index)]);
        this._target = index;
    }

    // Move along with the animation of a regular workspace switch.
    glideTo(index) {
        if (index === this._target)
            return;

        this._target = index;
        const [column, row] = this._list.getCell(index);
        // There can be several frames if the desktop just wrapped around. Continue with the one
        // that is already at the target.
        const distance = frame => Math.hypot(frame.column - column, frame.row - row);
        const frame = this._frames.filter(f => f.shown).reduce((a, b) => distance(b) < distance(a) ? b : a);
        this._frames.forEach(f => (f.shown = f === frame));
        const params = {
            duration: WINDOW_ANIMATION_TIME,
            mode: Clutter.AnimationMode.EASE_OUT_CUBIC,
        };
        frame.ease_property('column', column, params);
        frame.ease_property('row', row, params);
    }

    vfunc_allocate(box) {
        this.set_allocation(box);

        const {cell, pitchX, pitchY} = this._list.getGeometry();
        this._frames.forEach(frame => {
            frame.allocate(cell);
            frame.setPitch(pitchX, pitchY);
        });
    }
});
