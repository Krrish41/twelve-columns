// Asks Bootstrap where the furniture stands. Its breakpoints look at the width of the window,
// so the real markup lies in a hidden frame, and the frame gets the width of the room.

function openLayout(frame, pieces) {
    const heights = pieces.map(({ depth }, i) => `.row > :nth-child(${i + 1}) { height: ${depth + PATH}px }`).join("\n");
    return new Promise((done, fail) => {
        frame.addEventListener("error", fail);
        frame.addEventListener("load", () => done(createLayout(frame)), { once: true });
        frame.srcdoc = `<!DOCTYPE html><html lang="en"><head><title>The markup of the room</title>
            <link rel="stylesheet" href="vendor/bootstrap-grid.min.css">
            <style>* { box-sizing: border-box } body { margin: 0; overflow: hidden }\n${heights}</style></head><body>${markupOf(pieces)}</body></html>`;
    });
}

function createLayout(frame) {
    const page = frame.contentDocument;
    const elements = [...page.querySelector(".row").children];

    return {
        setPieces(pieces) {
            pieces.forEach((piece, i) => {
                elements[i].className = classesOf(piece).map(({ text }) => text).join(" ");
            });
        },
        // Everything in px, measured from the left back corner of the room. Without the padding of the column and the path.
        read(width) {
            frame.style.width = `${width}px`;
            const room = page.querySelector(".container-fluid").getBoundingClientRect();
            const places = elements.map((element) => {
                const { left, right, top, height } = element.getBoundingClientRect();
                const { paddingLeft, paddingRight } = frame.contentWindow.getComputedStyle(element);
                const x = left + parseFloat(paddingLeft);
                return { x, z: top, width: right - parseFloat(paddingRight) - x, depth: height - PATH };
            });
            // Sometimes the frame still has its old width at this moment. Then the page has to ask again.
            return { width: room.width, depth: room.height, places, isLate: Math.abs(room.width - width) > 1 };
        },
    };
}
