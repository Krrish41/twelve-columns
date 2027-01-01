const test = require("node:test");
const assert = require("node:assert/strict");
const { BREAKPOINTS, FURNITURE, PATH, placesAt } = require("../src/columns.js");
const { buildPiece } = require("../src/furniture.js");
const { WALL, APRON, placeCamera, toScreen, viewMatrix } = require("../src/camera.js");
globalThis.PATH = PATH; // in the browser all files share their names
const { planMoves, KEEP } = require("../src/room.js");

// What Bootstrap makes of the markup: rows with a gutter of 48 px, each as deep as its deepest piece.
function standsAt(at) {
    const places = placesAt(FURNITURE, at);
    const deep = (row) => Math.max(...places.map((place, i) => (place.row === row ? FURNITURE[i].depth + PATH : 0)));
    const tops = [16];
    for (let row = 0; row <= places.at(-1).row; row++) tops.push(tops[row] + deep(row) + 48);
    return { depth: tops.at(-1) - 48 + 16, stands: places.map(({ row, start, end }, i) => ({ col: start, cols: end - start, z: tops[row], depth: FURNITURE[i].depth })) };
}
const WIDTHS = [390, 660, 870, 1090, 1290, 1600];

test("on the way from any width to any other no piece touches another one or a wall", () => {
    const longest = { steps: 0, depth: 0 };
    for (let from = 0; from < 6; from++) {
        for (let to = 0; to < 6; to++) {
            if (from === to) continue;
            const [a, b] = [standsAt(from).stands, standsAt(to).stands];
            const { pieces, first, until } = planMoves(a, b);
            for (const [key, stands, step] of [["start", a, first], ["end", b, until]]) {
                pieces.forEach((piece, i) => assert.ok(Math.abs(piece.z[step] - stands[i].z) < 0.5 && Math.abs(piece.col[step] - stands[i].col) < 0.01, `${key} of ${from} to ${to}`));
            }
            for (let step = first; step <= until; step++) {
                pieces.forEach((piece, i) => {
                    assert.ok(piece.col[step] >= 0 && piece.col[step] + piece.cols[step] <= 12.0001 && piece.z[step] >= 15.9);
                    longest.depth = Math.max(longest.depth, piece.z[step] + piece.depth);
                    for (const other of pieces.slice(0, i)) {
                        const beside = piece.col[step] + piece.cols[step] <= other.col[step] + 0.03 || other.col[step] + other.cols[step] <= piece.col[step] + 0.03;
                        assert.ok(beside || piece.z[step] >= other.z[step] + other.depth + KEEP - 0.01, `${from} to ${to}, step ${step}: ${FURNITURE[i].id}`);
                    }
                });
            }
            longest.steps = Math.max(longest.steps, until - first);
        }
    }
    assert.ok(longest.steps < 220 && longest.depth < 1300, JSON.stringify(longest));
});

test("at every width one sees most of each piece, and there is a free strip between two rows", () => {
    for (const size of [{ width: 1920, height: 935 }, { width: 1366, height: 768 }, { width: 390, height: 844 }]) {
        for (let at = 0; at < 6; at++) {
            const { stands, depth } = standsAt(at);
            const camera = placeCamera(size, { width: size.width - 60, height: size.height - 200, top: 70 }, WIDTHS[at], depth, [{ width: WIDTHS[at], depth }], false);
            const column = WIDTHS[at] / 12;
            const shown = stands.map(({ col, cols, z, depth: deep }, i) => buildPiece(FURNITURE[i].id, cols * column - 24, deep).map((part) => {
                const x = part.x + col * column + 12 - WIDTHS[at] / 2;
                const low = toScreen(camera, x, part.y - part.h / 2, part.z + z + part.d / 2);
                const high = toScreen(camera, x, part.y + part.h / 2, part.z + z - part.d / 2);
                const half = Math.abs(toScreen(camera, x + part.w / 2, part.y, part.z + z).x - low.x);
                return { left: low.x - half, right: low.x + half, low: low.y, high: high.y };
            }));
            const isOn = (parts, x, y) => parts.some(({ left, right, low, high }) => x > left && x < right && y > low && y < high);
            shown.forEach((parts, i) => {
                const [left, right] = [Math.min(...parts.map((part) => part.left)), Math.max(...parts.map((part) => part.right))];
                const [low, high] = [Math.min(...parts.map((part) => part.low)), Math.max(...parts.map((part) => part.high))];
                let seen = 0;
                let hidden = 0;
                for (let k = 0; k < 2500; k++) {
                    const [x, y] = [left + ((right - left) * ((k % 50) + 0.5)) / 50, low + ((high - low) * (Math.floor(k / 50) + 0.5)) / 50];
                    if (!isOn(parts, x, y)) continue;
                    seen++;
                    if (shown.some((others, j) => stands[j].z > stands[i].z && isOn(others, x, y))) hidden++;
                }
                if (process.env.SHOW) console.log(size.width, BREAKPOINTS[at].name, FURNITURE[i].id, (hidden / seen).toFixed(2), depth);
                assert.ok(hidden / seen < 0.3, `${size.width}, ${BREAKPOINTS[at].name}: ${FURNITURE[i].id} is ${Math.round((100 * hidden) / seen)}% hidden`);
                const behind = stands.filter((stand) => stand.z > stands[i].z);
                assert.ok(behind.every((stand) => stand.z - stands[i].z - stands[i].depth >= PATH + 47));
            });
        }
    }
});

test("every piece fits its columns, from one on a phone to twelve on a wide screen", () => {
    for (const { id, depth } of FURNITURE) {
        for (const width of [6, 30, 88, 240, 510, 1576]) {
            const parts = buildPiece(id, width, depth);
            assert.ok(parts.length > 2, id);
            for (const part of parts) {
                assert.ok([part.x, part.y, part.z, part.w, part.h, part.d].every(Number.isFinite), `${id} at ${width}`);
            }
            if (width < 60) continue;
            const left = Math.min(...parts.map(({ x, w, taper = 1 }) => x - (w * Math.max(1, taper)) / 2));
            const right = Math.max(...parts.map(({ x, w, taper = 1 }) => x + (w * Math.max(1, taper)) / 2));
            assert.ok(left > -14 && right < width + 14, `${id} at ${width}: ${left} to ${right}`);
        }
    }
});

test("wider furniture has more of what it is made of", () => {
    const count = (id, width) => buildPiece(id, width, 100).length;
    for (const id of ["shelf", "piano", "sofa", "table", "lamp", "cat", "plant"]) assert.ok(count(id, 900) > count(id, 200), id);
});

const extremes = [5, 0].map((at) => ({ width: WIDTHS[at], depth: standsAt(at).depth }));
const sizes = [{ width: 1920, height: 935 }, { width: 1280, height: 600 }, { width: 390, height: 844 }, { width: 820, height: 1180 }];

test("the whole room is in the picture at every width", () => {
    for (const size of sizes) {
        for (const flat of [false, true]) {
            for (const { width, depth } of [...extremes, { width: 870, depth: 560 }]) {
                const free = { width: size.width - 40, height: size.height - 120, top: 20 };
                const camera = placeCamera(size, free, width, depth, extremes, flat);
                const side = width / 2 + WALL.thick;
                for (const corner of [[-side, 0, depth + APRON], [side, 0, depth + APRON], [-side, WALL.height, 0], [side, WALL.height, depth + APRON]]) {
                    const { x, y } = toScreen(camera, ...corner);
                    assert.ok(Math.abs(x) <= 1 && Math.abs(y) <= 1, `${size.width} ${width} ${x} ${y}`);
                }
            }
        }
    }
});

test("the graphics card and the controls see the same room", () => {
    const camera = placeCamera(sizes[0], { width: 1830, height: 800, top: 30 }, 900, 500, extremes, false);
    const matrix = viewMatrix(camera);
    for (const point of [[0, 0, 0], [450, 300, 0], [-450, 20, 560], [120, 80, 250]]) {
        const [x, y, , w] = [0, 1, 2, 3].map((row) => [...point, 1].reduce((sum, value, column) => sum + value * matrix[column * 4 + row], 0));
        const seen = toScreen(camera, ...point);
        assert.ok(Math.abs(x / w - seen.x) < 1e-4 && Math.abs(y / w - seen.y) < 1e-4);
    }
});
