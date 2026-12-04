const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');
const {createTransferTx} = require('./transfer');

const app = express();
const PORT = process.env.PORT || 3000;
const db = new Database(path.join(__dirname, 'data.db'));
db.pragma('foreign_keys = ON');
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

db.prepare(`
    CREATE TABLE IF NOT EXISTS books (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        author TEXT NOT NULL,
        available INTEGER NOT NULL DEFAULT 1
    )
`).run();

db.exec(`
    CREATE TABLE IF NOT EXISTS inventories (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        quantity INTEGER NOT NULL CHECK(quantity >= 0)
    );
    CREATE TABLE IF NOT EXISTS transfers (
        id INTEGER PRIMARY KEY,
        from_id INTEGER NOT NULL REFERENCES inventories(id),
        to_id INTEGER NOT NULL REFERENCES inventories(id),
        quantity INTEGER NOT NULL CHECK(quantity > 0),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CHECK(from_id <> to_id)
    );
`);

function isPositiveInteger(value) { return Number.isSafeInteger(value) && value > 0; }

const transferTx = createTransferTx(db);

app.get('/api/inventories', (req, res) => {
    res.json(db.prepare('SELECT id, name, quantity FROM inventories ORDER BY id').all());
});
app.get('/api/transfers', (req, res) => {
    res.json(db.prepare(`SELECT id, from_id AS fromId, to_id AS toId, quantity, created_at AS createdAt
        FROM transfers ORDER BY id DESC LIMIT 50`).all());
});
app.post('/api/transfers', (req, res) => {
    const {fromId, toId, quantity} = req.body ?? {};
    if (!isPositiveInteger(fromId) || !isPositiveInteger(toId) ||
        !isPositiveInteger(quantity) || fromId === toId) {
        return res.status(400).json({error: 'Некорректные параметры переноса'});
    }
    try {
        return res.status(201).json(transferTx(fromId, toId, quantity));
    } catch (error) {
        if (error.message === 'SOURCE_UNAVAILABLE')
            return res.status(409).json({error: 'Источник не найден или недостаточный остаток'});
        if (error.message === 'DESTINATION_NOT_FOUND')
            return res.status(404).json({error: 'Получатель не найден'});
        console.error(error);
        return res.status(500).json({error: 'Ошибка сервера'});
    }
});

function asBook(row) {
    return {...row, available: Boolean(row.available)};
}

function validId(value) {
    const id = Number(value);
    return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function parsePositiveInt(raw, defaultValue, maxValue) {
    if (raw === undefined) return defaultValue;
    if (typeof raw !== 'string' || !/^[1-9]\d*$/.test(raw)) return null;
    const value = Number(raw);
    return Number.isSafeInteger(value) && value <= maxValue ? value : null;
}

app.get('/api/books', (req, res) => {
    const {available} = req.query;
    const page = parsePositiveInt(req.query.page, 1, 1000000);
    const limit = parsePositiveInt(req.query.limit, 5, 50);
    const search = req.query.search ?? '';
    const sort = req.query.sort ?? 'id';
    const order = req.query.order ?? 'asc';
    const sortColumns = {id: 'id', title: 'title', author: 'author'};

    if (page === null || limit === null || typeof search !== 'string' || search.length > 100 ||
        !Object.hasOwn(sortColumns, sort) || !['asc', 'desc'].includes(order)) {
        return res.status(400).json({error: 'Некорректные параметры'});
    }
    if (available !== undefined && available !== 'true' && available !== 'false') {
        return res.status(400).json({error: 'available must be true or false'});
    }

    const conditions = [];
    const params = [];
    if (search.trim()) {
        conditions.push('title LIKE ?');
        params.push('%' + search.trim() + '%');
    }
    if (available !== undefined) {
        conditions.push('available = ?');
        params.push(available === 'true' ? 1 : 0);
    }
    const whereSql = conditions.length ? ' WHERE ' + conditions.join(' AND ') : '';
    const total = db.prepare('SELECT COUNT(*) AS total FROM books' + whereSql).get(...params).total;
    const rows = db.prepare('SELECT id, title, author, available FROM books' + whereSql +
        ' ORDER BY ' + sortColumns[sort] + ' ' + order.toUpperCase() +
        ', id ASC LIMIT ? OFFSET ?').all(...params, limit, (page - 1) * limit);
    res.json({items: rows.map(asBook), pagination: {
        page, limit, total, pages: Math.ceil(total / limit)
    }});
});

app.get('/api/books/:id', (req, res) => {
    const id = validId(req.params.id);
    const book = id === null ? undefined : db.prepare(
        'SELECT id, title, author, available FROM books WHERE id = ?'
    ).get(id);
    if (!book) return res.status(404).json({error: 'Not found'});
    res.json(asBook(book));
});

app.post('/api/books', (req, res) => {
    const {title, author, available} = req.body || {};
    if (typeof title !== 'string' || !title.trim() ||
        typeof author !== 'string' || !author.trim() || typeof available !== 'boolean') {
        return res.status(400).json({error: 'title, author and available are required'});
    }
    const result = db.prepare(
        'INSERT INTO books (title, author, available) VALUES (?, ?, ?)'
    ).run(title.trim(), author.trim(), available ? 1 : 0);
    const book = db.prepare('SELECT id, title, author, available FROM books WHERE id = ?')
        .get(result.lastInsertRowid);
    res.status(201).json(asBook(book));
});

app.patch('/api/books/:id', (req, res) => {
    const id = validId(req.params.id);
    const current = id === null ? undefined : db.prepare(
        'SELECT id, title, author, available FROM books WHERE id = ?'
    ).get(id);
    if (!current) return res.status(404).json({error: 'Not found'});

    const {title, author, available} = req.body || {};
    if ((title !== undefined && (typeof title !== 'string' || !title.trim())) ||
        (author !== undefined && (typeof author !== 'string' || !author.trim())) ||
        (available !== undefined && typeof available !== 'boolean')) {
        return res.status(400).json({error: 'Invalid book fields'});
    }
    const nextTitle = title === undefined ? current.title : title.trim();
    const nextAuthor = author === undefined ? current.author : author.trim();
    const nextAvailable = available === undefined ? current.available : (available ? 1 : 0);
    db.prepare('UPDATE books SET title = ?, author = ?, available = ? WHERE id = ?')
        .run(nextTitle, nextAuthor, nextAvailable, id);
    const updated = db.prepare('SELECT id, title, author, available FROM books WHERE id = ?').get(id);
    res.json(asBook(updated));
});

app.delete('/api/books/:id', (req, res) => {
    const id = validId(req.params.id);
    const result = id === null ? {changes: 0} : db.prepare('DELETE FROM books WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({error: 'Not found'});
    res.status(204).end();
});

app.use((req, res) => res.status(404).json({error: 'Route not found'}));
app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({error: 'Internal server error'});
});

app.listen(PORT, () => console.log('Сервер запущен на порту ' + PORT));
