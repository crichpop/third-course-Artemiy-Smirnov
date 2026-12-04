const Database = require('better-sqlite3');

function createDb(filename) {
    const db = new Database(filename);
    db.pragma('foreign_keys = ON');
    db.exec(`CREATE TABLE IF NOT EXISTS books (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL, author TEXT NOT NULL,
        available INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS inventories (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE,
        quantity INTEGER NOT NULL CHECK(quantity >= 0)
    );
    CREATE TABLE IF NOT EXISTS transfers (
        id INTEGER PRIMARY KEY,
        from_id INTEGER NOT NULL REFERENCES inventories(id),
        to_id INTEGER NOT NULL REFERENCES inventories(id),
        quantity INTEGER NOT NULL CHECK(quantity > 0),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CHECK(from_id <> to_id)
    );`);
    return db;
}
module.exports = {createDb};
