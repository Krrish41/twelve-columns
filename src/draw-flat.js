// The same room without a graphics card: every part is drawn from the front and from above, without perspective.

function drawFlat(canvas, { pageColor }) {
    const pen = canvas.getContext("2d");
    const signs = [];

    function shadeOf(hex, share) {
        const mixed = [1, 3, 5].map((at) => Math.min(255, Math.round(parseInt(hex.slice(at, at + 2), 16) * share)));
        return `rgb(${mixed.join(" ")})`;
    }

    function draw({ camera, list, width, depth, stands, lettering, chosen }) {
        const at = (x, y, z) => {
            const seen = toScreen(camera, x, y, z);
            return [((seen.x + 1) / 2) * canvas.width, ((1 - seen.y) / 2) * canvas.height];
        };
        const scale = at(1, 0, 0)[0] - at(0, 0, 0)[0];
        const long = depth + APRON;
        // From one corner to the other.
        const area = (color, from, to) => {
            pen.fillStyle = color;
            pen.fillRect(from[0], from[1], to[0] - from[0], to[1] - from[1]);
        };

        pen.fillStyle = pageColor;
        pen.fillRect(0, 0, canvas.width, canvas.height);
        const { height, thick } = WALL;
        const edge = width / 2;
        area("#95252f", at(-edge - thick, height, -thick), at(edge + thick, 0, long));
        area("#ee8ea6", at(-edge, height, 0), at(edge, 0, 0));
        for (let i = 0; i < 12; i++) {
            const left = -edge + (width * i) / 12;
            area(i % 2 ? "#e4533a" : "#d23a2c", at(left, 0, 0), at(left + width / 12, 0, long));
        }
        if (chosen) {
            const column = width / 12;
            pen.globalAlpha = 0.45;
            area("#ffcd80", at(-edge + chosen.from * column, 0, chosen.back), at(-edge + chosen.start * column, 0, chosen.front));
            pen.globalAlpha = 1;
            area("#ffcd80", at(-edge + chosen.start * column, 0, chosen.back), at(-edge + chosen.end * column, 0, chosen.front));
        }
        const [letters, numbers] = signs;
        const from = at(-lettering.width / 2, lettering.bottom + lettering.height, 0);
        const to = at(lettering.width / 2, lettering.bottom, 0);
        pen.drawImage(letters, from[0], from[1], to[0] - from[0], to[1] - from[1]);
        const tall = Math.min(38, (width / 12) * 0.95) * scale;
        const cell = numbers.width / 12;
        for (let i = 0; i < 12; i++) {
            const [x, y] = at(-edge + (width * (i + 0.5)) / 12, 0, depth + APRON / 2);
            pen.drawImage(numbers, i * cell, 0, cell, numbers.height, x - tall / 2, y - tall / 2, tall, tall);
        }

        pen.save();
        pen.beginPath();
        pen.rect(...at(-edge, 0, 0), width * scale, at(0, 0, long)[1] - at(0, 0, 0)[1]);
        pen.clip();
        pen.fillStyle = "rgb(90 10 15 / 0.3)";
        for (const stand of stands) {
            const [x, y] = at(stand.x - edge + 6, 0, stand.z + 6);
            const [right, low] = at(stand.x + stand.width - edge + 10, 0, stand.z + stand.depth + 4);
            pen.beginPath();
            pen.roundRect(x, y, right - x, low - y, 8 * scale);
            pen.fill();
        }
        pen.restore();
        // What is closer to the eye comes later, piece by piece.
        const near = ({ y, z }) => y * Math.sin(camera.tilt) + z * Math.cos(camera.tilt);
        const sorted = list.filter(({ isWall }) => !isWall).sort((a, b) => stands[a.piece].z - stands[b.piece].z || a.piece - b.piece || near(a) - near(b));
        for (const part of sorted) drawPart(part, at, scale);
    }

    function drawPart({ shape, x, y, z, w, h, d, color, radius, taper = 1, turn, glow }, at, scale) {
        const light = glow ? 1.05 : 1;
        if (shape === "round" && radius >= h / 2) {
            const [middleX, middleY] = at(x, y, z);
            const tall = Math.hypot(h * 0.7, d * 0.7) / 2;
            pen.fillStyle = shadeOf(color, 0.96 * light);
            pen.beginPath();
            pen.ellipse(middleX, middleY, (w / 2) * scale, tall * scale, turn ? -turn[2] * Math.cos(turn[1]) : 0, 0, 2 * Math.PI);
            pen.fill();
            return;
        }
        // The front, and above it the upper side.
        const wide = w * Math.max(1, taper);
        const low = at(x - w / 2, y - h / 2, z + d / 2);
        const high = at(x - (w * taper) / 2, y + h / 2, z + (d / 2) * taper);
        const back = at(x - (w * taper) / 2, y + h / 2, z - (d / 2) * taper);
        const soft = Math.min(shape === "round" ? 99 : radius, wide / 2, (d * 0.68) / 2) * scale;
        pen.fillStyle = shadeOf(color, 0.82 * light);
        pen.beginPath();
        if (taper === 1) {
            pen.roundRect(low[0], high[1] - soft, w * scale, low[1] - high[1] + soft, Math.min(soft, (w * scale) / 2));
        } else {
            pen.moveTo(low[0], low[1]);
            pen.lineTo(low[0] + w * scale, low[1]);
            pen.lineTo(high[0] + w * taper * scale, high[1] - soft);
            pen.lineTo(high[0], high[1] - soft);
        }
        pen.fill();
        pen.fillStyle = shadeOf(color, 1.04 * light);
        pen.beginPath();
        pen.roundRect(back[0], back[1], w * taper * scale, Math.max(1, high[1] - back[1]), soft);
        pen.fill();
    }

    return { draw, setSign: (which, picture) => { signs[which] = picture; }, isTooSlow: () => false, flat: true };
}
