// Pure arithmetic of a trackpad-like pan across the grid. This has no GNOME Shell imports
// on purpose, so it can be tested with plain gjs (see tests/gridPan.test.js).

export const AxisMode = {
    FREE: 0,     // Both axes move at the same time.
    LOCKED: 1,   // The first direction is kept until the button is released.
    DOMINANT: 2, // One axis at a time. It can change whenever a workspace is centered.
};

// These match the trackpad gesture of GNOME Shell (swipeTracker.js).
const HISTORY_MS = 150;
const MIN_DURATION_MS = 100;
const MAX_DURATION_MS = 400;
// Initial speed of EASE_OUT_CUBIC relative to its average speed.
const EASE_OUT_CUBIC_SPEED = 3;

// How far a flick is extrapolated to find the workspace to snap to.
const PROJECTION_MS = 150;
// Distance from the center of a workspace in which DOMINANT can change the axis.
const AXIS_CHANGE_DISTANCE = 0.1;

/**
 * Maps pointer travel to a continuous position on the grid. Positions are in cells and
 * relative to the cell where the pan started, so [0.5, 0] is halfway to the right neighbor.
 */
export class GridPan {
    /**
     * @param {object} options
     * @param {number} options.cellX - pointer travel per column in px
     * @param {number} options.cellY - pointer travel per row in px
     * @param {Function} options.hasCell - whether the integer cell (x, y) can be reached
     */
    constructor({cellX, cellY, hasCell, invertX = false, invertY = false, axisMode = AxisMode.FREE, threshold = 8}) {
        this.x = 0;
        this.y = 0;
        // Whether the threshold was exceeded, i.e. this is not a click.
        this.dragging = false;
        this._scaleX = (invertX ? -1 : 1) / cellX;
        this._scaleY = (invertY ? -1 : 1) / cellY;
        this._hasCell = hasCell;
        this._axisMode = axisMode;
        this._axis = null;
        this._threshold = threshold;
        this._travelX = 0;
        this._travelY = 0;
        this._history = [];
    }

    // Continue from a position that is not centered, without waiting for the threshold.
    resume(x, y) {
        this.x = x;
        this.y = y;
        this.dragging = true;
    }

    move(dx, dy, time) {
        this._history.push({dx, dy, time});
        this._trimHistory(time);

        if (!this.dragging) {
            this._travelX += dx;
            this._travelY += dy;
            if (Math.hypot(this._travelX, this._travelY) < this._threshold)
                return;

            // Start here and not at the press, so the desktop doesn't jump.
            this.dragging = true;
            return;
        }

        this._updateAxis();
        if (this._axis !== 'y')
            this.x = this._limit(this.x, this.x + dx * this._scaleX, x => this._hasCell(x, Math.round(this.y)));
        if (this._axis !== 'x')
            this.y = this._limit(this.y, this.y + dy * this._scaleY, y => this._hasCell(Math.round(this.x), y));
    }

    // The cell to snap to on release and how long this should take.
    settle(time) {
        this._trimHistory(time);
        const [velocityX, velocityY] = this._velocity();
        const x = this._snap(this.x, velocityX, cell => this._hasCell(cell, Math.round(this.y)));
        const y = this._snap(this.y, velocityY, cell => this._hasCell(x, cell));

        const distance = Math.hypot(x - this.x, y - this.y);
        const speed = Math.hypot(velocityX, velocityY);
        // Continue at the speed of the pointer.
        const duration = distance === 0
            ? 0
            : Math.max(MIN_DURATION_MS, Math.min(MAX_DURATION_MS, EASE_OUT_CUBIC_SPEED * distance / speed));

        return {x, y, duration};
    }

    _snap(position, velocity, hasCell) {
        const projected = Math.round(position + velocity * PROJECTION_MS);
        const cell = Math.max(Math.floor(position), Math.min(Math.ceil(position), projected));
        return hasCell(cell) ? cell : Math.round(position);
    }

    // Stop at the last cell in the direction of the movement.
    _limit(from, to, hasCell) {
        const direction = Math.sign(to - from);
        let cell = Math.round(from);
        while ((to - cell) * direction > 0) {
            if (!hasCell(cell + direction))
                return cell;
            cell += direction;
        }

        return to;
    }

    _updateAxis() {
        if (this._axisMode === AxisMode.FREE)
            return;

        if (this._axis) {
            const position = this[this._axis];
            if (this._axisMode === AxisMode.LOCKED ||
                Math.abs(position - Math.round(position)) > AXIS_CHANGE_DISTANCE)
                return;
        }

        const sum = key => Math.abs(this._history.reduce((total, entry) => total + entry[key], 0));
        this._axis = sum('dx') >= sum('dy') ? 'x' : 'y';
    }

    _trimHistory(time) {
        this._history = this._history.filter(entry => time - entry.time <= HISTORY_MS);
    }

    // In cells per ms.
    _velocity() {
        if (this._history.length < 2)
            return [0, 0];

        // The travel of the first entry happened before its time.
        const [first, ...rest] = this._history;
        const elapsed = rest[rest.length - 1].time - first.time;
        if (elapsed <= 0)
            return [0, 0];

        const sum = key => rest.reduce((total, entry) => total + entry[key], 0);
        return [
            this._axis === 'y' ? 0 : sum('dx') * this._scaleX / elapsed,
            this._axis === 'x' ? 0 : sum('dy') * this._scaleY / elapsed,
        ];
    }
}

/**
 * Where to draw the visible area on a map of the grid. The position is the same as in GridPan.
 *
 * Usually this is a single frame. While the desktop wraps around, the visible workspaces are not
 * next to each other on the map. Then there is one frame for each part and the rest of it is
 * beyond the border of the map.
 *
 * @param {number} x
 * @param {number} y
 * @param {Function} getCell - [column, row] on the map of the integer cell (x, y) or null
 * @returns {number[][]} [column, row] of each frame
 */
export function getFrames(x, y, getCell) {
    const frames = new Map();
    for (const cellX of new Set([Math.floor(x), Math.ceil(x)])) {
        for (const cellY of new Set([Math.floor(y), Math.ceil(y)])) {
            const cell = getCell(cellX, cellY);
            if (!cell)
                continue;

            const frame = [cell[0] + x - cellX, cell[1] + y - cellY];
            // Ignore rounding errors.
            frames.set(frame.map(value => Math.round(value * 1000)).join(), frame);
        }
    }

    return [...frames.values()];
}
