const test = require('node:test');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {createDb} = require('../db');
const {createApp} = require('../app');
const {createTransferTx} = require('../transfer');

async function setup(t) {
    const db = createDb(':memory:');
    const server = createApp(db).listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(async () => {
        await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
        db.close();
    });
    const base = 'http://127.0.0.1:' + server.address().port;
    const request = async (method, path, body) => {
        const response = await fetch(base + path, {
            method, headers: body === undefined ? {} : {'Content-Type': 'application/json'},
            body: body === undefined ? undefined : JSON.stringify(body)
        });
        return {status: response.status, data: response.status === 204 ? null : await response.json()};
    };
    return {db, request};
}
function addBook(db, title, available = 1) {
    return Number(db.prepare('INSERT INTO books (title, author, available) VALUES (?, ?, ?)')
        .run(title, 'Автор', available).lastInsertRowid);
}
function addInventories(db) {
    db.exec("INSERT INTO inventories (id, name, quantity) VALUES (1, 'A', 10), (2, 'B', 5)");
}
function state(db) {
    return {
        quantities: db.prepare('SELECT quantity FROM inventories ORDER BY id').all().map(row => row.quantity),
        history: db.prepare('SELECT COUNT(*) AS count FROM transfers').get().count
    };
}

test('GET списка возвращает книги и метаданные', async t => {
    const {db, request} = await setup(t); addBook(db, 'Первая');
    const result = await request('GET', '/api/books');
    assert.equal(result.status, 200); assert.equal(result.data.items[0].title, 'Первая');
    assert.equal(result.data.pagination.total, 1);
});
test('GET несуществующей книги возвращает 404', async t => {
    const {request} = await setup(t);
    assert.equal((await request('GET', '/api/books/999')).status, 404);
});
test('POST создаёт книгу в SQLite', async t => {
    const {db, request} = await setup(t);
    const result = await request('POST', '/api/books', {title: 'Новая', author: 'Автор', available: true});
    assert.equal(result.status, 201);
    assert.equal(db.prepare('SELECT title FROM books WHERE id = ?').get(result.data.id).title, 'Новая');
});
test('POST с пустым названием возвращает 400 без записи', async t => {
    const {db, request} = await setup(t);
    assert.equal((await request('POST', '/api/books', {title: '', author: 'Автор', available: true})).status, 400);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM books').get().count, 0);
});
test('PATCH меняет доступность в SQLite', async t => {
    const {db, request} = await setup(t); const id = addBook(db, 'Книга');
    assert.equal((await request('PATCH', '/api/books/' + id, {available: false})).status, 200);
    assert.equal(db.prepare('SELECT available FROM books WHERE id = ?').get(id).available, 0);
});
test('DELETE возвращает 204 и удаляет запись', async t => {
    const {db, request} = await setup(t); const id = addBook(db, 'Книга');
    assert.equal((await request('DELETE', '/api/books/' + id)).status, 204);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM books').get().count, 0);
});
test('фильтр available работает в настоящем маршруте', async t => {
    const {db, request} = await setup(t); addBook(db, 'Да', 1); addBook(db, 'Нет', 0);
    const result = await request('GET', '/api/books?available=false');
    assert.equal(result.data.pagination.total, 1);
    assert.deepEqual(result.data.items.map(book => book.title), ['Нет']);
});
test('сортировка по названию меняет порядок', async t => {
    const {db, request} = await setup(t); addBook(db, 'Б'); addBook(db, 'А');
    const result = await request('GET', '/api/books?sort=title&order=asc');
    assert.deepEqual(result.data.items.map(book => book.title), ['А', 'Б']);
});
test('пагинация возвращает total/pages и непересекающиеся страницы', async t => {
    const {db, request} = await setup(t);
    for (let i = 1; i <= 12; i++) addBook(db, 'Книга ' + i);
    const first = (await request('GET', '/api/books?page=1&limit=5')).data;
    const second = (await request('GET', '/api/books?page=2&limit=5')).data;
    assert.deepEqual(first.pagination, {page: 1, limit: 5, total: 12, pages: 3});
    assert.equal(second.items.length, 5);
    assert.equal(new Set([...first.items, ...second.items].map(book => book.id)).size, 10);
});
test('неверные query-параметры дают 400', async t => {
    const {request} = await setup(t);
    for (const query of ['page=0', 'sort=unknown', 'limit=99999', 'available=maybe'])
        assert.equal((await request('GET', '/api/books?' + query)).status, 400, query);
});
test('корректный перенос меняет оба остатка и журнал', async t => {
    const {db, request} = await setup(t); addInventories(db);
    assert.equal((await request('POST', '/api/transfers', {fromId: 1, toId: 2, quantity: 3})).status, 201);
    assert.deepEqual(state(db), {quantities: [7, 8], history: 1});
});
test('нехватка остатка даёт 409 без частичных изменений', async t => {
    const {db, request} = await setup(t); addInventories(db);
    assert.equal((await request('POST', '/api/transfers', {fromId: 1, toId: 2, quantity: 99})).status, 409);
    assert.deepEqual(state(db), {quantities: [10, 5], history: 0});
});
test('несуществующий получатель даёт 404 и откат первого UPDATE', async t => {
    const {db, request} = await setup(t); addInventories(db);
    assert.equal((await request('POST', '/api/transfers', {fromId: 1, toId: 999, quantity: 3})).status, 404);
    assert.deepEqual(state(db), {quantities: [10, 5], history: 0});
});
test('неверное количество и одинаковые склады дают 400 без изменений', async t => {
    const {db, request} = await setup(t); addInventories(db);
    for (const body of [
        {fromId: 1, toId: 2, quantity: 0},
        {fromId: 1, toId: 2, quantity: -2},
        {fromId: 1, toId: 2, quantity: 'abc'},
        {fromId: 1, toId: 1, quantity: 2}
    ]) assert.equal((await request('POST', '/api/transfers', body)).status, 400);
    assert.deepEqual(state(db), {quantities: [10, 5], history: 0});
});
test('после ошибки новая правильная операция выполняется', async t => {
    const {db, request} = await setup(t); addInventories(db);
    assert.equal((await request('POST', '/api/transfers', {fromId: 1, toId: 2, quantity: 99})).status, 409);
    assert.equal((await request('POST', '/api/transfers', {fromId: 1, toId: 2, quantity: 3})).status, 201);
    assert.deepEqual(state(db), {quantities: [7, 8], history: 1});
});
test('искусственный сбой внутри реальной транзакции даёт полный rollback', async t => {
    const {db} = await setup(t); addInventories(db);
    const tx = createTransferTx(db, () => { throw new Error('test failure'); });
    assert.throws(() => tx(1, 2, 3), /test failure/);
    assert.deepEqual(state(db), {quantities: [10, 5], history: 0});
});
test('серия переносов сохраняет общую сумму', async t => {
    const {db, request} = await setup(t); addInventories(db);
    for (const [fromId, toId, quantity] of [[1, 2, 3], [2, 1, 2], [1, 2, 4]])
        assert.equal((await request('POST', '/api/transfers', {fromId, toId, quantity})).status, 201);
    assert.equal(state(db).quantities.reduce((a, b) => a + b), 15);
    assert.equal(state(db).history, 3);
});
