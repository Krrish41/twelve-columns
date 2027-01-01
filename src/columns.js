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

// Columns and offset at xs, sm, md, lg, xl, xxl. The depth is the height of the element in px.
const FURNITURE = [
    { id: "shelf", name: "Shelf", depth: 80, cols: [9, 5, 5, 3, 4, 3], offset: [0, 0, 0, 0, 0, 0] },
    { id: "plant", name: "Plant", depth: 90, cols: [3, 2, 2, 1, 1, 1], offset: [0, 0, 0, 0, 0, 0] },
    { id: "piano", name: "Piano", depth: 130, cols: [12, 5, 5, 3, 3, 3], offset: [0, 0, 0, 0, 0, 0] },
    { id: "sofa", name: "Sofa", depth: 160, cols: [12, 10, 7, 5, 4, 4], offset: [0, 0, 0, 0, 0, 0] },
    { id: "lamp", name: "Lamp", depth: 90, cols: [3, 2, 1, 1, 1, 1], offset: [0, 0, 0, 0, 0, 0] },
    { id: "armchair", name: "Armchair", depth: 150, cols: [9, 4, 4, 3, 3, 2], offset: [0, 0, 0, 0, 0, 1] },
    { id: "table", name: "Table", depth: 170, cols: [9, 6, 6, 6, 5, 5], offset: [0, 0, 2, 0, 1, 1] },
    { id: "cat", name: "Cat", depth: 90, cols: [3, 2, 2, 2, 1, 1], offset: [0, 0, 0, 0, 1, 1] },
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

function markupOf(pieces) {
    const lines = pieces.map((piece) => `    <div class="${classesOf(piece).map(({ text }) => text).join(" ")}">${piece.name}</div>`);
    return ['<div class="container-fluid py-3">', '  <div class="row g-4">', ...lines, "  </div>", "</div>"].join("\n");
}

if (typeof module !== "undefined") {
    module.exports = { BREAKPOINTS, NARROWEST, WIDEST, FURNITURE, breakpointAt, classesOf, activeClasses, withColumns, withOffset, markupOf };
}
