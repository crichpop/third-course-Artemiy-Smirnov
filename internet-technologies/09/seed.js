const Database = require('better-sqlite3');
const path = require('path');
const db = new Database(path.join(__dirname, 'data.db'));
db.pragma('foreign_keys = ON');

db.prepare(`CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    available INTEGER NOT NULL DEFAULT 1
)`).run();

const insert = db.prepare('INSERT INTO books (title, author, available) VALUES (?, ?, ?)');
const exists = db.prepare('SELECT 1 FROM books WHERE title = ? AND author = ?');
const seed = db.transaction(() => {
    for (let i = 1; i <= 24; i++) {
        const title = 'Книга ' + String(i).padStart(2, '0');
        const author = i % 2 === 0 ? 'Автор Б' : 'Автор А';
        if (!exists.get(title, author)) insert.run(title, author, i % 3 === 0 ? 0 : 1);
    }
});
seed();
db.exec(`CREATE TABLE IF NOT EXISTS inventories (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE,
    quantity INTEGER NOT NULL CHECK(quantity >= 0));
CREATE TABLE IF NOT EXISTS transfers (
    id INTEGER PRIMARY KEY,
    from_id INTEGER NOT NULL REFERENCES inventories(id),
    to_id INTEGER NOT NULL REFERENCES inventories(id),
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CHECK(from_id <> to_id));`);
const addInventory = db.prepare('INSERT OR IGNORE INTO inventories (id, name, quantity) VALUES (?, ?, ?)');
addInventory.run(1, 'Склад A', 10);
addInventory.run(2, 'Склад B', 5);
console.log('Демонстрационные книги добавлены (без дубликатов).');
db.close();
