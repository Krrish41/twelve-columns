// Keeps the furniture on its way: where each piece stands now, and where Bootstrap wants it.
// Places across the room are counted in columns. So everything stays between the walls, however fast they move.

const GUTTER = 12;        // the padding of a column
const STEP = 1000 / 60;   // the way of each piece is worked out in steps of this length
const SLIDE = 27;         // steps that one piece needs for its way
const NEXT = 11;          // steps until the next piece starts
const LEAD = 7;           // a piece makes room this many steps before another one comes
const KEEP = 30;          // px that stay free between two pieces while they move
const END = 16;           // the padding behind the last row
const LIFT = 16;

const soften = (share) => (share < 0.5 ? 4 * share ** 3 : 1 - (-2 * share + 2) ** 3 / 2);
const within = (share) => Math.min(1, Math.max(0, share));
const front = (stands) => Math.max(...stands.map(({ z, depth }) => z + depth)) + PATH + END;

// Works out a way for all pieces on which no two of them meet. Across the room they go one after the other.
// Along the room a piece waits behind those that come before it in the markup, and the room gets longer if they need it.
function planMoves(from, goals) {
    const pieces = from.map((stand, i) => ({ from: stand, goal: goals[i], depth: goals[i].depth }));
    const movers = pieces.filter(({ from: a, goal: b }) => Math.abs(a.col - b.col) + Math.abs(a.cols - b.cols) > 0.01);
    if (Math.max(...goals.map(({ z }) => z)) > Math.max(...from.map(({ z }) => z))) movers.reverse();

    // Enough time before and after. What nobody needs is cut off at the end.
    const spare = 2 * LEAD * (pieces.length + 1);
    const end = spare + SLIDE + Math.max(0, movers.length - 1) * NEXT;
    const steps = Array.from({ length: end + spare + 1 }, (_, i) => i);
    const last = steps.length - 1;
    const whole = steps.map((step) => soften(within((step - spare) / (end - spare))));

    for (const [i, piece] of pieces.entries()) {
        const start = spare + Math.max(0, movers.indexOf(piece)) * NEXT;
        const between = (key) => steps.map((step) => piece.from[key] + (piece.goal[key] - piece.from[key]) * soften(within((step - start) / SLIDE)));
        piece.col = between("col");
        piece.cols = between("cols");
        const needed = steps.map((step) => {
            let z = piece.from.z + (piece.goal.z - piece.from.z) * whole[step];
            for (const other of pieces.slice(0, i)) {
                const shared = Math.min(piece.col[step] + piece.cols[step], other.col[step] + other.cols[step]) - Math.max(piece.col[step], other.col[step]);
                if (shared > 0.02) z = Math.max(z, other.z[step] + other.depth + KEEP);
            }
            return z;
        });
        piece.z = smoothAbove(needed, last);
    }

    const moved = (step, key) => pieces.some((piece) => ["col", "cols", "z"].some((name) => Math.abs(piece[name][step] - piece[key][name]) > (name === "z" ? 0.3 : 0.002)));
    const first = Math.max(0, steps.findIndex((step) => moved(step, "from")) - 1);
    const until = Math.min(last, steps.findLastIndex((step) => moved(step, "goal")) + 2);
    return { pieces, first, until, length: Math.max(1, until - first), whole };
}

// The same way with soft bends, and nowhere below what is needed.
function smoothAbove(needed, last) {
    const around = Array.from({ length: 2 * LEAD + 1 }, (_, i) => i - LEAD);
    const weights = around.map((way) => 1 + Math.cos((Math.PI * way) / (LEAD + 1)));
    const sum = weights.reduce((total, weight) => total + weight, 0);
    const at = (list, step) => list[Math.min(last, Math.max(0, step))];
    const highest = needed.map((_, step) => Math.max(...around.map((way) => at(needed, step + way))));
    return needed.map((_, step) => around.reduce((total, way, i) => total + weights[i] * at(highest, step + way), 0) / sum);
}

function createRoom(pieces, still) {
    const stands = pieces.map(({ id }) => ({ id, col: 0, cols: 1, x: 0, y: 0, z: 0, width: 0, depth: 0, goal: null }));
    let width = 0;
    let depth = 0;
    let goalDepth = 0;
    let plan = null;      // { ways, start, depth, widths }
    let raised = null;    // the piece that is lifted
    let before = 0;

    // Where Bootstrap wants the furniture. It sets off if that is somewhere else than now.
    function place(layout, roomWidth, now) {
        width = roomWidth;
        goalDepth = layout.depth;
        const column = layout.width / 12;
        const goals = layout.places.map(({ x, z, width: wide, depth: deep }) => ({ col: (x - GUTTER) / column, cols: (wide + 2 * GUTTER) / column, z, depth: deep }));
        const isSame = (a, b) => Math.abs(a.col - b.col) + Math.abs(a.cols - b.cols) < 0.01 && Math.abs(a.z - b.z) < 0.5;
        const isNew = stands.some(({ goal }, i) => !goal || !isSame(goal, goals[i]));
        const isFirst = stands[0].goal === null;
        stands.forEach((stand, i) => { stand.goal = goals[i]; });
        if (isFirst || still.matches) {
            plan = null;
            stands.forEach((stand) => Object.assign(stand, stand.goal));
            depth = goalDepth;
        } else if (isNew || (!plan && stands.some((stand) => !isSame(stand, stand.goal)))) {
            plan = { ways: planMoves(stands.map(({ col, cols, z }) => ({ col, cols, z })), goals), start: now, depth, widths: stands.map((stand) => stand.width) };
        }
    }

    // Returns whether something still moves.
    function step(now) {
        const passed = Math.min(50, now - before);
        before = now;
        if (plan) {
            const { ways, start } = plan;
            const at = Math.min(ways.length, Math.max(0, (now - start) / STEP));
            const left = ways.first + Math.min(ways.length - 1, Math.floor(at));
            const share = ways.first + at - left;
            const read = (list) => list[left] + (list[left + 1] - list[left]) * share;
            stands.forEach((stand, i) => {
                for (const key of ["col", "cols", "z"]) stand[key] = read(ways.pieces[i][key]);
            });
            depth = Math.max(plan.depth + (goalDepth - plan.depth) * soften(at / ways.length), front(stands));
            if (at === ways.length) {
                plan = null;
                stands.forEach((stand) => Object.assign(stand, stand.goal));
                depth = goalDepth;
            }
        }
        const column = width / 12;
        let isLifting = false;
        stands.forEach((stand, i) => {
            const goal = i === raised ? LIFT : 0;
            if (stand.y !== goal) {
                stand.y = still.matches || Math.abs(goal - stand.y) < 0.2 ? goal : stand.y + (goal - stand.y) * (1 - Math.exp(-passed / 70));
                isLifting ||= stand.y !== goal;
            }
            // While the room grows, a piece that still has its old columns does not grow with them.
            const free = stand.cols * column - 2 * GUTTER;
            const most = plan ? Math.max(plan.widths[i], stand.goal.cols * column - 2 * GUTTER) : free;
            stand.width = Math.max(1, Math.min(free, most));
            stand.x = stand.col * column + GUTTER + (free - stand.width) / 2;
        });
        return Boolean(plan) || isLifting;
    }

    // All parts of all pieces, in the room with x = 0 in the middle.
    function parts() {
        return stands.flatMap((stand, piece) => buildPiece(stand.id, stand.width, stand.depth).map((part) => (
            { ...part, piece, x: part.x + stand.x - width / 2, y: part.y + stand.y, z: part.z + stand.z }
        )));
    }

    return {
        place, step, parts, stands,
        lift(i) { raised = i; },
        carry(i, col) { stands[i].col = col; },
        get moves() { return Boolean(plan); },
        get width() { return width; },
        get depth() { return depth; },
    };
}

// The handle on the outside of the right wall: how high it is, and how far it stands off
const HANDLE = { low: 50, high: 190, out: 34, back: 20 };

function wallParts(width, depth, isHeld) {
    const long = depth + APRON;
    const { height, thick } = WALL;
    const wall = { radius: 1.5, isWall: true };
    const side = (x) => box(x, -16, long / 2, thick, height + 16, long, "#f79fb5", wall);
    const edge = width / 2 + thick / 2;
    const brass = isHeld ? "#ffe08a" : "#f5b21a";
    const handle = { isHandle: true, gloss: 1, glow: isHeld ? 0.5 : 0 };
    return [
        box(0, -16, -thick / 2, width + 2 * thick, height + 16, thick, "#f79fb5", wall),
        side(-edge),
        side(edge),
        ...[HANDLE.low + 12, HANDLE.high - 26].map((y) => box(edge + HANDLE.out / 2, y, long - HANDLE.back, HANDLE.out + 8, 14, 14, brass, { ...handle, radius: 5 })),
        round(edge + HANDLE.out, HANDLE.low, long - HANDLE.back, 20, HANDLE.high - HANDLE.low, 20, brass, { ...handle, radius: 9 }),
    ];
}

if (typeof module !== "undefined") {
    module.exports = { planMoves, LEAD, KEEP };
}
