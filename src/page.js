// Connects the room with the page: pulling the wall, choosing furniture, the tour at the start, the markup.

const PAGE_COLOR = "#f6b3c3";
const HEIGHTS = { shelf: 206, plant: 180, piano: 150, sofa: 112, lamp: 202, armchair: 128, table: 104, cat: 52 };
const KNOB_HEIGHT = 120;
const TOUR_TIME = 1000;
const TOUR_REST = 1050;

const find = (selector) => document.querySelector(selector);
const stage = find(".stage");
const wall = find(".wall");
const editor = find(".editor");
const tourButton = find(".tour");
const still = matchMedia("(prefers-reduced-motion: reduce)");

let canvas = find("canvas");
let pieces = FURNITURE;
let width = innerWidth > innerHeight ? WIDEST : 390;
let chosen = null;        // the place of the chosen piece in the list
let layout, room, painter, extremes;
let camera = null;
let pull = null;          // { from, to, start, time }
let tour = [];
let tourTimer = 0;
let hasNewClasses = false;
let needsLayout = true;
let queued = false;
let last = 0;
let writtenWidth = 0;

// --- Drawing ---

function wake() {
    if (queued || !painter) return;
    queued = true;
    requestAnimationFrame(frame);
}

function frame(now) {
    queued = false;
    const passed = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (pull) {
        const part = Math.min(1, (now - pull.start) / pull.time);
        width = pull.from + (pull.to - pull.from) * (part < 0.5 ? 2 * part * part : 1 - 2 * (1 - part) ** 2);
        needsLayout = true;
        if (part === 1) {
            pull = null;
            if (tour.length) tourTimer = setTimeout(nextStop, TOUR_REST);
            else endTour();
        }
    }
    if (needsLayout) update(now);
    let moves = room.step(now);
    moves = moveCamera(passed) || moves;
    draw();
    if (moves || pull) wake();
}

function update(now) {
    needsLayout = false;
    room.place(layout.read(width), breakpointAt(width), now, hasNewClasses);
    hasNewClasses = false;
    writeWidth();
}

const freeArea = () => {
    const { clientWidth, clientHeight } = stage;
    const slim = clientWidth < clientHeight;
    const top = slim ? 16 : clientHeight * 0.035;
    return { width: clientWidth - (slim ? 20 : 90), height: clientHeight - top - (slim ? 244 : 124), top };
};

// The camera follows softly, except on the first picture and after a new window size.
function moveCamera(passed) {
    const size = { width: stage.clientWidth, height: stage.clientHeight };
    const goal = placeCamera(size, freeArea(), room.width, room.depth, extremes, painter.flat);
    if (!camera || still.matches || camera.aspect !== goal.aspect) {
        camera = goal;
        return false;
    }
    const share = 1 - Math.exp(-passed * 7);
    let moves = false;
    for (const [key, small] of [["far", 0.5], ["middle", 0.1], ["lift", 0.0002]]) {
        const way = goal[key] - camera[key];
        if (Math.abs(way) < small) camera[key] = goal[key];
        else {
            camera[key] += way * share;
            moves = true;
        }
    }
    return moves;
}

function picture() {
    return {
        camera, width: room.width, depth: room.depth, stands: room.stands, lettering: letteringFor(room.width),
        list: [...wallParts(room.width, room.depth), ...room.parts()], chosen: chosenColumns(),
    };
}

function draw() {
    painter.draw(picture());
    placeControls();
}

// The columns of the chosen piece, read from where Bootstrap put it.
function chosenColumns() {
    if (chosen === null) return null;
    const { goal } = room.stands[chosen];
    const column = room.width / 12;
    const gutter = 12;
    const start = Math.round((goal.x - gutter) / column);
    const at = breakpointAt(width);
    return {
        from: start - pieces[chosen].offset[at], start, end: start + pieces[chosen].cols[at],
        back: goal.z - 10, front: goal.z + goal.depth + 10,
    };
}

// --- Letters: the name on the back wall is set narrower or wider, like the room ---

const STRETCHES = ["ultra-condensed", "extra-condensed", "condensed", "semi-condensed", "normal", "semi-expanded", "expanded", "extra-expanded"];
const TITLE = "Twelve Columns";
const title = document.createElement("canvas");
title.width = 2048;
title.height = 192;
let titleSizes = null;

function measureTitle() {
    const pen = title.getContext("2d");
    titleSizes = STRETCHES.map((stretch) => {
        const font = `${stretch} 800 100px Anybody, Arial, sans-serif`;
        pen.font = font;
        const { width: wide, actualBoundingBoxAscent: high } = pen.measureText(TITLE);
        return { font, high, ratio: wide / high };
    });
}

function letteringFor(roomWidth) {
    const free = roomWidth - 56;
    const height = Math.min(80, free / titleSizes[0].ratio);
    const best = titleSizes.reduce((a, b) => (Math.abs(b.ratio - free / height) < Math.abs(a.ratio - free / height) ? b : a));
    const wide = Math.min(free, height * best.ratio * 1.1);
    return { width: wide, height, bottom: 284 - height, best };
}

function paintTitle() {
    const { best } = letteringFor(room.width);
    const pen = title.getContext("2d");
    pen.reset();
    pen.font = best.font;
    pen.fillStyle = "#5c0a14";
    const gap = 3;
    pen.setTransform((title.width - 2 * gap) / (best.ratio * best.high), 0, 0, (title.height - 2 * gap) / best.high, gap, title.height - gap);
    pen.fillText(TITLE, 0, 0);
    painter.setSign(0, title);
}

function paintNumbers() {
    const numbers = document.createElement("canvas");
    numbers.width = 12 * 128;
    numbers.height = 128;
    const pen = numbers.getContext("2d");
    pen.textAlign = "center";
    pen.fillStyle = "#ffdcd2";
    for (let i = 0; i < 12; i++) {
        pen.font = `${i < 9 ? "normal" : "condensed"} 800 104px Anybody, Arial, sans-serif`;
        pen.fillText(i + 1, i * 128 + 64, 102);
    }
    painter.setSign(1, numbers);
}

// --- The controls that lie over the room ---

const buttons = FURNITURE.map(({ name }, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "piece";
    button.innerHTML = '<span class="grip"></span>';
    button.addEventListener("click", () => choose(i));
    button.addEventListener("keydown", (event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!step) return;
        event.preventDefault();
        choose(i);
        change(withOffset, pieces[i].offset[breakpointAt(width)] + step);
    });
    button.addEventListener("pointerdown", (event) => dragPiece(event, i));
    button.dataset.name = name;
    find(".pieces").append(button);
    return button;
});

function onStage(x, y, z) {
    const seen = toScreen(camera, x - room.width / 2, y, z);
    return { x: ((seen.x + 1) / 2) * stage.clientWidth, y: ((1 - seen.y) / 2) * stage.clientHeight };
}

const pixelsAt = (z, y = 0) => onStage(1, y, z).x - onStage(0, y, z).x;

function placeControls() {
    room.stands.forEach((stand, i) => {
        const { x, y, z, width: wide, depth } = stand;
        const high = HEIGHTS[stand.id];
        const front = z + depth;
        const corners = [[x, y, front], [x + wide, y, front], [x, y + high, z], [x + wide, y + high, z]].map((corner) => onStage(...corner));
        const [left, right] = [Math.min(...corners.map((corner) => corner.x)), Math.max(...corners.map((corner) => corner.x))];
        const [top, bottom] = [Math.min(...corners.map((corner) => corner.y)), Math.max(...corners.map((corner) => corner.y))];
        Object.assign(buttons[i].style, {
            transform: `translate(${left}px, ${top}px)`, width: `${right - left}px`, height: `${bottom - top}px`, zIndex: Math.round(z + depth),
        });
    });
    const edge = onStage(room.width + WALL.thick / 2, KNOB_HEIGHT, room.depth + APRON);
    const foot = onStage(room.width + WALL.thick, -16, room.depth + APRON);
    const at = { x: Math.min(edge.x, stage.clientWidth - 34), y: edge.y };
    wall.style.transform = `translate(${at.x}px, ${at.y}px)`;
    find(".wall-label").style.transform = `translate(${Math.min(foot.x, stage.clientWidth - 14) - at.x}px, ${foot.y - at.y + 10}px)`;
}

function writeWidth() {
    const at = breakpointAt(width);
    const { name } = BREAKPOINTS[at];
    const shown = Math.round(width);
    find(".wall-name").textContent = name;
    find(".wall-width").textContent = `${shown} px`;
    wall.setAttribute("aria-valuenow", shown);
    wall.setAttribute("aria-valuetext", `${shown} pixels, breakpoint ${name}`);
    if (Math.abs(writtenWidth - width) > 0.5) {
        writtenWidth = width;
        paintTitle();
    }
    if (stage.dataset.breakpoint === name) return;
    stage.dataset.breakpoint = name;
    for (const button of document.querySelectorAll(".widths button")) button.setAttribute("aria-pressed", button.textContent === name);
    writeClasses();
}

// --- Pulling the wall ---

function goTo(goal, time) {
    if (still.matches) {
        width = goal;
        pull = null;
        needsLayout = true;
    } else pull = { from: width, to: goal, start: performance.now(), time };
    wake();
}

wall.addEventListener("pointerdown", (event) => {
    if (event.button) return;
    endTour();
    pull = null;
    wall.setPointerCapture(event.pointerId);
    wall.classList.add("held");
    const startWidth = width;
    // On a phone the camera comes close, and a short way of the hand has to be enough.
    const pixels = Math.max(0.4, pixelsAt(room.depth + APRON, KNOB_HEIGHT));
    const move = ({ clientX }) => {
        // Both walls move, so the room grows by twice the way of the hand.
        width = startWidth + (2 * (clientX - event.clientX)) / pixels;
        width = Math.min(WIDEST, Math.max(NARROWEST, width));
        needsLayout = true;
        wake();
    };
    const end = () => {
        wall.classList.remove("held");
        wall.removeEventListener("pointermove", move);
    };
    wall.addEventListener("pointermove", move);
    wall.addEventListener("lostpointercapture", end, { once: true });
});

wall.addEventListener("keydown", (event) => {
    const at = breakpointAt(width);
    const goals = {
        ArrowRight: width + 20, ArrowUp: width + 20, ArrowLeft: width - 20, ArrowDown: width - 20, Home: NARROWEST, End: WIDEST,
        PageUp: BREAKPOINTS[at + 1]?.from ?? WIDEST, PageDown: BREAKPOINTS[at - 1]?.from ?? NARROWEST,
    };
    if (!(event.key in goals)) return;
    event.preventDefault();
    endTour();
    pull = null;
    width = Math.min(WIDEST, Math.max(NARROWEST, Math.round(goals[event.key])));
    needsLayout = true;
    wake();
});

// A width in the middle of each breakpoint.
const STOPS = [390, 660, 870, 1090, 1290, WIDEST];
BREAKPOINTS.forEach(({ name }, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.addEventListener("click", () => {
        endTour();
        goTo(STOPS[i], 700);
    });
    find(".widths").append(button);
});

// --- The tour: the wall goes through all widths once ---

function startTour() {
    const ways = STOPS.toReversed().slice(1);
    tour = width > 1000 ? [...ways, 870, WIDEST] : [660, 870, 1090, 1290, WIDEST, 870, 390];
    writeTour(true);
    nextStop();
}

function nextStop() {
    goTo(tour.shift(), TOUR_TIME);
}

function endTour() {
    clearTimeout(tourTimer);
    tour = [];
    writeTour(false);
}

function writeTour(runs) {
    tourButton.textContent = runs ? "Stop" : "Play";
    tourButton.dataset.runs = runs;
}

tourButton.addEventListener("click", () => {
    if (tourButton.dataset.runs !== "true") return startTour();
    endTour();
    pull = null;
});

// --- Changing a piece ---

function choose(i) {
    if (chosen === i) return;
    endTour();
    chosen = i;
    stage.classList.toggle("has-chosen", i !== null);
    buttons.forEach((button, at) => button.classList.toggle("chosen", at === i));
    writeClasses();
    wake();
}

function change(how, count) {
    const changed = how(pieces[chosen], breakpointAt(width), count);
    setPieces(pieces.with(chosen, changed));
}

function setPieces(next) {
    if (markupOf(next) === markupOf(pieces)) return;
    pieces = next;
    layout.setPieces(pieces);
    hasNewClasses = true;
    needsLayout = true;
    writeClasses();
    wake();
}

// The hand on the piece changes the offset, the hand on its right edge the columns.
function dragPiece(event, i) {
    if (event.button) return;
    const button = buttons[i];
    const isWidth = event.target.className === "grip";
    const at = breakpointAt(width);
    const before = pieces[i];
    const start = event.clientX;
    const column = (pixelsAt(room.stands[i].z + room.stands[i].depth) * room.width) / 12;
    endTour();
    pull = null;
    button.setPointerCapture(event.pointerId);
    const move = ({ clientX }) => {
        const steps = Math.round((clientX - start) / column);
        if (!steps && chosen !== i) return;
        choose(i);
        const next = isWidth ? withColumns(before, at, before.cols[at] + steps) : withOffset(before, at, before.offset[at] + steps);
        setPieces(pieces.with(i, next));
    };
    button.addEventListener("pointermove", move);
    button.addEventListener("lostpointercapture", () => button.removeEventListener("pointermove", move), { once: true });
}

for (const button of editor.querySelectorAll("button")) {
    button.addEventListener("click", () => {
        const { what, step } = button.dataset;
        const at = breakpointAt(width);
        if (what === "cols") change(withColumns, pieces[chosen].cols[at] + Number(step));
        else change(withOffset, pieces[chosen].offset[at] + Number(step));
    });
}

addEventListener("keydown", (event) => {
    if (event.key === "Escape") choose(null);
});

// --- Words and markup ---

function writeClasses() {
    const at = breakpointAt(width);
    pieces.forEach((piece, i) => {
        const offset = piece.offset[at] ? `, offset ${piece.offset[at]}` : "";
        buttons[i].setAttribute("aria-label", `${piece.name}, ${piece.cols[at]} of 12 columns${offset}`);
        buttons[i].setAttribute("aria-pressed", chosen === i);
    });
    if (chosen !== null) {
        const piece = pieces[chosen];
        find(".editor-name").textContent = piece.name;
        find(".editor-classes").replaceChildren(...classNodes(piece, at));
        find("[data-value=cols]").textContent = piece.cols[at];
        find("[data-value=offset]").textContent = piece.offset[at];
        for (const button of editor.querySelectorAll("button")) {
            const next = piece[button.dataset.what][at] + Number(button.dataset.step);
            const most = button.dataset.what === "cols" ? 12 : 12 - piece.cols[at];
            button.disabled = next < (button.dataset.what === "cols" ? 1 : 0) || next > most;
        }
    }
    writeMarkup(at);
}

// The class that counts at this width stands out.
function classNodes(piece, at) {
    const active = activeClasses(piece, at);
    return classesOf(piece).flatMap(({ text }, i) => {
        const node = document.createElement(active.includes(text) ? "strong" : "span");
        node.textContent = text;
        return i ? [" ", node] : [node];
    });
}

function writeMarkup(at) {
    const lines = markupOf(pieces).split("\n").map((text, i) => {
        const line = document.createElement("span");
        line.className = "line";
        const piece = pieces[i - 2];
        if (!piece) line.textContent = `${text}\n`;
        else {
            line.classList.toggle("line--chosen", chosen === i - 2);
            line.append('    <div class="', ...classNodes(piece, at), `">${piece.name}</div>\n`);
        }
        return line;
    });
    find(".markup code").replaceChildren(...lines);
    find(".reset").hidden = pieces === FURNITURE || markupOf(pieces) === markupOf(FURNITURE);
}

find(".reset").addEventListener("click", () => setPieces(FURNITURE));

find(".copy").addEventListener("click", async (event) => {
    const button = event.currentTarget;
    try {
        await navigator.clipboard.writeText(markupOf(pieces));
        button.textContent = "Copied";
    } catch {
        // Without the right to the clipboard the text is marked, ready to copy by hand.
        getSelection().selectAllChildren(find(".markup code"));
        button.textContent = "Selected, copy it now";
    }
    setTimeout(() => { button.textContent = "Copy the markup"; }, 2000);
});

// --- Start ---

function openPainter() {
    painter = drawWithWebgl(canvas, { pageColor: PAGE_COLOR });
    if (!painter) openFlat();
    canvas.addEventListener("webglcontextlost", () => {
        openFlat();
        camera = null;
        paint();
        wake();
    });
}

// A canvas that was asked for WebGL gives no 2D picture any more, so a new one takes its place.
function openFlat() {
    const fresh = canvas.cloneNode();
    canvas.replaceWith(fresh);
    canvas = fresh;
    canvas.addEventListener("pointerdown", () => choose(null));
    painter = drawFlat(canvas, { pageColor: PAGE_COLOR });
    stage.classList.add("flat");
}

function paint() {
    measureTitle();
    paintTitle();
    paintNumbers();
}

function resize() {
    const sharp = Math.min(devicePixelRatio, painter.flat ? 2 : 1.5);
    canvas.width = Math.round(stage.clientWidth * sharp);
    canvas.height = Math.round(stage.clientHeight * sharp);
    last = performance.now();
    moveCamera(0);
    draw();
    wake();
}

async function start() {
    const font = document.fonts.load("800 100px Anybody").catch(() => {});
    layout = await openLayout(find(".layout"), pieces);
    extremes = [WIDEST, 390].map((edge) => layout.read(edge));
    await Promise.race([font, new Promise((done) => setTimeout(done, 1200))]);

    room = createRoom(pieces, { get still() { return still.matches; } });
    measureTitle();
    openPainter();
    const now = performance.now();
    update(now);
    room.step(now);
    paint();
    resize();
    if (painter.isTooSlow(picture())) {
        openFlat();
        camera = null;
        paint();
        resize();
    }
    stage.classList.add("ready");
    new ResizeObserver(resize).observe(stage);
    font.then(() => {
        paint();
        wake();
    });
    canvas.addEventListener("pointerdown", () => choose(null));
    writeTour(false);
    if (!still.matches) tourTimer = setTimeout(startTour, 1200);
}

start();
