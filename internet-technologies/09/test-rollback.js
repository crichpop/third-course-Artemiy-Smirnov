const Database = require('better-sqlite3');
const {createTransferTx} = require('./transfer');
const db = new Database(':memory:');
db.pragma('foreign_keys = ON');
db.exec(`CREATE TABLE inventories (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE,
    quantity INTEGER NOT NULL CHECK(quantity >= 0));
CREATE TABLE transfers (id INTEGER PRIMARY KEY,
    from_id INTEGER NOT NULL REFERENCES inventories(id),
    to_id INTEGER NOT NULL REFERENCES inventories(id),
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    CHECK(from_id <> to_id));
INSERT INTO inventories VALUES (1, 'A', 10), (2, 'B', 5);`);
const state = () => ({quantities: db.prepare('SELECT quantity FROM inventories ORDER BY id').all().map(row => row.quantity),
    history: db.prepare('SELECT COUNT(*) AS count FROM transfers').get().count});
const before = state();
let error;
try {
    createTransferTx(db, () => { throw new Error('Искусственный сбой после первого UPDATE'); })(1, 2, 3);
} catch (caught) { error = caught.message; }
const after = state();
console.log({before, error, after});
if (!error || JSON.stringify(before) !== JSON.stringify(after)) process.exitCode = 1;
db.close();
