// Draws the room with WebGL 2. Every part is a box or a round shape with soft edges,
// and all parts of one shape are drawn in one go.

const SUN = [-0.42, 0.78, 0.46];
const FLOATS = 18;       // numbers for each part
const SHADOW_SIZE = 2048;

const LIGHT = `
    uniform highp sampler2DShadow shadow;
    uniform mat4 sunView;
    uniform vec3 sun, eye, lamp;

    float sunAt(vec3 place, vec3 normal) {
        vec4 seen = sunView * vec4(place + normal * 2.5, 1.0);
        vec3 at = seen.xyz * 0.5 + 0.5;
        if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) return 1.0;
        float light = 0.0;
        for (int i = 0; i < 12; i++) {
            float way = float(i) * 2.4;
            vec2 move = vec2(cos(way), sin(way)) * sqrt((float(i) + 0.5) / 12.0) * 2.6 / ${SHADOW_SIZE}.0;
            light += texture(shadow, vec3(at.xy + move, at.z - 0.0012));
        }
        return light / 12.0;
    }

    vec3 lit(vec3 color, vec3 place, vec3 normal, float gloss, float open) {
        float direct = max(dot(normal, sun), 0.0);
        direct *= direct > 0.0 ? sunAt(place, normal) : 0.0;
        vec3 sky = mix(vec3(0.50, 0.17, 0.15), vec3(0.62, 0.56, 0.62), normal.y * 0.5 + 0.5);
        vec3 light = sky * open + vec3(1.0, 0.90, 0.78) * direct * 1.15;
        vec3 toLamp = lamp - place;
        float far = length(toLamp);
        light += vec3(1.0, 0.62, 0.25) * 0.7 * open * max(dot(normal, toLamp / far), 0.0) / (1.0 + far * far / 9000.0);
        vec3 toEye = normalize(eye - place);
        float shine = pow(max(dot(normal, normalize(sun + toEye)), 0.0), 60.0) * step(0.001, direct);
        float edge = pow(1.0 - max(dot(normal, toEye), 0.0), 4.0);
        return color * light + gloss * (vec3(0.5) * shine + vec3(0.35, 0.2, 0.2) * edge);
    }

    vec3 toScreenColor(vec3 color) {
        color = color * (1.0 + color * 0.10) / (1.0 + color * 0.22);
        return pow(color, vec3(1.0 / 2.2));
    }`;

const PART_VERTEX = `#version 300 es
    layout(location = 0) in vec3 core;
    layout(location = 1) in vec3 way;
    layout(location = 2) in vec3 middle;
    layout(location = 3) in vec3 size;
    layout(location = 4) in vec4 turn;
    layout(location = 5) in vec4 color;
    layout(location = 6) in vec4 look;     // radius, taper, gloss, glow
    uniform mat4 view;
    out vec3 place, normal;
    flat out vec4 paint;
    flat out vec3 finish;

    vec3 turned(vec3 v) { return v + 2.0 * cross(turn.xyz, cross(turn.xyz, v) + turn.w * v); }

    void main() {
        // The corners keep their radius, whatever the size of the part is.
        vec3 radius = min(vec3(look.x), size * 0.5);
        vec3 at = core * (size * 0.5 - radius) + way * radius;
        at.xz *= mix(1.0, look.y, at.y / size.y + 0.5);
        place = middle + turned(at);
        normal = turned(normalize(way / max(radius, 0.01)));
        paint = color;
        finish = look.yzw;
        gl_Position = view * vec4(place, 1.0);
    }`;

const PART_FRAGMENT = `#version 300 es
    precision highp float;
    in vec3 place, normal;
    flat in vec4 paint;
    flat in vec3 finish;
    out vec4 result;
    ${LIGHT}
    void main() {
        vec3 n = normalize(normal);
        // Light reaches less of what is close to the floor. The cut through the walls is dark.
        float open = mix(0.55, 1.0, smoothstep(-10.0, 70.0, place.y + n.y * 30.0));
        vec3 color = paint.rgb;
        if (paint.a > 0.5) {
            if (n.y > 0.7 || (n.z > 0.7 && place.z > 20.0)) color = vec3(0.30, 0.028, 0.035);
            open = mix(0.62, 1.0, smoothstep(0.0, 150.0, place.y)) * 0.93;
        }
        vec3 light = lit(color, place, n, finish.y, open);
        light = mix(light, color * (1.25 + 0.35 * n.y), finish.z * 0.85);
        result = vec4(toScreenColor(light), 1.0);
    }`;

const SHADOW_FRAGMENT = `#version 300 es
    precision mediump float;
    void main() {}`;

// Floor, the letters on the back wall, and the ground outside.
const PLANE_VERTEX = `#version 300 es
    layout(location = 0) in vec2 corner;
    uniform mat4 view;
    uniform vec3 start, alongX, alongY;
    out vec3 place;
    out vec2 spot;
    void main() {
        spot = corner;
        place = start + alongX * corner.x + alongY * corner.y;
        gl_Position = view * vec4(place, 1.0);
    }`;

const PLANE_FRAGMENT = `#version 300 es
    precision highp float;
    in vec3 place;
    in vec2 spot;
    out vec4 result;
    uniform int kind;
    uniform vec3 pageColor;
    uniform vec2 room;            // width and depth of the floor
    uniform vec4 feet[${FURNITURE.length}];         // left, right, back, front of each piece
    uniform float lifted[${FURNITURE.length}];
    uniform vec2 row;             // back and front of the strips that shine
    uniform float glow[12];
    uniform vec2 offset;          // the columns that an offset leaves free
    uniform vec4 landing;         // first column, end, back and front of the place where a piece would land
    uniform vec4 arrow;           // x and z of its middle, half its length with the direction, and how strong it is
    uniform sampler2D letters, numbers;
    ${LIGHT}

    void main() {
        if (kind == 0) {
            float near = smoothstep(260.0, 0.0, length(max(abs(place.xz - vec2(0.0, room.y * 0.5)) - room * 0.5, 0.0)));
            float dark = (1.0 - sunAt(place, vec3(0.0, 1.0, 0.0))) * 0.42 * near;
            result = vec4(pageColor * (1.0 - dark * vec3(0.75, 1.0, 0.9)), 1.0);
            return;
        }
        if (kind == 1) {
            float ink = texture(letters, vec2(spot.x, 1.0 - spot.y)).a;
            vec3 light = lit(vec3(0.30, 0.028, 0.035), place, vec3(0.0, 0.0, 1.0), 0.0, 0.95);
            result = vec4(toScreenColor(light), 1.0) * ink;
            return;
        }
        float column = spot.x * 12.0;
        float index = floor(min(column, 11.999));
        vec3 color = mix(vec3(0.62, 0.035, 0.028), vec3(0.76, 0.085, 0.045), mod(index, 2.0));
        float soft = fwidth(column);
        float line = min(fract(column), 1.0 - fract(column)) * room.x / 12.0;
        color *= 1.0 - 0.35 * (1.0 - smoothstep(0.4, 1.4 + soft * 20.0, line));

        vec3 mark = vec3(1.0, 0.60, 0.22);
        if (place.z > row.x && place.z < row.y) {
            float stripes = smoothstep(0.4, 0.6, abs(fract((place.x + place.z) / 26.0) - 0.5) * 2.0);
            color = mix(color, mark, column > offset.x && column < offset.y ? 0.55 * stripes : glow[int(index)]);
        }
        if (landing.w > 0.0) {
            vec2 inside = vec2(min(column - landing.x, landing.y - column) * room.x / 12.0, min(place.z - landing.z, landing.w - place.z));
            float edge = min(inside.x, inside.y);
            color = mix(color, vec3(1.0, 0.90, 0.80), smoothstep(0.0, 1.5, edge) * (1.0 - smoothstep(6.0, 7.5, edge)));
        }
        vec2 tip = vec2((place.x - arrow.x) * sign(arrow.z), abs(place.z - arrow.y));
        float half_ = abs(arrow.z);
        float shaft = max(tip.y - 5.5, abs(tip.x + 10.0) - half_ + 10.0);
        float head = max(tip.y - (half_ - tip.x) * 0.72, half_ - 28.0 - tip.x);
        color = mix(color, vec3(1.0, 0.72, 0.24), arrow.w * (1.0 - smoothstep(-0.8, 0.8, min(shaft, head))));

        // The numbers stand in front of the furniture.
        vec2 cell = vec2((fract(column) - 0.5) * room.x / 12.0, place.z - room.y + ${NUMBERS.toFixed(1)});
        float tall = min(38.0, room.x / 12.0 * 0.95);
        vec2 onSign = cell / tall + 0.5;
        if (onSign.x > 0.0 && onSign.x < 1.0 && onSign.y > 0.0 && onSign.y < 1.0) {
            float ink = textureGrad(numbers, vec2((index + onSign.x) / 12.0, onSign.y), dFdx(vec2(place.x, 0.0)) / tall / 12.0, vec2(0.0, dFdy(place.z) / tall)).a;
            color = mix(color, vec3(1.0, 0.72, 0.62), ink);
        }

        float open = 1.0;
        for (int i = 0; i < ${FURNITURE.length}; i++) {
            vec2 middle = vec2(feet[i].x + feet[i].y, feet[i].z + feet[i].w) * 0.5;
            vec2 reach = vec2(feet[i].y - feet[i].x, feet[i].w - feet[i].z) * 0.5;
            float far = length(max(abs(place.xz - middle) - reach + 8.0, 0.0));
            open *= 1.0 - 0.5 * exp(-far / (16.0 + lifted[i] * 0.4)) / (1.0 + lifted[i] * 0.05);
        }
        float wall = min(min(place.x + room.x * 0.5, room.x * 0.5 - place.x), place.z);
        open *= 0.72 + 0.28 * smoothstep(0.0, 70.0, wall);
        result = vec4(toScreenColor(lit(color, place, vec3(0.0, 1.0, 0.0), 0.12, open)), 1.0);
    }`;

const linear = new Map();
function toLinear(hex) {
    if (!linear.has(hex)) linear.set(hex, [1, 3, 5].map((at) => (parseInt(hex.slice(at, at + 2), 16) / 255) ** 2.2));
    return linear.get(hex);
}

// Some browsers draw WebGL on the processor if there is no graphics card. The page would hang.
function drawsOnProcessor(gl) {
    const names = gl.getExtension("WEBGL_debug_renderer_info");
    return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}

function drawWithWebgl(canvas, { pageColor }) {
    const gl = canvas.getContext("webgl2", { antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
    if (!gl || drawsOnProcessor(gl)) return null;

    const parts = createProgram(gl, PART_VERTEX, PART_FRAGMENT);
    const shadows = createProgram(gl, PART_VERTEX, SHADOW_FRAGMENT);
    const planes = createProgram(gl, PLANE_VERTEX, PLANE_FRAGMENT);
    const shapes = { box: createShape(gl, boxCorners()), round: createShape(gl, roundCorners()) };
    const square = gl.createVertexArray();
    gl.bindVertexArray(square);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const shadowMap = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, shadowMap);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
    for (const [name, value] of [["MIN_FILTER", gl.LINEAR], ["MAG_FILTER", gl.LINEAR], ["WRAP_S", gl.CLAMP_TO_EDGE], ["WRAP_T", gl.CLAMP_TO_EDGE],
        ["COMPARE_MODE", gl.COMPARE_REF_TO_TEXTURE]]) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${name}`], value);
    const shadowFrame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFrame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowMap, 0);

    const signs = [1, 2].map((unit) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        const sharp = gl.getExtension("EXT_texture_filter_anisotropic");
        if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
        return unit;
    });
    // The letters were painted onto a 2D canvas.
    function setSign(which, picture) {
        gl.activeTexture(gl.TEXTURE0 + signs[which]);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
        gl.generateMipmap(gl.TEXTURE_2D);
    }

    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    const page = toLinear(pageColor).map((value) => value ** (1 / 2.2));

    function draw(picture) {
        const { camera, list, width, depth, stands, lettering, marks, arrow } = picture;
        for (const name of ["box", "round"]) fillShape(gl, shapes[name], list.filter(({ shape }) => shape === name));
        const sunView = viewFromSun(width, depth);

        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFrame);
        gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.useProgram(shadows.program);
        gl.uniformMatrix4fv(shadows.at("view"), false, sunView);
        gl.disable(gl.CULL_FACE);
        drawShapes();
        gl.enable(gl.CULL_FACE);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(...page, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const view = viewMatrix(camera);
        const lampStand = stands.find(({ id }) => id === "lamp");
        for (const use of [parts, planes]) {
            gl.useProgram(use.program);
            gl.uniformMatrix4fv(use.at("view"), false, view);
            gl.uniformMatrix4fv(use.at("sunView"), false, sunView);
            gl.uniform1i(use.at("shadow"), 0);
            gl.uniform3fv(use.at("sun"), SUN.map((value) => value / Math.hypot(...SUN)));
            gl.uniform3f(use.at("eye"), 0, camera.far * Math.sin(camera.tilt), camera.middle + camera.far * Math.cos(camera.tilt));
            gl.uniform3f(use.at("lamp"), lampStand.x + lampStand.width / 2 - width / 2, lampStand.y + 140, lampStand.z + 38);
        }

        gl.useProgram(planes.program);
        gl.bindVertexArray(square);
        gl.disable(gl.CULL_FACE);
        const long = depth + APRON;
        const plane = (kind, start, alongX, alongY) => {
            gl.uniform1i(planes.at("kind"), kind);
            gl.uniform3f(planes.at("start"), ...start);
            gl.uniform3f(planes.at("alongX"), ...alongX);
            gl.uniform3f(planes.at("alongY"), ...alongY);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        };
        gl.uniform3f(planes.at("pageColor"), ...page);
        gl.uniform2f(planes.at("room"), width, long);
        gl.uniform4fv(planes.at("feet"), stands.flatMap(({ x, z, width: w, depth: d }) => [x - width / 2, x + w - width / 2, z, z + d]));
        gl.uniform1fv(planes.at("lifted"), stands.map(({ y }) => y));
        gl.uniform2f(planes.at("row"), marks?.back ?? 0, marks?.front ?? 0);
        gl.uniform1fv(planes.at("glow"), marks?.glow ?? Array(12).fill(0));
        gl.uniform2f(planes.at("offset"), marks?.offset?.from ?? 0, marks?.offset?.start ?? 0);
        const { landing } = marks ?? {};
        gl.uniform4f(planes.at("landing"), ...(landing ? [landing.start, landing.end, landing.back, landing.front] : [0, 0, 0, 0]));
        gl.uniform4f(planes.at("arrow"), ...(arrow ? [arrow.x, arrow.z, arrow.half * arrow.way, arrow.level] : [0, 0, 1, 0]));
        gl.uniform1i(planes.at("letters"), 1);
        gl.uniform1i(planes.at("numbers"), 2);
        plane(2, [-width / 2, 0, 0], [width, 0, 0], [0, 0, long]);
        plane(0, [-6000, -16.5, -3000], [12000, 0, 0], [0, 0, 8000]);

        gl.useProgram(parts.program);
        gl.enable(gl.CULL_FACE);
        drawShapes();

        gl.useProgram(planes.program);
        gl.bindVertexArray(square);
        gl.disable(gl.CULL_FACE);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        plane(1, [-lettering.width / 2, lettering.bottom, 0.6], [lettering.width, 0, 0], [0, lettering.height, 0]);
        gl.disable(gl.BLEND);
        gl.enable(gl.CULL_FACE);
    }

    function drawShapes() {
        for (const shape of Object.values(shapes)) {
            gl.bindVertexArray(shape.array);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, shape.corners, shape.count);
        }
    }

    // Draws without waiting for the screen, because a covered window gets only one frame each second.
    // Reading a pixel waits until the picture is finished. The first one also prepares everything.
    function isTooSlow(picture) {
        const pixel = new Uint8Array(4);
        const times = [0, 1, 2, 3].map(() => {
            const start = performance.now();
            draw(picture);
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            return performance.now() - start;
        });
        return Math.min(...times.slice(1)) >= 80;
    }

    return { draw, setSign, isTooSlow, flat: false };
}

// The sun sees the whole room as a flat picture, like a map.
function viewFromSun(width, depth) {
    const length = Math.hypot(...SUN);
    const back = SUN.map((value) => value / length);
    const right = [back[2], 0, -back[0]].map((value) => value / Math.hypot(back[0], back[2]));
    const up = [back[1] * right[2], back[2] * right[0] - back[0] * right[2], -back[1] * right[0]];
    const x = width / 2 + WALL.thick + 30;
    const corners = [-x, x].flatMap((cx) => [-16, WALL.height + 130].flatMap((cy) => [-20, depth + APRON + 30].map((cz) => [cx, cy, cz])));
    const rows = [right, up, back.map((value) => -value)].map((axis) => {
        const seen = corners.map((corner) => corner.reduce((sum, value, i) => sum + value * axis[i], 0));
        const low = Math.min(...seen);
        const scale = 2 / (Math.max(...seen) - low);
        return [...axis.map((value) => value * scale), -low * scale - 1];
    });
    rows.push([0, 0, 0, 1]);
    return new Float32Array([0, 1, 2, 3].flatMap((column) => rows.map((row) => row[column])));
}

// A cube whose corners are rounded in the shader: core says which corner, way the direction of the surface.
function boxCorners() {
    const steps = [-1, 1].flatMap((side) => [0, 0.5, 1].map((part) => ({ core: side, slope: Math.tan((side < 0 ? part - 1 : part) * Math.PI / 4) })));
    const corners = [];
    for (let axis = 0; axis < 3; axis++) {
        for (const side of [-1, 1]) {
            const at = (i, j) => {
                const core = [0, 0, 0];
                const way = [0, 0, 0];
                core[axis] = way[axis] = side;
                core[(axis + 1) % 3] = steps[i].core;
                core[(axis + 2) % 3] = steps[j].core;
                way[(axis + 1) % 3] = steps[i].slope;
                way[(axis + 2) % 3] = steps[j].slope;
                const length = Math.hypot(...way);
                return [...core, ...way.map((value) => value / length)];
            };
            for (let i = 0; i < 5; i++) {
                for (let j = 0; j < 5; j++) {
                    const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
                    corners.push(...(side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat());
                }
            }
        }
    }
    return new Float32Array(corners);
}

function roundCorners() {
    const around = 28;
    const rings = [];
    for (const side of [-1, 1]) {
        const ring = [0, 1, 2, 3, 4].map((i) => ({ side, slope: (side * i * Math.PI) / 8 }));
        rings.push(...(side < 0 ? ring.reverse() : ring));
    }
    const at = (ring, i) => {
        const way = (i / around) * 2 * Math.PI;
        const flat = Math.cos(ring.slope);
        return [Math.cos(way), ring.side, Math.sin(way), Math.cos(way) * flat, Math.sin(ring.slope), Math.sin(way) * flat];
    };
    const corners = [];
    for (let i = 0; i < around; i++) {
        for (let j = 0; j < rings.length - 1; j++) {
            const [a, b, c, d] = [at(rings[j], i), at(rings[j], i + 1), at(rings[j + 1], i + 1), at(rings[j + 1], i)];
            corners.push(...a, ...c, ...b, ...a, ...d, ...c);
        }
        for (const side of [-1, 1]) {
            const middle = [0, side, 0, 0, side, 0];
            const edge = side < 0 ? [at(rings[0], i), at(rings[0], i + 1)] : [at(rings.at(-1), i + 1), at(rings.at(-1), i)];
            corners.push(...middle, ...edge[0], ...edge[1]);
        }
    }
    return new Float32Array(corners);
}

function createShape(gl, corners) {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, corners, gl.STATIC_DRAW);
    for (const [place, start] of [[0, 0], [1, 3]]) {
        gl.enableVertexAttribArray(place);
        gl.vertexAttribPointer(place, 3, gl.FLOAT, false, 24, start * 4);
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    for (const [place, length, start] of [[2, 3, 0], [3, 3, 3], [4, 4, 6], [5, 4, 10], [6, 4, 14]]) {
        gl.enableVertexAttribArray(place);
        gl.vertexAttribPointer(place, length, gl.FLOAT, false, FLOATS * 4, start * 4);
        gl.vertexAttribDivisor(place, 1);
    }
    return { array, buffer, corners: corners.length / 6, count: 0, room: 0, numbers: null };
}

function fillShape(gl, shape, list) {
    shape.count = list.length;
    if (list.length > shape.room) {
        shape.room = Math.ceil(list.length * 1.5);
        shape.numbers = new Float32Array(shape.room * FLOATS);
    }
    let at = 0;
    for (const part of list) {
        const { numbers } = shape;
        const turn = quaternion(part.turn, part.lean);
        const color = toLinear(part.color);
        for (const value of [part.x, part.y, part.z, part.w, part.h, part.d, ...turn, ...color, part.isWall ? 1 : 0,
            part.radius, part.taper ?? 1, part.gloss ?? 0.08, part.glow ?? 0]) numbers[at++] = value;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, shape.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, shape.numbers.subarray(0, at), gl.DYNAMIC_DRAW);
}

// First around z, then x, then y. lean is the tilt of the whole piece while it is carried.
function quaternion([x, y, z] = [0, 0, 0], lean = 0) {
    const [sx, cx, sy, cy, sz, cz] = [x, y, z].flatMap((angle) => [Math.sin(angle / 2), Math.cos(angle / 2)]);
    const q = [cy * sx * cz + sy * cx * sz, sy * cx * cz - cy * sx * sz, cy * cx * sz - sy * sx * cz, cy * cx * cz + sy * sx * sz];
    if (!lean) return q;
    const [s, c] = [Math.sin(lean / 2), Math.cos(lean / 2)];
    return [c * q[0] - s * q[1], c * q[1] + s * q[0], c * q[2] + s * q[3], c * q[3] - s * q[2]];
}

function createProgram(gl, vertex, fragment) {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    const places = new Map();
    return {
        program,
        at(name) {
            if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
            return places.get(name);
        },
    };
}
