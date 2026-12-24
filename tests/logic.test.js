const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

const quantile = (values, p) => values.slice().sort((a, b) => a - b)[Math.floor(p * values.length)];

test('modes: normal 7x8 4x4 8 discards, hard 8x9 5x5 5 discards', () => {
    assert.deepEqual({ ...L.MODES.normal },
        { cols: 7, rows: 8, colors: 4, shapes: 4, discards: 8, clearBonus: 200 });
    assert.deepEqual({ ...L.MODES.hard },
        { cols: 8, rows: 9, colors: 5, shapes: 5, discards: 5, clearBonus: 300 });
    assert.equal(L.TRAY_SIZE, 3);
    assert.equal(L.QUEUE_PREVIEW, 5);
});

test('generated solutions are valid boards: every adjacent pair matches, none identical', () => {
    for (const mode of ['normal', 'hard']) {
        const spec = L.MODES[mode];
        const rng = L.mulberry32(11);
        for (let game = 0; game < 100; game++) {
            const grid = L.generateSolution(mode, rng);
            assert.equal(grid.length, spec.cols * spec.rows);
            const colorCount = new Array(spec.colors).fill(0);
            for (let i = 0; i < grid.length; i++) {
                colorCount[grid[i].color]++;
                const r = L.rowOf(spec.cols, i);
                const c = L.colOf(spec.cols, i);
                for (const j of [c + 1 < spec.cols ? i + 1 : -1,
                    r + 1 < spec.rows ? i + spec.cols : -1]) {
                    if (j < 0) continue;
                    assert.ok(L.matches(grid[i], grid[j]), `${mode} pair ${i}-${j} must match`);
                    assert.notDeepEqual(grid[i], grid[j], 'adjacent tiles differ');
                }
            }
            assert.ok(Math.max(...colorCount) / grid.length <= 0.38, 'no dominant colour');
        }
    }
});

test('growth order starts at the centre seed and every next cell touches the placed region', () => {
    for (const mode of ['normal', 'hard']) {
        const spec = L.MODES[mode];
        const order = L.growthOrder(mode, L.mulberry32(3));
        assert.equal(order.length, spec.cols * spec.rows);
        assert.equal(new Set(order).size, order.length);
        assert.equal(order[0], Math.floor(spec.rows / 2) * spec.cols + Math.floor(spec.cols / 2));
        const placed = new Set([order[0]]);
        for (const cell of order.slice(1)) {
            assert.ok(L.neighborsOf(spec, cell).some(n => placed.has(n)),
                `cell ${cell} touches the placed region`);
            placed.add(cell);
        }
    }
});

test('new game: seed pre-placed, rest of the board queued, counters fresh', () => {
    for (const mode of ['normal', 'hard']) {
        const spec = L.MODES[mode];
        const state = L.newGame(mode, L.mulberry32(5));
        assert.equal(state.placed, 1);
        assert.equal(state.queue.length, spec.cols * spec.rows - 1);
        assert.ok(state.grid[state.seed]);
        assert.equal(state.grid.filter(Boolean).length, 1);
        assert.equal(state.score, 0);
        assert.equal(state.discardsLeft, spec.discards);
        assert.equal(state.phase, 'playing');
        assert.ok(L.isValidSavedGame({ ...state, version: 1, submitted: true }));
    }
    assert.throws(() => L.newGame('easy'), /unknown mode/);
});

test('placement must match EVERY neighbour by colour or shape', () => {
    // Seed (red circle) at centre 31; hand-build a pocket: neighbours of
    // cell 32 are seed 31 and a blue triangle at 25 (above) and 39 (below).
    const base = L.newGame('normal', L.mulberry32(1));
    const grid = new Array(56).fill(null);
    grid[31] = { color: 0, shape: 0 };
    grid[25] = { color: 3, shape: 1 };
    grid[39] = { color: 3, shape: 1 };
    const queue = [
        { color: 0, shape: 2 }, // matches seed by colour, 25/39 by neither -> illegal at 32
        { color: 3, shape: 0 }, // matches seed by shape, 25/39 by colour -> legal at 32
        { color: 1, shape: 1 }  // matches 25/39 by shape, seed by neither -> illegal at 32
    ];
    while (queue.length < 53) queue.push({ color: 0, shape: 0 });
    const state = { ...base, grid, seed: 31, queue, placed: 3, lastPlaced: 31 };
    assert.equal(L.placeTile(state, 32, 0).event, 'illegal');
    assert.equal(L.placeTile(state, 32, 2).event, 'illegal');
    const ok = L.placeTile(state, 32, 1);
    assert.equal(ok.event, 'placed');
    assert.equal(ok.neighbors, 3);
    assert.equal(ok.points, 10 + 15 * 2, '+10 plus +15 per extra neighbour');
    assert.equal(ok.state.placed, 4);
    assert.equal(ok.state.queue.length, 52);
    // Non-adjacent and occupied cells are illegal; bad tray index ignored.
    assert.equal(L.placeTile(state, 0, 1).event, 'illegal');
    assert.equal(L.placeTile(state, 31, 1).event, 'illegal');
    assert.equal(L.placeTile(state, 32, 3).event, 'ignored');
});

test('discard sends the tray tile to the back, costs 10, and is limited', () => {
    let state = L.newGame('normal', L.mulberry32(9));
    state = { ...state, score: 50 };
    const head = state.queue[0];
    const result = L.discardTile(state, 0);
    assert.equal(result.event, 'discarded');
    assert.deepEqual(result.state.queue[result.state.queue.length - 1], head);
    assert.equal(result.state.score, 40);
    assert.equal(result.state.discardsLeft, L.MODES.normal.discards - 1);
    // Score floors at 0 and an exhausted discard is ignored.
    const broke = L.discardTile({ ...state, score: 5 }, 1);
    assert.equal(broke.state.score, 0);
    assert.equal(L.discardTile({ ...state, discardsLeft: 0, discardsUsed: 8 }, 0).event, 'ignored');
});

test('stuck: no tray tile fits and no useful discard remains ends the game', () => {
    const base = L.newGame('normal', L.mulberry32(1));
    const grid = new Array(56).fill(null);
    grid[31] = { color: 0, shape: 0 };
    // Tray tiles match the seed by neither colour nor shape; queue longer
    // than the tray, so with discards left the game is still alive...
    const queue = Array.from({ length: 55 }, () => ({ color: 1, shape: 1 }));
    const alive = { ...base, grid, seed: 31, queue, placed: 1, lastPlaced: 31 };
    assert.equal(L.legalPlacements(alive, queue[0]).length, 0);
    const afterDiscard = L.discardTile(alive, 0);
    assert.equal(afterDiscard.event, 'discarded');
    // ...but with the last discard spent on another non-fitting tile it ends.
    const lastChance = { ...alive, discardsLeft: 1, discardsUsed: 7 };
    const ended = L.discardTile(lastChance, 0);
    assert.equal(ended.event, 'stuck');
    assert.equal(ended.state.phase, 'over');
    assert.equal(ended.state.cleared, false);
});

test('intended solution clears every deal: 1000 per mode, fixed clear score', () => {
    // A discard-free clear always scores the same: placement points sum over
    // board edges, independent of order. Normal 1380, hard 1850.
    for (const [mode, expected] of [['normal', 1380], ['hard', 1850]]) {
        const rng = L.mulberry32(7);
        for (let game = 0; game < 1000; game++) {
            const end = L.simulateIntended(mode, rng);
            assert.equal(end.cleared, true);
            assert.equal(end.placed, L.MODES[mode].cols * L.MODES[mode].rows);
            assert.equal(end.score, expected);
            assert.equal(end.discardsUsed, 0);
        }
    }
});

test('bot fairness: 1000 greedy games per mode fill most of the board, clears are rare', () => {
    // Greedy tray bot, no lookahead (understates a human using the preview).
    // Measured 2026-12-24, seed 42: normal placed p25/med/p75 51/52/53 of 56,
    // score 885/925/1045, clear 0.2%; hard placed 64/65/66 of 72,
    // score 1145/1200/1255, clear 0%. Bands keep margin around those numbers.
    const bands = {
        normal: { placedMedian: [49, 54], scoreMedian: [850, 1000] },
        hard: { placedMedian: [62, 68], scoreMedian: [1100, 1300] }
    };
    for (const mode of ['normal', 'hard']) {
        const rng = L.mulberry32(42);
        const placed = [];
        const score = [];
        let clears = 0;
        for (let game = 0; game < 1000; game++) {
            const end = L.simulateBot(mode, rng, 'greedy');
            assert.equal(end.phase, 'over');
            placed.push(end.placed);
            score.push(end.score);
            if (end.cleared) clears++;
        }
        const placedMedian = quantile(placed, 0.5);
        const scoreMedian = quantile(score, 0.5);
        assert.ok(placedMedian >= bands[mode].placedMedian[0]
            && placedMedian <= bands[mode].placedMedian[1],
            `${mode} greedy placed median ${placedMedian}`);
        assert.ok(scoreMedian >= bands[mode].scoreMedian[0]
            && scoreMedian <= bands[mode].scoreMedian[1],
            `${mode} greedy score median ${scoreMedian}`);
        assert.ok(clears <= 20, `${mode} greedy clears ${clears}/1000 stay rare`);
    }
});

test('saved game validation rejects broken invariants', () => {
    const state = L.newGame('normal', L.mulberry32(2));
    const save = { ...state, version: 1, submitted: true, selectedTray: 0 };
    assert.ok(L.isValidSavedGame(save));
    assert.equal(L.isValidSavedGame(null), false);
    assert.equal(L.isValidSavedGame({ ...save, placed: 2 }), false);
    assert.equal(L.isValidSavedGame({ ...save, queue: save.queue.slice(1) }), false);
    assert.equal(L.isValidSavedGame({ ...save, discardsLeft: 99 }), false);
    assert.equal(L.isValidSavedGame({ ...save, score: -1 }), false);
    // Adjacent placed tiles that match by neither colour nor shape.
    const grid = save.grid.slice();
    const seedTile = grid[save.seed];
    const bad = { color: (seedTile.color + 1) % 4, shape: (seedTile.shape + 1) % 4 };
    const neighbour = L.neighborsOf(L.MODES.normal, save.seed)[0];
    grid[neighbour] = bad;
    assert.equal(L.isValidSavedGame({
        ...save, grid, placed: 2, queue: save.queue.slice(1), lastPlaced: neighbour
    }), false);
});

test('leaderboard: score desc, tiles desc, per-mode top 20, names sanitised', () => {
    const entry = (name, mode, score, tiles, timestamp) =>
        ({ name, mode, score, tiles, timestamp, date: new Date(timestamp).toISOString() });
    const entries = L.normalizeEntries([
        entry('a', 'normal', 100, 40, 1),
        entry('b', 'normal', 120, 38, 2),
        entry('c', 'normal', 120, 41, 3),
        entry('h', 'hard', 50, 60, 4),
        entry('x', 'easy', 999, 99, 5),
        entry('y', 'normal', -1, 10, 6),
        entry('  긴 이름은열두자까지만허용  ', 'normal', 90, 30, 7)
    ]);
    assert.deepEqual(entries.map(e => e.name), ['c', 'b', 'a', '긴 이름은열두자까지만허', 'h']);
    assert.equal(L.entriesForMode(entries, 'hard').length, 1);
    const many = Array.from({ length: 30 }, (_, i) => entry(`p${i}`, 'normal', i, i, i + 1));
    const top = L.normalizeEntries(many);
    assert.equal(top.length, 20);
    assert.equal(top[0].name, 'p29');
    assert.equal(L.sanitizePlayerName('  a\n b  '), 'a b');
    assert.equal(L.addLeaderboardEntry([], entry('', 'normal', 10, 5, 1))[0].name, '익명');
});
