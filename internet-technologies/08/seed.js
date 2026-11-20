const Database = require('better-sqlite3');
const path = require('path');
const db = new Database(path.join(__dirname, 'data.db'));

db.prepare(`CREATE TABLE IF NOT EXISTS books (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    available INTEGER NOT NULL DEFAULT 1
)`).run();

// ЛР8: повторный запуск не создаёт дубликаты демонстрационных книг.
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
console.log('Демонстрационные книги добавлены (без дубликатов).');
db.close();
