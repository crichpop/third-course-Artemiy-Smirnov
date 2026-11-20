// ЛР8: вершины и рёбра хранятся отдельно и не меняются при перерисовке.
const models = {
    cube: {
        vertices: [
            {x: -1, y: -1, z: -1}, {x: 1, y: -1, z: -1},
            {x: 1, y: 1, z: -1}, {x: -1, y: 1, z: -1},
            {x: -1, y: -1, z: 1}, {x: 1, y: -1, z: 1},
            {x: 1, y: 1, z: 1}, {x: -1, y: 1, z: 1}
        ],
        edges: [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6],
            [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]
    },
    pyramid: {
        vertices: [
            {x: -1.5, y: -1, z: -1}, {x: 1.5, y: -1, z: -1},
            {x: 1.5, y: -1, z: 1}, {x: -1.5, y: -1, z: 1},
            {x: 0, y: 1.5, z: 0}
        ],
        edges: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [1, 4], [2, 4], [3, 4]]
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
    message.textContent = '';
    const [rx, ry, rz, scale, distance, focal] = values;
    // Вектор-столбец: справа налево масштаб, X, Y, Z, затем перенос.
    const matrix = multiply4(translation3D(0, 0, distance),
        multiply4(rotationZ(rz), multiply4(rotationY(ry),
            multiply4(rotationX(rx), scaling3D(scale, scale, scale)))));
    const model = models[document.querySelector('#model').value];
    const points = model.vertices.map(point => transform3D(matrix, point));
    const perspective = document.querySelector('#projection').value === 'perspective';
    const project = point => perspective ? projectPerspective(point, focal) : projectOrtho(point);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#245fd2';
    ctx.lineWidth = 2;
    for (const [i, j] of model.edges) {
        const edge = clipEdgeNear(points[i], points[j]);
        if (!edge) continue;
        const a = project(edge[0]), b = project(edge[1]);
        if (!a || !b) continue;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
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
for (const id of ['projection', 'rx', 'ry', 'rz', 'scale', 'distance', 'focal', 'vertex']) {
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
    updateVertexOptions();
    drawScene();
});

updateVertexOptions();
drawScene();
requestAnimationFrame(frame);
