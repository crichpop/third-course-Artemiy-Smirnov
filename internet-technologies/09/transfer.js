function createTransferTx(db, afterDecrease = () => {}) {
    const decrease = db.prepare('UPDATE inventories SET quantity = quantity - ? WHERE id = ? AND quantity >= ?');
    const increase = db.prepare('UPDATE inventories SET quantity = quantity + ? WHERE id = ?');
    const save = db.prepare('INSERT INTO transfers (from_id, to_id, quantity) VALUES (?, ?, ?)');
    return db.transaction((fromId, toId, quantity) => {
        if (decrease.run(quantity, fromId, quantity).changes !== 1) throw new Error('SOURCE_UNAVAILABLE');
        afterDecrease();
        if (increase.run(quantity, toId).changes !== 1) throw new Error('DESTINATION_NOT_FOUND');
        const result = save.run(fromId, toId, quantity);
        return {id: Number(result.lastInsertRowid), fromId, toId, quantity};
    });
}
module.exports = {createTransferTx};
