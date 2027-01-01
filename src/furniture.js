// Builds each piece for the width that its columns give it: a wide sofa has more seats, a wide piano more keys.
// A piece is a list of parts. x runs to the right, y up, z to the front, all in px from the left back corner.

const PAINT = {
    white: "#fff3ea", cobalt: "#2446c8", navy: "#16297c", mustard: "#f5b21a", amber: "#d98d0b", ink: "#2b1020",
    leaf: "#1d7a4c", leafLight: "#36a05c", wood: "#8c4a25", red: "#d8321f", sky: "#8fc7ee", fur: "#33262b", face: "#5a464e", shade: "#ffdf9a",
};
const BOOKS = [PAINT.cobalt, PAINT.mustard, PAINT.red, PAINT.white, PAINT.leaf, PAINT.sky, PAINT.ink];

// x and z are the middle of the part, y is its lower side.
const box = (x, y, z, w, h, d, color, more) => ({ shape: "box", x, y: y + h / 2, z, w, h, d, color, radius: 3, ...more });
const round = (x, y, z, w, h, d, color, more) => ({ shape: "round", x, y: y + h / 2, z, w, h, d, color, radius: 2, ...more });
const ball = (x, y, z, w, h, d, color, more) => round(x, y, z, w, h, d, color, { radius: 999, ...more });

const evenly = (count, width, place) => Array.from({ length: count }, (_, i) => place((width * (i + 0.5)) / count, width / count, i)).flat();
const howMany = (width, each) => Math.max(1, Math.round(width / each));
// The same number between 0 and 1 for the same place, so that nothing flickers while the wall moves.
const pick = (a, b = 0) => Math.abs(Math.sin(a * 127.1 + b * 311.7) * 43758.5453) % 1;

const BUILD = {
    shelf(width, depth) {
        const d = depth - 16;
        const bays = howMany(width, 105);
        const room = (width - 8) / bays;
        const parts = [
            box(width / 2, 0, 4, width, 206, 8, PAINT.white),
            ...[0, 50, 100, 150, 200].map((y) => box(width / 2, y, d / 2, width, 7, d, PAINT.white)),
            ...Array.from({ length: bays + 1 }, (_, i) => box(4 + i * room, 0, d / 2, 7, 207, d, PAINT.white)),
        ];
        for (let bay = 0; bay < bays; bay++) {
            for (let level = 0; level < 4; level++) {
                const left = 9 + bay * room;
                const end = left + room - 11;
                const floor = 7 + level * 50;
                if (pick(bay + 3, level) > 0.8) {
                    parts.push(ball((left + end) / 2, floor, d / 2, 28, 30, 28, pick(level, bay) > 0.5 ? PAINT.mustard : PAINT.red, { gloss: 0.6 }));
                    continue;
                }
                const until = end - room * 0.45 * pick(level + 5, bay);
                for (let x = left, i = 0; ; i++) {
                    const thick = 6 + 7 * pick(i, bay * 4 + level);
                    if (x + thick > until) break;
                    const tall = 27 + 13 * pick(i + 9, bay * 4 + level);
                    parts.push(box(x + thick / 2, floor, d / 2 + 4, thick - 0.8, tall, 34, BOOKS[Math.floor(pick(i + 2, bay * 7 + level) * BOOKS.length)], { radius: 1.2 }));
                    x += thick;
                }
            }
        }
        return parts;
    },

    plant(width, depth) {
        return evenly(howMany(width, 130), width, (x, room) => {
            const size = Math.min(1, room / 84);
            const z = depth / 2;
            const parts = [
                round(x, 0, z, 54 * size, 50 * size, 54 * size, PAINT.mustard, { taper: 1.25, radius: 3, gloss: 0.5 }),
                round(x, 44 * size, z, 56 * size, 8 * size, 56 * size, PAINT.ink),
            ];
            for (let i = 0; i < 15; i++) {
                const way = i * 2.4;
                const up = i / 15;
                const reach = (38 - 22 * up) * size;
                const y = (62 + 105 * up) * size;
                parts.push(ball(x + Math.cos(way) * reach * 0.8, y, z + Math.sin(way) * reach * 0.8, 50 * size, 5 * size, 25 * size,
                    i % 3 ? PAINT.leaf : PAINT.leafLight, { turn: [0, -way, 0.25 + 0.75 * up], gloss: 0.25 }));
            }
            parts.push(round(x, 46 * size, z, 5, 118 * size, 5, PAINT.leaf));
            return parts;
        });
    },

    piano(width, depth) {
        return evenly(howMany(width, 380), width, (x, room) => {
            const w = Math.min(room - 6, 420);
            const keys = howMany(w - 30, 11.5);
            const each = (w - 30) / keys;
            const left = x - w / 2 + 15;
            const parts = [
                box(x, 0, 24, w, 146, 48, PAINT.ink, { gloss: 1 }),
                box(x, 142, 25, w + 6, 9, 54, PAINT.ink, { gloss: 1 }),
                box(x, 62, 62, w, 11, 38, PAINT.ink, { gloss: 1 }),
                box(x - w / 2 + 7, 0, 72, 12, 84, 16, PAINT.ink, { gloss: 1 }),
                box(x + w / 2 - 7, 0, 72, 12, 84, 16, PAINT.ink, { gloss: 1 }),
                box(x, 94, 51, Math.min(74, w * 0.5), 36, 3, PAINT.white, { turn: [-0.18, 0, 0], radius: 1 }),
                round(x, 30, 108, 50, 12, 38, PAINT.red, { radius: 5 }),
                round(x, 0, 108, 26, 32, 20, PAINT.ink, { taper: 0.5 }),
            ];
            for (let i = 0; i < keys; i++) {
                parts.push(box(left + each * (i + 0.5), 71, 64, each - 1, 5, 28, PAINT.white, { radius: 1, gloss: 0.5 }));
                if (![2, 6].includes(i % 7) && i < keys - 1) {
                    parts.push(box(left + each * (i + 1), 76, 60, each * 0.55, 5, 16, PAINT.ink, { radius: 1 }));
                }
            }
            return parts;
        });
    },

    sofa(width, depth) {
        const d = depth - 14;
        const arm = Math.min(30, width * 0.14);
        const inside = width - 2 * arm;
        const seats = howMany(inside, 112);
        return [
            box(width / 2, 14, d / 2, width - 4, 30, d - 4, PAINT.navy, { radius: 8 }),
            box(width / 2, 20, 20, width - 8, 92, 36, PAINT.cobalt, { radius: 15 }),
            box(arm / 2, 14, d / 2, arm, 66, d, PAINT.cobalt, { radius: 13 }),
            box(width - arm / 2, 14, d / 2, arm, 66, d, PAINT.cobalt, { radius: 13 }),
            ...evenly(seats, inside, (x, room) => [
                box(arm + x, 40, d / 2 + 14, room - 2, 24, d - 34, PAINT.cobalt, { radius: 10 }),
                box(arm + x, 58, 44, room - 6, 52, 24, PAINT.cobalt, { radius: 11, turn: [-0.16, 0, 0] }),
            ]),
            box(arm + 30, 62, 72, 46, 46, 16, PAINT.mustard, { radius: 8, turn: [-0.35, 0.3, 0.1] }),
            ...[12, width - 12].flatMap((x) => [12, d - 12].map((z) => round(x, 0, z, 9, 16, 9, PAINT.wood))),
        ];
    },

    lamp(width, depth) {
        return evenly(howMany(width, 150), width, (x, room) => {
            const shade = Math.min(76, room);
            const z = depth / 2 - 8;
            return [
                round(x, 0, z, shade * 0.62, 7, shade * 0.62, PAINT.ink, { radius: 3 }),
                round(x, 5, z, 5, 160, 5, PAINT.ink),
                round(x, 148, z, shade, 54, shade, PAINT.shade, { taper: 0.62, glow: 1 }),
            ];
        });
    },

    armchair(width, depth) {
        return evenly(howMany(width, 290), width, (x, room) => {
            const w = Math.min(room - 2, 250);
            const arm = Math.min(38, w * 0.2);
            const d = depth - 14;
            return [
                box(x, 14, d / 2, w - 8, 34, d - 10, PAINT.amber, { radius: 14 }),
                box(x, 24, 26, w - 6, 104, 42, PAINT.mustard, { radius: 21, turn: [-0.08, 0, 0] }),
                box(x - w / 2 + arm / 2, 16, d / 2 + 4, arm, 64, d - 10, PAINT.mustard, { radius: 19 }),
                box(x + w / 2 - arm / 2, 16, d / 2 + 4, arm, 64, d - 10, PAINT.mustard, { radius: 19 }),
                box(x, 40, d / 2 + 16, w - 2 * arm, 26, d - 42, PAINT.mustard, { radius: 12 }),
                ...[-1, 1].flatMap((side) => [20, d - 18].map((z) => round(x + side * (w / 2 - 20), 0, z, 9, 18, 9, PAINT.wood, { taper: 1.3 }))),
            ];
        });
    },

    table(width, depth) {
        const middle = depth / 2 - 8;
        const chairs = howMany(width - 40, 92);
        const chair = (x, room, side) => {
            const w = Math.min(50, room - 8);
            const z = middle + side * 50;
            return [
                box(x, 44, z, w, 8, 42, PAINT.sky, { radius: 4 }),
                box(x, 62, z + side * 20, w, 42, 7, PAINT.sky, { radius: 3.5 }),
                ...[-1, 1].flatMap((way) => [
                    round(x + way * (w / 2 - 5), 0, z + side * 20, 5, 66, 5, PAINT.navy),
                    round(x + way * (w / 2 - 5), 0, z - side * 16, 5, 46, 5, PAINT.navy),
                ]),
            ];
        };
        return [
            ...evenly(chairs, width - 40, (x, room) => [...chair(x + 20, room, -1), ...chair(x + 20, room, 1)]),
            box(width / 2, 76, middle, width, 8, 84, PAINT.white, { radius: 4 }),
            ...[14, width - 14].flatMap((x) => [-28, 28].map((z) => round(x, 0, middle + z, 9, 78, 9, PAINT.wood, { taper: 1.3 }))),
            ...evenly(chairs, width - 40, (x) => [-22, 22].map((z) => round(x + 20, 84, middle + z, 25, 2, 25, PAINT.cobalt, { gloss: 0.8 }))),
            round(width / 2, 84, middle, 34, 12, 34, PAINT.red, { taper: 1.3, gloss: 0.6 }),
            ...[[-7, -4], [7, -3], [0, 6]].map(([x, z]) => ball(width / 2 + x, 91, middle + z, 15, 15, 15, PAINT.mustard)),
        ];
    },

    // Asleep on its cushion.
    cat(width, depth) {
        return evenly(howMany(width, 150), width, (x, room) => {
            const s = Math.min(1, room / 92);
            const z = depth / 2;
            const at = (dx, y, dz, w, h, d, more) => ball(x + dx * s, y * s, z + dz * s, w * s, h * s, d * s, PAINT.fur, more);
            const ear = (dx, turn) => round(x + dx * s, 41 * s, z + 12 * s, 11 * s, 15 * s, 7 * s, PAINT.face, { taper: 0.1, turn: [0, 0, turn], radius: 1 });
            const tail = Array.from({ length: 9 }, (_, i) => {
                const way = 0.2 + i * 0.27;
                return at(Math.cos(way) * 32, 16, Math.sin(way) * 24, 13, 12, 13);
            });
            return [
                round(x, 0, z, 90 * s, 19 * s, 76 * s, PAINT.red, { radius: 9 }),
                at(4, 14, -5, 64, 36, 46),
                at(17, 15, -2, 38, 33, 42),
                at(-21, 18, 12, 31, 27, 27, { color: PAINT.face }),
                ear(-30, 0.25), ear(-13, -0.25),
                ...tail,
            ];
        });
    },
};

function buildPiece(id, width, depth) {
    return BUILD[id](width, depth);
}

if (typeof module !== "undefined") {
    module.exports = { buildPiece };
}
