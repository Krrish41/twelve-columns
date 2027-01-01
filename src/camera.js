// Looks into the room from the front and above. x is 0 in the middle of the room, z is 0 at the back wall.

const WALL = { height: 300, thick: 14 };
const APRON = 70;       // the strip of floor in front of the furniture, with the numbers of the columns
const NUMBERS = 26;     // from its front edge to the middle of the numbers
const ZOOM = Math.tan((13 * Math.PI) / 180);

const tiltFor = ({ width, height }) => ((width < height ? 54 : 47) * Math.PI) / 180;

// free: the part of the picture that the room may fill, in px.
function fitCamera(size, free, width, depth, flat) {
    const tilt = tiltFor(size);
    const wide = WALL.thick + width / 2;
    const long = depth + APRON;
    const corners = [[-wide, 0, long], [-wide, WALL.height, 0], [-wide, WALL.height, long], [-wide, 0, 0]];
    const aspect = size.width / size.height;

    const look = (far) => {
        const camera = { tilt, far, middle: long / 2, lift: 0, aspect, flat };
        const seen = corners.map((corner) => toScreen(camera, ...corner));
        return { side: Math.max(...seen.map(({ x }) => -x)), low: Math.min(...seen.map(({ y }) => y)), high: Math.max(...seen.map(({ y }) => y)) };
    };
    const roomSide = free.width / size.width;
    const roomHigh = (2 * free.height) / size.height;
    let near = 300;
    let far = 30000;
    for (let i = 0; i < 22; i++) {
        const middle = (near + far) / 2;
        const { side, low, high } = look(middle);
        if (side > roomSide || high - low > roomHigh) near = middle;
        else far = middle;
    }
    return far;
}

// On a wide screen the distance to the front edge stays the same, so that the wall stays under the hand that pulls it.
// A phone has no room to spare, there the camera comes close.
function placeCamera(size, free, width, depth, extremes, flat) {
    // From the middle of the room, where the camera looks, to its front edge.
    const toFront = (room) => ((room.depth + APRON) / 2) * Math.cos(tiltFor(size));
    const fits = extremes.map((room) => ({ far: fitCamera(size, free, room.width, room.depth, flat), front: toFront(room) }));
    const needed = fitCamera(size, free, width, depth, flat);
    const steady = Math.max(...fits.map(({ far, front }) => far - front)) + toFront({ depth });
    const close = needed ** 0.88 * Math.max(...fits.map(({ far }) => far)) ** 0.12;
    const far = Math.max(needed, size.width < size.height ? close : steady);
    const camera = { tilt: tiltFor(size), far, middle: (depth + APRON) / 2, lift: 0, aspect: size.width / size.height, flat };
    const low = toScreen(camera, 0, 0, depth + APRON).y;
    const high = toScreen(camera, 0, WALL.height, 0).y;
    const goal = 1 - (2 * (free.top + free.height / 2)) / size.height;
    camera.lift = goal - (low + high) / 2;
    return camera;
}

// From the room to the picture, both from -1 to 1. flat leaves the perspective out.
function toScreen({ tilt, far, middle, lift, aspect, flat }, x, y, z) {
    const sin = Math.sin(tilt);
    const cos = Math.cos(tilt);
    const up = y * cos - (z - middle) * sin;
    const away = flat ? far : far - y * sin - (z - middle) * cos;
    return { x: x / (away * ZOOM * aspect), y: up / (away * ZOOM) + lift, away };
}

// The same as toScreen, as a matrix for the graphics card.
function viewMatrix({ tilt, far, middle, lift, aspect }) {
    const sin = Math.sin(tilt);
    const cos = Math.cos(tilt);
    const near = far * 0.2;
    const end = far * 3;
    const depthScale = (end + near) / (end - near);
    const depthMove = (-2 * end * near) / (end - near);
    // away = far + middle * cos - y * sin - z * cos
    const away = [0, -sin, -cos, far + middle * cos];
    const up = [0, cos, -sin, middle * sin];
    const rows = [
        [1 / (ZOOM * aspect), 0, 0, 0],
        up.map((value, i) => value / ZOOM + lift * away[i]),
        away.map((value, i) => value * depthScale + (i === 3 ? depthMove : 0)),
        away,
    ];
    return new Float32Array([0, 1, 2, 3].flatMap((column) => rows.map((row) => row[column])));
}

if (typeof module !== "undefined") {
    module.exports = { WALL, APRON, fitCamera, placeCamera, toScreen, viewMatrix };
}
