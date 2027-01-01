// Keeps the furniture on its way: where each piece stands now, and where Bootstrap wants it.

const MOVE_TIME = 720;
const MOVE_GAP = 45;      // the pieces start one after the other
const LANDING_TIME = 260;

function createRoom(pieces, { still }) {
    const stands = pieces.map(({ id }) => ({ id, x: 0, y: 0, z: 0, width: 0, depth: 0, tilt: 0, squash: 1, goal: null, move: null, landed: -1e9 }));
    let breakpoint = -1;
    let size = { width: 0, depth: 0 };

    // At a breakpoint, or after a change of classes, the furniture is carried. In between it only stretches.
    function place(layout, atBreakpoint, now, isNew) {
        const carried = !still && breakpoint >= 0 && (atBreakpoint !== breakpoint || isNew);
        breakpoint = atBreakpoint;
        size = { width: layout.width, depth: layout.depth };
        let order = 0;
        stands.forEach((stand, i) => {
            const goal = layout.places[i];
            const before = stand.goal;
            stand.goal = goal;
            if (!before) return;
            const way = Math.hypot(goal.x - before.x, goal.z - before.z);
            if (carried && (way > 6 || Math.abs(goal.width - before.width) > 6)) {
                stand.move = { from: { ...stand }, start: now + MOVE_GAP * order++, lift: Math.min(130, 26 + way * 0.22), way: goal.x - stand.x };
            }
        });
    }

    // Returns whether something still moves.
    function step(now) {
        let moves = false;
        for (const stand of stands) {
            const { goal, move } = stand;
            if (move) {
                moves = true;
                const part = Math.min(1, Math.max(0, (now - move.start) / MOVE_TIME));
                const share = part < 0.5 ? 4 * part ** 3 : 1 - (-2 * part + 2) ** 3 / 2;
                for (const key of ["x", "z", "width", "depth"]) stand[key] = move.from[key] + (goal[key] - move.from[key]) * share;
                stand.y = move.from.y * (1 - part) + Math.sin(Math.PI * part) * move.lift;
                stand.tilt = -Math.sin(2 * Math.PI * part) * Math.sign(move.way) * Math.min(0.09, Math.abs(move.way) / 3500);
                if (part === 1) {
                    stand.move = null;
                    stand.landed = now;
                }
            } else {
                Object.assign(stand, goal, { y: 0, tilt: 0 });
            }
            const since = (now - stand.landed) / LANDING_TIME;
            stand.squash = since < 1 ? 1 - 0.09 * Math.sin(since * Math.PI) * (1 - since) : 1;
            if (since < 1) moves = true;
        }
        return moves;
    }

    // All parts of all pieces, in the room with x = 0 in the middle.
    function parts() {
        return stands.flatMap((stand, piece) => {
            const left = stand.x - size.width / 2;
            const sin = Math.sin(stand.tilt);
            const cos = Math.cos(stand.tilt);
            return buildPiece(stand.id, stand.width, stand.depth).map((part) => {
                const x = part.x - stand.width / 2;
                const y = part.y * stand.squash;
                return {
                    ...part, piece,
                    x: left + stand.width / 2 + x * cos - y * sin,
                    y: stand.y + x * sin + y * cos,
                    z: stand.z + part.z,
                    h: part.h * stand.squash,
                    lean: stand.tilt,
                };
            });
        });
    }

    return {
        place, step, parts, stands,
        get width() { return size.width; },
        get depth() { return size.depth; },
    };
}

function wallParts(width, depth) {
    const long = depth + APRON;
    const { height, thick } = WALL;
    const wall = { radius: 1.5, isWall: true };
    const side = (x) => box(x, -16, long / 2, thick, height + 16, long, "#f79fb5", wall);
    return [
        box(0, -16, -thick / 2, width + 2 * thick, height + 16, thick, "#f79fb5", wall),
        side(-width / 2 - thick / 2),
        side(width / 2 + thick / 2),
    ];
}
