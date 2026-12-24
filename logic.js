// Alchemy logic: pure functions shared by the browser game and the node tests.
// PalmOS Alchemy style: place the next rune tile on an empty cell next to the
// placed tiles; it may go there only if it matches EVERY neighbouring tile by
// colour OR by shape (rune symbol). Fill the whole board to clear.
// One move = placing one tile from the tray (the first three queued tiles;
// a discard is not a placement).
//
// Fair dealing, by construction: a full valid board is generated first, then
// its tiles are dealt in a growth order (seed tile pre-placed, every next
// tile adjacent to the tiles before it). Replaying the intended cells is
// always legal, so every deal is solvable; misplacements can still strand
// the player. Discarding sends the head tile to the back of the queue (so
// the board stays fillable) but costs points and is limited per game.
// The game ends when the board is full (clear) or the head tile has no
// legal cell and no useful discard remains (stuck).
//
// Scoring: +10 per placement, +15 per extra neighbour beyond the first
// (filling pockets last pays), -10 per discard (score floors at 0), clear
// bonus +200 (normal) / +300 (hard). Records rank by score, then tiles.
(function (root, factory) {
    const api = factory();
    root.AlchemyLogic = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
    const MODES = {
        normal: { cols: 7, rows: 8, colors: 4, shapes: 4, discards: 8, clearBonus: 200 },
        hard: { cols: 8, rows: 9, colors: 5, shapes: 5, discards: 5, clearBonus: 300 }
    };
    const QUEUE_PREVIEW = 5;
    const TRAY_SIZE = 3; // the player may place any of the first three queued tiles
    const POINTS_PER_TILE = 10;
    const EXTRA_NEIGHBOR_BONUS = 15;
    const DISCARD_PENALTY = 10;
    const DEFAULT_PLAYER_NAME = '익명';
    const NAME_MAX = 12;
    const LEADERBOARD_LIMIT = 20;
    const MAX_SCORE = 100000;
    const MAX_TILES = 200;
    const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const rowOf = (cols, i) => Math.floor(i / cols);
    const colOf = (cols, i) => i % cols;

    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a |= 0; a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function neighborsOf(spec, cell) {
        const r = rowOf(spec.cols, cell);
        const c = colOf(spec.cols, cell);
        const out = [];
        for (const [dr, dc] of DIRS) {
            const nr = r + dr;
            const nc = c + dc;
            if (nr >= 0 && nr < spec.rows && nc >= 0 && nc < spec.cols) {
                out.push(nr * spec.cols + nc);
            }
        }
        return out;
    }

    const matches = (a, b) => a.color === b.color || a.shape === b.shape;

    // Full valid board, built row by row: each tile must match its left and
    // top neighbours (colour or shape) and differ from both, with weights
    // that keep colours/shapes balanced. Boards dominated by one colour or
    // shape (which would match almost anything) are rejected and redrawn.
    function generateSolution(mode, rng = Math.random) {
        const spec = MODES[mode];
        if (!spec) throw new Error(`unknown mode: ${mode}`);
        const size = spec.cols * spec.rows;
        for (let attempt = 0; attempt < 200; attempt++) {
            const grid = new Array(size).fill(null);
            const colorCount = new Array(spec.colors).fill(0);
            const shapeCount = new Array(spec.shapes).fill(0);
            let failed = false;
            for (let i = 0; i < size && !failed; i++) {
                const r = rowOf(spec.cols, i);
                const c = colOf(spec.cols, i);
                const left = c > 0 ? grid[i - 1] : null;
                const top = r > 0 ? grid[i - spec.cols] : null;
                const options = [];
                for (let color = 0; color < spec.colors; color++) {
                    for (let shape = 0; shape < spec.shapes; shape++) {
                        const tile = { color, shape };
                        if (left && (!matches(tile, left)
                            || (tile.color === left.color && tile.shape === left.shape))) continue;
                        if (top && (!matches(tile, top)
                            || (tile.color === top.color && tile.shape === top.shape))) continue;
                        const weight = 1 / (1 + colorCount[color] * 0.7)
                            / (1 + shapeCount[shape] * 0.7);
                        options.push({ tile, weight });
                    }
                }
                if (!options.length) { failed = true; break; }
                let roll = rng() * options.reduce((sum, o) => sum + o.weight, 0);
                let picked = options[options.length - 1].tile;
                for (const option of options) {
                    roll -= option.weight;
                    if (roll <= 0) { picked = option.tile; break; }
                }
                grid[i] = picked;
                colorCount[picked.color]++;
                shapeCount[picked.shape]++;
            }
            if (failed) continue;
            const maxShare = Math.max(...colorCount, ...shapeCount) / size;
            const distinct = new Set(grid.map(t => t.color * 10 + t.shape)).size;
            if (maxShare <= 0.38 && distinct >= spec.colors * 2) return grid;
        }
        throw new Error('could not generate a balanced board');
    }

    // Growth order from a centre seed: every next cell touches the placed
    // region, biased towards cells with more placed neighbours so pockets
    // (and their multi-neighbour bonuses) occur naturally.
    function growthOrder(mode, rng = Math.random) {
        const spec = MODES[mode];
        const seed = Math.floor(spec.rows / 2) * spec.cols + Math.floor(spec.cols / 2);
        const placed = [seed];
        const inPlaced = new Set([seed]);
        const frontier = [];
        const addFrontier = cell => {
            for (const n of neighborsOf(spec, cell)) {
                if (!inPlaced.has(n) && !frontier.includes(n)) frontier.push(n);
            }
        };
        addFrontier(seed);
        while (frontier.length) {
            const weights = frontier.map(cell =>
                1 + neighborsOf(spec, cell).filter(n => inPlaced.has(n)).length);
            let roll = rng() * weights.reduce((a, b) => a + b, 0);
            let index = frontier.length - 1;
            for (let i = 0; i < frontier.length; i++) {
                roll -= weights[i];
                if (roll <= 0) { index = i; break; }
            }
            const cell = frontier.splice(index, 1)[0];
            placed.push(cell);
            inPlaced.add(cell);
            addFrontier(cell);
        }
        return placed;
    }

    function newGame(mode, rng = Math.random) {
        const spec = MODES[mode];
        if (!spec) throw new Error(`unknown mode: ${mode}`);
        const solution = generateSolution(mode, rng);
        const order = growthOrder(mode, rng);
        const grid = new Array(spec.cols * spec.rows).fill(null);
        grid[order[0]] = { ...solution[order[0]] };
        return {
            mode,
            grid,
            seed: order[0],
            queue: order.slice(1).map(cell => ({ ...solution[cell] })),
            score: 0,
            placed: 1,
            discardsLeft: spec.discards,
            discardsUsed: 0,
            phase: 'playing', // 'playing' | 'over'
            cleared: false,
            lastPlaced: order[0]
        };
    }

    function cloneState(state) {
        return {
            ...state,
            grid: state.grid.map(cell => (cell ? { ...cell } : null)),
            queue: state.queue.map(tile => ({ ...tile }))
        };
    }

    // Legal cells for a tile: empty, at least one placed neighbour, and the
    // tile matches every placed neighbour by colour or shape.
    function legalPlacements(state, tile = state.queue[0]) {
        if (!tile) return [];
        const spec = MODES[state.mode];
        const out = [];
        for (let cell = 0; cell < state.grid.length; cell++) {
            if (state.grid[cell]) continue;
            const placed = neighborsOf(spec, cell).filter(n => state.grid[n]);
            if (placed.length && placed.every(n => matches(tile, state.grid[n]))) {
                out.push({ cell, neighbors: placed.length });
            }
        }
        return out;
    }

    function canPlace(state, cell) {
        return legalPlacements(state).some(p => p.cell === cell);
    }

    // After any action the game is over when the queue is empty (clear,
    // bonus already added by placeTile) or no tray tile fits anywhere and
    // discarding cannot help (none left, or the tray is the whole queue).
    function settle(state) {
        if (state.queue.length === 0) {
            state.phase = 'over';
            state.cleared = true;
        } else if (state.queue.slice(0, TRAY_SIZE)
                .every(tile => legalPlacements(state, tile).length === 0)
            && (state.discardsLeft <= 0 || state.queue.length <= TRAY_SIZE)) {
            state.phase = 'over';
            state.cleared = false;
        }
        return state;
    }

    function placeTile(state, cell, trayIndex = 0) {
        if (state.phase === 'over' || !state.queue.length
            || !Number.isInteger(trayIndex) || trayIndex < 0
            || trayIndex >= Math.min(TRAY_SIZE, state.queue.length)) {
            return { state, event: 'ignored' };
        }
        const spot = legalPlacements(state, state.queue[trayIndex]).find(p => p.cell === cell);
        if (!spot) return { state, event: 'illegal' };
        const next = cloneState(state);
        next.grid[cell] = next.queue.splice(trayIndex, 1)[0];
        next.placed += 1;
        next.lastPlaced = cell;
        const points = POINTS_PER_TILE + EXTRA_NEIGHBOR_BONUS * (spot.neighbors - 1);
        next.score += points;
        if (next.queue.length === 0) next.score += MODES[next.mode].clearBonus;
        settle(next);
        return {
            state: next,
            event: next.cleared ? 'cleared' : next.phase === 'over' ? 'stuck' : 'placed',
            points,
            neighbors: spot.neighbors
        };
    }

    // Discard: the chosen tray tile goes to the back of the queue, bringing
    // the next tile into the tray. Limited, -10 points.
    function discardTile(state, trayIndex = 0) {
        if (state.phase === 'over' || state.discardsLeft <= 0
            || state.queue.length <= TRAY_SIZE
            || !Number.isInteger(trayIndex) || trayIndex < 0
            || trayIndex >= Math.min(TRAY_SIZE, state.queue.length)) {
            return { state, event: 'ignored' };
        }
        const next = cloneState(state);
        next.queue.push(next.queue.splice(trayIndex, 1)[0]);
        next.discardsLeft -= 1;
        next.discardsUsed += 1;
        next.score = Math.max(0, next.score - DISCARD_PENALTY);
        settle(next);
        return { state: next, event: next.phase === 'over' ? 'stuck' : 'discarded' };
    }

    // Replay the intended solution cells for a fresh deal; used by tests to
    // prove every deal is solvable by construction. Returns the end state.
    function simulateIntended(mode, rng = Math.random) {
        const spec = MODES[mode];
        const solution = generateSolution(mode, rng);
        const order = growthOrder(mode, rng);
        let state = {
            mode,
            grid: new Array(spec.cols * spec.rows).fill(null),
            seed: order[0],
            queue: order.slice(1).map(cell => ({ ...solution[cell] })),
            score: 0, placed: 1,
            discardsLeft: spec.discards, discardsUsed: 0,
            phase: 'playing', cleared: false, lastPlaced: order[0]
        };
        state.grid[order[0]] = { ...solution[order[0]] };
        for (const cell of order.slice(1)) {
            const result = placeTile(state, cell);
            if (result.event === 'illegal' || result.event === 'ignored') {
                throw new Error(`intended placement illegal at cell ${cell}`);
            }
            state = result.state;
        }
        return state;
    }

    // Bots for fairness simulation. 'greedy' takes a tray tile + legal cell
    // with the most neighbours (random tie-break) and discards only when no
    // tray tile fits; 'random' picks any legal tray placement. Neither bot
    // peeks at the solution or plans ahead, so both understate a human who
    // uses the queue preview.
    function simulateBot(mode, rng = Math.random, policy = 'greedy') {
        let state = newGame(mode, rng);
        let guard = 0;
        while (state.phase !== 'over' && guard++ < 10000) {
            const options = [];
            state.queue.slice(0, TRAY_SIZE).forEach((tile, trayIndex) => {
                for (const spot of legalPlacements(state, tile)) {
                    options.push({ trayIndex, cell: spot.cell, neighbors: spot.neighbors });
                }
            });
            if (!options.length) {
                const result = discardTile(state);
                if (result.event === 'ignored') break;
                state = result.state;
                continue;
            }
            let pick;
            if (policy === 'greedy') {
                const best = Math.max(...options.map(o => o.neighbors));
                const top = options.filter(o => o.neighbors === best);
                pick = top[Math.floor(rng() * top.length)];
            } else {
                pick = options[Math.floor(rng() * options.length)];
            }
            state = placeTile(state, pick.cell, pick.trayIndex).state;
        }
        return state;
    }

    function sanitizePlayerName(raw) {
        if (typeof raw !== 'string') return '';
        return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
    }
    function isValidEntry(entry) {
        return Boolean(entry) && typeof entry === 'object'
            && Object.prototype.hasOwnProperty.call(MODES, entry.mode)
            && Number.isInteger(entry.score) && entry.score >= 0 && entry.score <= MAX_SCORE
            && Number.isInteger(entry.tiles) && entry.tiles >= 0 && entry.tiles <= MAX_TILES
            && Number.isFinite(entry.timestamp) && entry.timestamp > 0;
    }
    function compareEntries(a, b) {
        return (b.score - a.score) || (b.tiles - a.tiles) || (b.timestamp - a.timestamp);
    }
    function normalizeEntries(entries) {
        const clean = (Array.isArray(entries) ? entries : []).filter(isValidEntry)
            .map(entry => ({ name: sanitizePlayerName(entry.name) || DEFAULT_PLAYER_NAME,
                mode: entry.mode, score: entry.score, tiles: entry.tiles,
                date: typeof entry.date === 'string' ? entry.date : new Date(entry.timestamp).toISOString(),
                timestamp: entry.timestamp })).sort(compareEntries);
        const result = [];
        for (const mode of Object.keys(MODES)) {
            result.push(...clean.filter(entry => entry.mode === mode).slice(0, LEADERBOARD_LIMIT));
        }
        return result;
    }
    function entriesForMode(entries, mode) {
        return normalizeEntries(entries).filter(entry => entry.mode === mode);
    }
    function addLeaderboardEntry(entries, entry) {
        return normalizeEntries([...(Array.isArray(entries) ? entries : []), entry]);
    }

    function isValidTile(tile, spec) {
        return Boolean(tile) && typeof tile === 'object'
            && Number.isInteger(tile.color) && tile.color >= 0 && tile.color < spec.colors
            && Number.isInteger(tile.shape) && tile.shape >= 0 && tile.shape < spec.shapes;
    }

    // Saved game: the full state. Invariants checked: placed + queued tiles
    // fill the board count, every adjacent placed pair matches, the seed is
    // placed, counters agree, and an 'over' save is really cleared or stuck.
    function isValidSavedGame(save) {
        if (!save || typeof save !== 'object') return false;
        const spec = MODES[save.mode];
        if (!spec) return false;
        const size = spec.cols * spec.rows;
        if (!Array.isArray(save.grid) || save.grid.length !== size) return false;
        if (!Array.isArray(save.queue) || !save.queue.every(t => isValidTile(t, spec))) return false;
        let placed = 0;
        for (let i = 0; i < size; i++) {
            const cell = save.grid[i];
            if (cell === null) continue;
            if (!isValidTile(cell, spec)) return false;
            placed++;
            const r = rowOf(spec.cols, i);
            const c = colOf(spec.cols, i);
            if (c + 1 < spec.cols && save.grid[i + 1] && !matches(cell, save.grid[i + 1])) return false;
            if (r + 1 < spec.rows && save.grid[i + spec.cols] && !matches(cell, save.grid[i + spec.cols])) return false;
        }
        if (save.placed !== placed || placed + save.queue.length !== size) return false;
        if (!Number.isInteger(save.seed) || save.seed < 0 || save.seed >= size || !save.grid[save.seed]) return false;
        if (!Number.isInteger(save.score) || save.score < 0 || save.score > MAX_SCORE) return false;
        if (!Number.isInteger(save.discardsLeft) || save.discardsLeft < 0 || save.discardsLeft > spec.discards) return false;
        if (!Number.isInteger(save.discardsUsed) || save.discardsUsed < 0
            || save.discardsUsed + save.discardsLeft !== spec.discards) return false;
        if (!['playing', 'over'].includes(save.phase)) return false;
        if (typeof save.cleared !== 'boolean') return false;
        if (save.cleared !== (save.queue.length === 0)) return false;
        if (save.phase === 'over' && !save.cleared
            && save.queue.slice(0, TRAY_SIZE)
                .some(tile => legalPlacements(save, tile).length > 0)) return false;
        if (save.phase === 'playing' && save.cleared) return false;
        if (!Number.isInteger(save.lastPlaced) || save.lastPlaced < 0 || save.lastPlaced >= size
            || !save.grid[save.lastPlaced]) return false;
        return true;
    }

    return { MODES, QUEUE_PREVIEW, TRAY_SIZE, POINTS_PER_TILE, EXTRA_NEIGHBOR_BONUS,
        DISCARD_PENALTY, DEFAULT_PLAYER_NAME, NAME_MAX, LEADERBOARD_LIMIT,
        MAX_SCORE, MAX_TILES, rowOf, colOf, mulberry32, neighborsOf, matches,
        generateSolution, growthOrder, newGame, legalPlacements, canPlace,
        placeTile, discardTile, simulateIntended, simulateBot,
        sanitizePlayerName, isValidEntry, compareEntries, normalizeEntries,
        entriesForMode, addLeaderboardEntry, isValidSavedGame };
});
