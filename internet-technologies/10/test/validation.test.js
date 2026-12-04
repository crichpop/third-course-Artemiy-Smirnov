const test = require('node:test');
const assert = require('node:assert/strict');
const {isPositiveInteger} = require('../validation');

test('положительное безопасное целое принимается', () => {
    assert.equal(isPositiveInteger(1), true);
    assert.equal(isPositiveInteger(25), true);
});
test('ноль, отрицательное, дробь, строка и небезопасное число отклоняются', () => {
    for (const value of [0, -2, 1.5, '3', Number.MAX_SAFE_INTEGER + 1])
        assert.equal(isPositiveInteger(value), false, String(value));
});
