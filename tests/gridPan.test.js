// Run with: gjs -m tests/gridPan.test.js
import System from 'system';
import {AxisMode, GridPan, getFrames} from '../wsmatrix@martin.zurowietz.de/mouse/gridPan.js';

let failed = 0;
const near = (a, b) => Math.abs(a - b) < 1e-6;

// Moves start after the threshold, with one event every 10 ms and 100 px per cell.
function pan(moves, options = {}) {
    const p = new GridPan({cellX: 100, cellY: 100, threshold: 8, hasCell: () => true, ...options});
    p.move(8, 0, 0);
    let time = 0;
    for (const [dx, dy, n = 1] of moves) {
        for (let i = 0; i < n; i++)
            p.move(dx, dy, time += 10);
    }
    return {p, time};
}

function check(name, ok, info) {
    failed += ok ? 0 : 1;
    print(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `: ${JSON.stringify(info)}`}`);
}

const at = (name, {p}, x, y) => check(name, near(p.x, x) && near(p.y, y), [p.x, p.y]);
// Settle after the pointer rested, or right after the last event for a flick.
const snaps = (name, {p, time}, rest, x, y) => {
    const s = p.settle(time + rest);
    check(name, s.x === x && s.y === y && s.duration <= 400, s);
};
// 3 * 2 cells, starting in the top left one.
const bounded = (x, y) => x >= 0 && x < 3 && y >= 0 && y < 2;

const click = new GridPan({cellX: 100, cellY: 100, threshold: 8, hasCell: () => true});
click.move(3, 3, 0);
check('a click is not a drag', !click.dragging);
at('no jump when the drag starts', pan([]), 0, 0);
at('every pixel moves the desktop', pan([[1, 0]]), 0.01, 0);
at('both axes move together', pan([[2, 1, 30]]), 0.6, 0.3);
at('returning goes back to the start', pan([[7, 3, 40], [-7, -3, 40]]), 0, 0);
at('inverted', pan([[10, 10]], {invertX: true, invertY: true}), -0.1, -0.1);
at('stops at the border', pan([[500, 500]], {hasCell: bounded}), 2, 1);
at('stops at the start border', pan([[-30, -30]], {hasCell: bounded}), 0, 0);
at('reverses at the border at once', pan([[500, 0], [-10, 0]], {hasCell: bounded}), 1.9, 0);
at('locked axis', pan([[10, 2, 5], [0, 10, 50]], {axisMode: AxisMode.LOCKED}), 0.5, 0);
at('dominant axis ignores drift', pan([[10, 4, 5]], {axisMode: AxisMode.DOMINANT}), 0.5, 0);
at('dominant axis changes in the center', pan([[10, 0, 10], [0, 1, 20], [0, 10, 5]], {axisMode: AxisMode.DOMINANT}),
    1, pan([[10, 0, 10], [0, 1, 20], [0, 10, 5]], {axisMode: AxisMode.DOMINANT}).p.y);
snaps('rest below half snaps back', pan([[4, 0, 10]]), 500, 0, 0);
snaps('rest above half snaps on', pan([[6, 0, 10]]), 500, 1, 0);
snaps('flick continues', pan([[5, 0, 6]]), 0, 1, 0);
snaps('flick back', pan([[9, 0, 10], [-2, 0, 16]]), 0, 0, 0);
snaps('diagonal', pan([[7, 7, 10]]), 500, 1, 1);
snaps('flick at the border stays', pan([[30, 0, 20]], {hasCell: bounded}), 0, 2, 0);

// The same grid as a map, starting in the top left cell.
const frames = (name, x, y, getCell, expected) => {
    const result = getFrames(x, y, getCell);
    check(name, result.length === expected.length &&
        result.every((frame, i) => near(frame[0], expected[i][0]) && near(frame[1], expected[i][1])), result);
};
const mod = (a, n) => (a % n + n) % n;
const flat = (x, y) => bounded(x, y) ? [x, y] : null;
const wrapped = (x, y) => [mod(x, 3), mod(y, 2)];
frames('one frame in the center', 1, 1, flat, [[1, 1]]);
frames('one frame at an intersection', 0.5, 0.25, flat, [[0.5, 0.25]]);
frames('one frame while not wrapping', 1.3, 0.6, wrapped, [[1.3, 0.6]]);
frames('two frames while wrapping', 2.25, 0, wrapped, [[2.25, 0], [-0.75, 0]]);
frames('two frames while wrapping back', -0.25, 0, wrapped, [[2.75, 0], [-0.25, 0]]);
frames('four frames in the wrapped corner', 2.5, 1.5, wrapped, [[2.5, 1.5], [2.5, -0.5], [-0.5, 1.5], [-0.5, -0.5]]);

if (failed)
    System.exit(1);
