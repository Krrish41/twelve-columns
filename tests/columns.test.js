const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { BREAKPOINTS, FURNITURE, breakpointAt, classesOf, activeClasses, placesAt, startsFor, withStart, withColumns, withOffset, markupOf } = require("../src/columns.js");

const css = readFileSync(join(__dirname, "..", "vendor", "bootstrap-grid.min.css"), "utf8");
const piece = { id: "sofa", name: "Sofa", depth: 1, cols: [12, 12, 7, 7, 5, 5], offset: [0, 0, 1, 0, 0, 0] };
const texts = (of) => classesOf(of).map(({ text }) => text);

test("a class is written only where the value changes", () => {
    assert.deepEqual(texts(piece), ["col-12", "col-md-7", "col-xl-5", "offset-md-1", "offset-lg-0"]);
});

test("the last class at or below a breakpoint is the one that counts", () => {
    assert.deepEqual(activeClasses(piece, 1), ["col-12"]);
    assert.deepEqual(activeClasses(piece, 2), ["col-md-7", "offset-md-1"]);
    assert.deepEqual(activeClasses(piece, 5), ["col-xl-5", "offset-lg-0"]);
});

test("the breakpoints are those in Bootstrap's own file", () => {
    for (const { name, from } of BREAKPOINTS.slice(1)) {
        const media = css.split("@media (min-width:").filter((part) => part.startsWith(`${from}px)`));
        assert.ok(media.some((part) => part.includes(`.col-${name}-1{`)), `${name} at ${from} px`);
    }
    assert.equal(breakpointAt(575), 0);
    assert.equal(breakpointAt(576), 1);
    assert.equal(breakpointAt(1600), 5);
});

test("every class that the page can write exists in Bootstrap", () => {
    for (const [at, { name }] of BREAKPOINTS.entries()) {
        const infix = at ? `-${name}` : "";
        for (let count = 1; count <= 12; count++) assert.ok(css.includes(`.col${infix}-${count}{`), `col${infix}-${count}`);
        // There is no offset-0 without a breakpoint, and the page never needs it.
        for (let count = at ? 0 : 1; count <= 11; count++) assert.ok(css.includes(`.offset${infix}-${count}{`), `offset${infix}-${count}`);
    }
    assert.ok(!texts({ ...piece, offset: [0, 0, 0, 0, 0, 0] }).some((text) => text.startsWith("offset")));
});

test("columns and offset stay within the twelve, and other widths keep what they had", () => {
    const wide = withColumns(piece, 2, 40);
    assert.equal(wide.cols[2], 12);
    assert.equal(wide.offset[2], 0);
    assert.deepEqual(wide.cols.toSpliced(2, 1), piece.cols.toSpliced(2, 1));
    assert.equal(withColumns(piece, 2, 0).cols[2], 1);
    assert.equal(withOffset(piece, 4, 12).offset[4], 7);
    assert.equal(withOffset(piece, 4, -3).offset[4], 0);
});

test("one step there and one back gives the same markup", () => {
    for (const start of FURNITURE) {
        for (let at = 0; at < 6; at++) {
            if (start.cols[at] + start.offset[at] === 12) continue;
            const there = withColumns(start, at, start.cols[at] + 1);
            assert.equal(markupOf([withColumns(there, at, start.cols[at])]), markupOf([start]));
        }
    }
});

test("a piece can be moved only to free columns, and nothing else moves with it", () => {
    for (let at = 0; at < 6; at++) {
        const before = placesAt(FURNITURE, at);
        FURNITURE.forEach((_, i) => {
            const starts = startsFor(FURNITURE, i, at);
            assert.ok(starts.includes(before[i].start), "its own place counts");
            for (const start of starts) {
                const after = placesAt(withStart(FURNITURE, i, at, start), at);
                assert.deepEqual(after.toSpliced(i, 1), before.toSpliced(i, 1));
                assert.equal(after[i].start, start);
                const others = before.filter(({ row }, k) => k !== i && row === before[i].row);
                assert.ok(others.every((other) => after[i].end <= other.start || after[i].start >= other.end));
                assert.equal(markupOf(withStart(withStart(FURNITURE, i, at, start), i, at, before[i].start)), markupOf(FURNITURE));
            }
        });
        assert.ok(FURNITURE.some((_, i) => startsFor(FURNITURE, i, at).length > 1), `something can be moved at ${BREAKPOINTS[at].name}`);
    }
});

test("at the start no piece is wider than the room", () => {
    for (const { name, cols, offset } of FURNITURE) cols.forEach((count, at) => assert.ok(count + offset[at] <= 12, name));
});
