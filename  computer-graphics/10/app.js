const models = {
    cube: {
        vertices: [
            {x: -1, y: -1, z: -1}, {x: 1, y: -1, z: -1},
            {x: 1, y: 1, z: -1}, {x: -1, y: 1, z: -1},
            {x: -1, y: -1, z: 1}, {x: 1, y: -1, z: 1},
            {x: 1, y: 1, z: 1}, {x: -1, y: 1, z: 1}
        ],
        edges: [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6],
            [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]],
        faces: [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4],
            [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]]
    },
    pyramid: {
        vertices: [
            {x: -1.5, y: -1, z: -1}, {x: 1.5, y: -1, z: -1},
            {x: 1.5, y: -1, z: 1}, {x: -1.5, y: -1, z: 1},
            {x: 0, y: 1.5, z: 0}
        ],
        edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 4], [2, 4], [3, 4]],
        faces: [[0, 1, 2, 3], [0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0]]
    }
};
const canvas = document.querySelector('#canvas');
const ctx = canvas.getContext('2d');
const message = document.querySelector('#message');
const vertexSelect = document.querySelector('#vertex');
const near = 0.1;
const orthoScale = 75;
let playing = false;
let lastTime = null;

function translation3D(tx, ty, tz) {
    return [[1, 0, 0, tx], [0, 1, 0, ty], [0, 0, 1, tz], [0, 0, 0, 1]];
}
function scaling3D(sx, sy, sz) {
    return [[sx, 0, 0, 0], [0, sy, 0, 0], [0, 0, sz, 0], [0, 0, 0, 1]];
}
function rotationX(degrees) {
    const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return [[1, 0, 0, 0], [0, c, -s, 0], [0, s, c, 0], [0, 0, 0, 1]];
}
function rotationY(degrees) {
    const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return [[c, 0, s, 0], [0, 1, 0, 0], [-s, 0, c, 0], [0, 0, 0, 1]];
}
function rotationZ(degrees) {
    const a = degrees * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return [[c, -s, 0, 0], [s, c, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
}
function multiply4(a, b) {
    const result = Array.from({length: 4}, () => [0, 0, 0, 0]);
    for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
            for (let k = 0; k < 4; k++) result[i][j] += a[i][k] * b[k][j];
        }
    }
    return result;
}
function transform3D(matrix, point) {
    const v = [point.x, point.y, point.z, 1];
    const r = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) r[i] += matrix[i][j] * v[j];
    }
    return {x: r[0], y: r[1], z: r[2], w: r[3]};
}

function projectOrtho(point) {
    return {x: canvas.width / 2 + point.x * orthoScale,
        y: canvas.height / 2 - point.y * orthoScale};
}
function projectPerspective(point, focal) {
    if (point.z < near) return null;
    return {x: canvas.width / 2 + focal * point.x / point.z,
        y: canvas.height / 2 - focal * point.y / point.z};
}
function clipEdgeNear(a, b) {
    const inA = a.z >= near, inB = b.z >= near;
    if (!inA && !inB) return null;
    if (inA && inB) return [a, b];
    const t = (near - a.z) / (b.z - a.z);
    const cut = {x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: near};
    return inA ? [a, cut] : [cut, b];
}
function number(value) { return Number(value.toFixed(3)).toString(); }

function sub(a, b) { return {x: a.x - b.x, y: a.y - b.y, z: a.z - b.z}; }
function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
function cross(a, b) {
    return {x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z,
        z: a.x * b.y - a.y * b.x};
}
function normalize(v) {
    const length = Math.hypot(v.x, v.y, v.z);
    return length < 1e-12 ? null : {x: v.x / length, y: v.y / length, z: v.z / length};
}
function faceNormal(a, b, c) { return normalize(cross(sub(b, a), sub(c, a))); }
function lambert(n, light, ambient = 0.15, strength = 0.85) {
    const nn = normalize(n), ll = normalize(light);
    if (!nn || !ll) return ambient;
    return Math.max(0, Math.min(1, ambient + strength * Math.max(0, dot(nn, ll))));
}
function shadeColor(rgb, intensity) {
    return rgb.map(value => Math.round(Math.max(0, Math.min(255, value * intensity))));
}
function averagedNormals(points, triangles) {
    const sums = points.map(() => ({x: 0, y: 0, z: 0}));
    for (const {indices: [ia, ib, ic]} of triangles) {
        const n = cross(sub(points[ib], points[ia]), sub(points[ic], points[ia]));
        for (const id of [ia, ib, ic]) {
            sums[id].x += n.x; sums[id].y += n.y; sums[id].z += n.z;
        }
    }
    return sums.map(normalize);
}
function intensityAt(w, a, b, c, perspective) {
    if (!perspective) return w.wa * a.intensity + w.wb * b.intensity + w.wc * c.intensity;
    const den = w.wa / a.z + w.wb / b.z + w.wc / c.z;
    if (den <= 0) return null;
    return (w.wa * a.intensity / a.z + w.wb * b.intensity / b.z +
        w.wc * c.intensity / c.z) / den;
}

function modelTriangles(model) {
    return model.faces.flatMap((face, faceIndex) =>
        Array.from({length: face.length - 2}, (_, i) =>
            { return {indices: [face[0], face[i + 1], face[i + 2]], faceIndex}; }));
}
function edge(a, b, p) {
    return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}
function barycentric(a, b, c, p) {
    const area = edge(a, b, c);
    if (Math.abs(area) < 1e-12) return null;
    return {wa: edge(b, c, p) / area, wb: edge(c, a, p) / area,
        wc: edge(a, b, p) / area};
}
function depthAt(w, a, b, c, perspective) {
    if (!perspective) return w.wa * a.z + w.wb * b.z + w.wc * c.z;
    return 1 / (w.wa / a.z + w.wb / b.z + w.wc / c.z);
}
function putPixel(pixels, width, x, y, color) {
    const offset = 4 * (y * width + x);
    pixels[offset] = color[0]; pixels[offset + 1] = color[1];
    pixels[offset + 2] = color[2]; pixels[offset + 3] = 255;
}
function rasterTriangle(a, b, c, color, image, depth, perspective, gouraud = false) {
    const left = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
    const right = Math.min(image.width - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
    const top = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
    const bottom = Math.min(image.height - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
    let passed = 0;
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
        const w = barycentric(a, b, c, {x: x + 0.5, y: y + 0.5});
        if (!w) return passed;
        if (w.wa < -1e-9 || w.wb < -1e-9 || w.wc < -1e-9) continue;
        const z = depthAt(w, a, b, c, perspective);
        const index = y * image.width + x;
        if (Number.isFinite(z) && z > 0 && z < depth[index]) {
            const intensity = gouraud ? intensityAt(w, a, b, c, perspective) : null;
            if (gouraud && intensity === null) continue;
            depth[index] = z;
            putPixel(image.data, image.width, x, y,
                gouraud ? shadeColor(color, intensity) : color);
            passed++;
        }
    }
    return passed;
}
function cutNear(a, b, nearValue) {
    const t = (nearValue - a.z) / (b.z - a.z);
    const result = {x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: nearValue};
    if (a.intensity !== undefined) result.intensity = a.intensity + t * (b.intensity - a.intensity);
    return result;
}
function clipPolygonNear(vertices, nearValue) {
    const output = [];
    for (let i = 0; i < vertices.length; i++) {
        const a = vertices[i], b = vertices[(i + 1) % vertices.length];
        const inA = a.z >= nearValue, inB = b.z >= nearValue;
        if (inA && inB) output.push(b);
        else if (inA && !inB) output.push(cutNear(a, b, nearValue));
        else if (!inA && inB) output.push(cutNear(a, b, nearValue), b);
    }
    return output;
}
function triangulateFan(points) {
    const result = [];
    for (let i = 1; i + 1 < points.length; i++) result.push([points[0], points[i], points[i + 1]]);
    return result;
}
function rgb(hex) { return [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); }
function solidColors() {
    return [rgb(document.querySelector('#face-color-1').value),
        rgb(document.querySelector('#face-color-2').value),
        [244, 184, 85], [112, 194, 153], [153, 122, 205], [93, 181, 206]];
}
function renderSolid(model, points, project, perspective) {
    const image = ctx.createImageData(canvas.width, canvas.height);
    const depth = new Float64Array(canvas.width * canvas.height);
    depth.fill(Infinity);
    for (let i = 0; i < image.data.length; i += 4) {
        image.data[i] = 251; image.data[i + 1] = 252;
        image.data[i + 2] = 255; image.data[i + 3] = 255;
    }
    const colors = solidColors();
    const ambient = Number(document.querySelector('#ambient').value);
    const strength = Number(document.querySelector('#strength').value);
    const light = {x: Number(document.querySelector('#light-x').value),
        y: Number(document.querySelector('#light-y').value), z: Number(document.querySelector('#light-z').value)};
    const gouraud = document.querySelector('#shading').value === 'gouraud';
    const smooth = document.querySelector('#normals').value === 'smooth';
    const trianglesOfModel = modelTriangles(model);
    const smoothNormals = smooth ? averagedNormals(points, trianglesOfModel) : null;
    let triangles = 0, pixels = 0;
    let diagnostic = '';
    for (const face of trianglesOfModel) {
        const [ia, ib, ic] = face.indices;
        const n = faceNormal(points[ia], points[ib], points[ic]);
        if (!n) continue;
        const intensity = lambert(n, light, ambient, strength);
        const baseColor = colors[face.faceIndex];
        if (!diagnostic) {
            const lightUnit = normalize(light);
            const product = lightUnit ? dot(n, lightUnit) : 0;
            diagnostic = `Грань 1: N=(${number(n.x)}, ${number(n.y)}, ${number(n.z)}); ` +
                `N·L=${number(product)}; I=${number(intensity)}; RGB=${shadeColor(baseColor, intensity).join(', ')}`;
        }
        const vertices = face.indices.map(i => ({...points[i], intensity:
            gouraud && smooth ? lambert(smoothNormals[i], light, ambient, strength) : intensity}));
        const clipped = clipPolygonNear(vertices, near);
        for (const tri of triangulateFan(clipped)) {
            const projected = tri.map(p => ({...project(p), z: p.z, intensity: p.intensity}));
            triangles++;
            pixels += rasterTriangle(...projected,
                gouraud ? baseColor : shadeColor(baseColor, intensity), image, depth, perspective, gouraud);
        }
    }
    ctx.putImageData(image, 0, 0);
    document.querySelector('#lighting-info').textContent = diagnostic;
    return {triangles, pixels};
}
function depthDemo() {
    const triangle = z => [{x: 20, y: 20, z}, {x: 80, y: 20, z}, {x: 50, y: 80, z}];
    const results = [];
    for (const order of [[6, 3], [3, 6]]) {
        const image = ctx.createImageData(100, 100);
        const depth = new Float64Array(10000); depth.fill(Infinity);
        for (const z of order) rasterTriangle(...triangle(z), z === 3 ? [255, 0, 0] : [0, 0, 255], image, depth, true);
        const index = 4 * (40 * 100 + 50);
        results.push([...image.data.slice(index, index + 3)].join(','));
    }
    return results[0] === results[1] && results[0] === '255,0,0';
}

function updateVertexOptions() {
    const count = models[document.querySelector('#model').value].vertices.length;
    vertexSelect.replaceChildren();
    for (let i = 0; i < count; i++) {
        const option = document.createElement('option');
        option.value = i;
        option.textContent = 'P' + i;
        vertexSelect.append(option);
    }
}

function drawScene() {
    const ids = ['rx', 'ry', 'rz', 'scale', 'distance', 'focal'];
    const values = ids.map(id => document.querySelector('#' + id).valueAsNumber);
    if (!values.every(Number.isFinite) || values[3] <= 0 || values[5] <= 0) {
        message.textContent = 'Введите числа; масштаб и f должны быть больше нуля.';
        return;
    }
    const lighting = ['ambient', 'strength', 'light-x', 'light-y', 'light-z']
        .map(id => document.querySelector('#' + id).valueAsNumber);
    if (!lighting.every(Number.isFinite) || lighting[0] < 0 || lighting[0] > 1 ||
        lighting[1] < 0 || lighting[1] > 1 || Math.hypot(...lighting.slice(2)) < 1e-12) {
        message.textContent = 'Ambient и strength: 0–1; направление света должно быть ненулевым.';
        return;
    }
    message.textContent = '';
    const [rx, ry, rz, scale, distance, focal] = values;
    const matrix = multiply4(translation3D(0, 0, distance),
        multiply4(rotationZ(rz), multiply4(rotationY(ry),
            multiply4(rotationX(rx), scaling3D(scale, scale, scale)))));
    const model = models[document.querySelector('#model').value];
    const points = model.vertices.map(point => transform3D(matrix, point));
    const perspective = document.querySelector('#projection').value === 'perspective';
    const project = point => perspective ? projectPerspective(point, focal) : projectOrtho(point);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (document.querySelector('#mode').value === 'solid') {
        const stats = renderSolid(model, points, project, perspective);
        document.querySelector('#stats').textContent =
            `После отсечения: ${stats.triangles} треугольников; проверку глубины прошли ${stats.pixels} пикселей`;
    } else {
        document.querySelector('#lighting-info').textContent = '';
        ctx.strokeStyle = '#245fd2';
        ctx.lineWidth = 2;
        for (const [i, j] of model.edges) {
            const segment = clipEdgeNear(points[i], points[j]);
            if (!segment) continue;
            const a = project(segment[0]), b = project(segment[1]);
            if (!a || !b) continue;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
        document.querySelector('#stats').textContent = 'Каркасный режим';
    }

    const index = Number(vertexSelect.value);
    const original = model.vertices[index], transformed = points[index];
    const screen = transformed.z >= near ? project(transformed) : null;
    const table = document.querySelector('#vertex-table');
    table.replaceChildren();
    for (const [label, point] of [['Исходная', original], ['После матрицы', transformed]]) {
        const row = document.createElement('tr');
        for (const value of [label, number(point.x), number(point.y), number(point.z)]) {
            const cell = document.createElement('td');
            cell.textContent = value;
            row.append(cell);
        }
        table.append(row);
    }
    document.querySelector('#screen-point').textContent = screen
        ? `На экране: (${number(screen.x)}, ${number(screen.y)})`
        : 'На экране: невидима';
    const matrixTable = document.querySelector('#matrix');
    matrixTable.replaceChildren();
    for (const values of matrix) {
        const row = document.createElement('tr');
        for (const value of values) {
            const cell = document.createElement('td');
            cell.textContent = number(value);
            row.append(cell);
        }
        matrixTable.append(row);
    }
}

function frame(time) {
    if (playing && lastTime !== null) {
        const ry = document.querySelector('#ry');
        ry.value = Number(ry.value) + 30 * (time - lastTime) / 1000;
        drawScene();
    }
    lastTime = time;
    requestAnimationFrame(frame);
}

document.querySelector('#model').addEventListener('change', () => {
    updateVertexOptions();
    drawScene();
});
for (const id of ['mode', 'projection', 'rx', 'ry', 'rz', 'scale', 'distance', 'focal',
    'vertex', 'face-color-1', 'face-color-2', 'shading', 'normals', 'ambient',
    'strength', 'light-x', 'light-y', 'light-z']) {
    document.querySelector('#' + id).addEventListener('input', drawScene);
}
document.querySelector('#play').addEventListener('click', event => {
    playing = !playing;
    lastTime = null;
    event.target.textContent = playing ? 'Пауза' : 'Вращать';
});
document.querySelector('#reset').addEventListener('click', () => {
    playing = false;
    lastTime = null;
    document.querySelector('#play').textContent = 'Вращать';
    const defaults = {rx: 20, ry: 30, rz: 0, scale: 1, distance: 5, focal: 220};
    for (const [id, value] of Object.entries(defaults)) document.querySelector('#' + id).value = value;
    document.querySelector('#model').value = 'cube';
    document.querySelector('#projection').value = 'perspective';
    document.querySelector('#mode').value = 'solid';
    document.querySelector('#face-color-1').value = '#e05b50';
    document.querySelector('#face-color-2').value = '#4778c7';
    document.querySelector('#shading').value = 'flat';
    document.querySelector('#normals').value = 'hard';
    for (const [id, value] of Object.entries({ambient: 0.15, strength: 0.85,
        'light-x': -1, 'light-y': 1, 'light-z': -1})) document.querySelector('#' + id).value = value;
    document.querySelector('#demo-result').textContent = '';
    updateVertexOptions();
    drawScene();
});
document.querySelector('#depth-demo').addEventListener('click', () => {
    document.querySelector('#demo-result').textContent = depthDemo()
        ? 'Успех: ближний красный треугольник виден в обоих порядках'
        : 'Ошибка проверки Z-буфера';
});

updateVertexOptions();
drawScene();
requestAnimationFrame(frame);
