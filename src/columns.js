// Which classes each piece of furniture has. Where they put it is up to Bootstrap, see layout.js.

const BREAKPOINTS = [
    { name: "xs", from: 0 },
    { name: "sm", from: 576 },
    { name: "md", from: 768 },
    { name: "lg", from: 992 },
    { name: "xl", from: 1200 },
    { name: "xxl", from: 1400 },
];
const NARROWEST = 360;
const WIDEST = 1600;

const PATH = 28;          // px in front of each piece that stay free, together with the gutter wide enough to walk

// Columns and offset at xs, sm, md, lg, xl, xxl. The depth is the one of the piece itself, in px.
// Nearly every row keeps a column or more free, so that there is something to move.
const FURNITURE = [
    { id: "shelf", name: "Shelf", depth: 80, cols: [8, 5, 4, 3, 4, 3], offset: [0, 0, 0, 0, 0, 0] },
    { id: "plant", name: "Plant", depth: 80, cols: [3, 2, 1, 1, 1, 1], offset: [0, 0, 0, 0, 0, 0] },
    { id: "piano", name: "Piano", depth: 126, cols: [10, 4, 5, 3, 3, 3], offset: [0, 0, 0, 0, 0, 0] },
    { id: "sofa", name: "Sofa", depth: 150, cols: [9, 8, 6, 4, 3, 3], offset: [0, 0, 0, 0, 0, 0] },
    { id: "lamp", name: "Lamp", depth: 90, cols: [2, 2, 1, 1, 1, 1], offset: [0, 0, 0, 1, 0, 0] },
    { id: "table", name: "Table", depth: 160, cols: [8, 8, 7, 6, 6, 5], offset: [0, 0, 1, 1, 3, 3] },
    { id: "cat", name: "Cat", depth: 90, cols: [3, 2, 2, 2, 1, 1], offset: [0, 0, 0, 0, 0, 1] },
];

function breakpointAt(width) {
    return BREAKPOINTS.findLastIndex(({ from }) => width >= from);
}

// Bootstrap counts from the smallest screen up, so a value needs a class only where it changes.
function classesOf(piece) {
    const list = (values, start, write) => values
        .map((value, i) => ({ value, at: i, text: write(BREAKPOINTS[i].name, value) }))
        .filter(({ value, at }) => value !== (at ? values[at - 1] : start));
    const infix = (name) => (name === "xs" ? "" : `-${name}`);
    return [
        ...list(piece.cols, null, (name, value) => `col${infix(name)}-${value}`),
        ...list(piece.offset, 0, (name, value) => `offset${infix(name)}-${value}`),
    ];
}

// The class that decides at this breakpoint is the last one from there downwards.
function activeClasses(piece, breakpoint) {
    const last = (start) => classesOf(piece).filter(({ text, at }) => text.startsWith(start) && at <= breakpoint).at(-1)?.text;
    return [last("col"), last("offset")].filter(Boolean);
}

// Changes one breakpoint only. Columns and offset together stay within the twelve.
function withColumns(piece, breakpoint, count) {
    const cols = Math.min(12, Math.max(1, count));
    return {
        ...piece,
        cols: piece.cols.with(breakpoint, cols),
        offset: piece.offset.with(breakpoint, Math.min(piece.offset[breakpoint], 12 - cols)),
    };
}

function withOffset(piece, breakpoint, count) {
    const offset = Math.min(12 - piece.cols[breakpoint], Math.max(0, count));
    return { ...piece, offset: piece.offset.with(breakpoint, offset) };
}

// Row and first column of each piece. Bootstrap starts a new row as soon as one is too wide for the rest.
function placesAt(pieces, at) {
    let row = 0;
    let used = 0;
    return pieces.map(({ cols, offset }) => {
        const needed = cols[at] + offset[at];
        if (used + needed > 12) {
            row += 1;
            used = 0;
        }
        const start = used + offset[at];
        used += needed;
        return { row, start, end: start + cols[at] };
    });
}

// Puts a piece further left or right. The next one in the row keeps its place, its offset makes up for it.
function withStart(pieces, i, at, start) {
    const places = placesAt(pieces, at);
    const way = start - places[i].start;
    const move = (piece, by) => ({ ...piece, offset: piece.offset.with(at, piece.offset[at] + by) });
    const moved = pieces.with(i, move(pieces[i], way));
    return places[i + 1]?.row === places[i].row ? moved.with(i + 1, move(pieces[i + 1], -way)) : moved;
}

// The columns at which a piece can begin while all others stay where they are
function startsFor(pieces, i, at) {
    const places = placesAt(pieces, at);
    return Array.from({ length: 13 - pieces[i].cols[at] }, (_, start) => start).filter((start) => {
        const moved = withStart(pieces, i, at, start);
        if (moved.some(({ offset }) => offset[at] < 0)) return false;
        return placesAt(moved, at).every((place, k) => place.row === places[k].row && place.start === (k === i ? start : places[k].start));
    });
}

function markupOf(pieces) {
    const lines = pieces.map((piece) => `    <div class="${classesOf(piece).map(({ text }) => text).join(" ")}">${piece.name}</div>`);
    return ['<div class="container-fluid py-3">', '  <div class="row gx-4 gy-5">', ...lines, "  </div>", "</div>"].join("\n");
}

if (typeof module !== "undefined") {
    module.exports = { BREAKPOINTS, NARROWEST, WIDEST, FURNITURE, PATH, placesAt, withStart, startsFor, breakpointAt, classesOf, activeClasses, withColumns, withOffset, markupOf };
}
