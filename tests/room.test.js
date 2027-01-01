const test = require("node:test");
const assert = require("node:assert/strict");
const { FURNITURE } = require("../src/columns.js");
const { buildPiece } = require("../src/furniture.js");
const { WALL, APRON, placeCamera, toScreen, viewMatrix } = require("../src/camera.js");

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

const extremes = [{ width: 1600, depth: 386 }, { width: 390, depth: 830 }];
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
