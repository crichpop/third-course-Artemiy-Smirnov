const path = require('path');
const {createDb} = require('./db');
const db = createDb(path.join(__dirname, 'data.db'));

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
const addInventory = db.prepare('INSERT OR IGNORE INTO inventories (id, name, quantity) VALUES (?, ?, ?)');
addInventory.run(1, 'Склад A', 10);
addInventory.run(2, 'Склад B', 5);
console.log('Демонстрационные книги добавлены (без дубликатов).');
db.close();
