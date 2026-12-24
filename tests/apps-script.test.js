const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Code.gs is a plain script; load its pure helpers into a sandbox (Apps Script globals are not needed for them).
const source = fs.readFileSync(path.join(__dirname, '..', 'server', 'apps-script', 'Code.gs'), 'utf8');
const sandbox = {};
vm.runInNewContext(source, sandbox);

const valid = { name: ' 민수 ', mode: 'normal', score: 925, tiles: 52 };

test('validateSubmission_ accepts a good record and cleans the name', () => {
    assert.deepEqual({ ...sandbox.validateSubmission_(valid) },
        { name: '민수', mode: 'normal', score: 925, tiles: 52 });
    assert.equal(sandbox.validateSubmission_({ ...valid, name: '' }).name, '익명');
    assert.equal(sandbox.validateSubmission_({ ...valid, name: 'x'.repeat(40) }).name.length, 12);
    assert.ok(sandbox.validateSubmission_({ ...valid, mode: 'hard', score: 0, tiles: 0 }));
    assert.ok(sandbox.validateSubmission_({ ...valid, score: 100000, tiles: 200 }));
});

test('validateSubmission_ rejects bad modes, scores and tiles', () => {
    for (const bad of [{ mode: 'easy' }, { mode: undefined },
        { score: -1 }, { score: 100001 }, { score: 12.5 }, { score: '925' }, { score: undefined },
        { tiles: -1 }, { tiles: 201 }, { tiles: 1.5 }, { tiles: '52' }, { tiles: undefined }]) {
        assert.equal(sandbox.validateSubmission_({ ...valid, ...bad }), null, JSON.stringify(bad));
    }
});

test('topEntries_ orders by score desc, tiles desc, newest first, per mode, keeps 20', () => {
    const row = (timestamp, name, mode, score, tiles) => [timestamp, name, mode, score, tiles];
    const rows = [row(1, 'a', 'normal', 100, 40), row(2, 'b', 'normal', 120, 38),
        row(3, 'c', 'normal', 120, 41), row(4, 'd', 'normal', 120, 41),
        row(5, 'h', 'hard', 50, 60), row(6, 'x', 'easy', 999, 99),
        row(7, 'y', 'normal', -1, 10), ['bad']];
    const result = sandbox.topEntries_(rows);
    assert.deepEqual(Array.from(result, e => e.name), ['d', 'c', 'b', 'a', 'h']);
    assert.equal(result[0].tiles, 41);

    const many = Array.from({ length: 30 }, (_, i) => row(i + 1, `p${i}`, 'normal', i, i));
    const top = sandbox.topEntries_(many);
    assert.equal(top.length, 20);
    assert.equal(top[0].name, 'p29', 'highest score first');
});
