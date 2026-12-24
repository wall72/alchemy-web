const { test, expect } = require('@playwright/test');
const L = require('../logic.js');

test.beforeEach(async ({ page }) => {
    // The shipped config.js may point at the real leaderboard; tests must never read or write it.
    await page.route('**/config.js', route => route.fulfill({
        contentType: 'text/javascript',
        body: "window.ALCHEMY_CONFIG = { leaderboardApiUrl: '' };"
    }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => msg.type() === 'error' && errors.push(msg.text()));
    test.info().errors = errors;
});

test.afterEach(() => {
    expect(test.info().errors).toEqual([]);
});

async function clickCell(page, index, cols, rows) {
    const box = await page.locator('#board').boundingBox();
    const x = box.x + (index % cols + 0.5) / cols * box.width;
    const y = box.y + (Math.floor(index / cols) + 0.5) / rows * box.height;
    await page.mouse.click(x, y);
}

function seedSave(state, overrides = {}) {
    return { version: 1, ...state, selectedTray: 0, submitted: true, ...overrides };
}

async function seed(page, save) {
    await page.addInitScript(value => {
        localStorage.setItem('alchemy-save', JSON.stringify(value));
    }, save);
}

test('deals a normal board: 56 cells, tray of three plus preview, v1 shell cache', async ({ page }) => {
    await seed(page, seedSave(L.newGame('normal', L.mulberry32(1))));
    await page.goto('/');
    await expect(page.locator('.tile')).toHaveCount(56);
    await expect(page.locator('.queue-item[data-tray]')).toHaveCount(3);
    await expect(page.locator('.queue-item.preview')).toHaveCount(2);
    await expect(page.locator('.queue-item.selected')).toHaveCount(1);
    await expect(page.locator('#scoreCount')).toHaveText('0');
    await expect(page.locator('#tilesCount')).toHaveText('1/56');
    await expect(page.locator('#discardsCount')).toHaveText('8');
    await expect(page.locator('.cell.legal').first()).toBeVisible();
    const sw = await page.evaluate(async () => (await fetch('sw.js')).text());
    expect(sw).toContain("'alchemy-v1'");
    expect(sw).toContain('apple-touch-icon.png');
});

test('placement on a legal cell scores; illegal tap and discard behave', async ({ page }) => {
    const state = L.newGame('normal', L.mulberry32(1));
    const legal = L.legalPlacements(state, state.queue[0]);
    expect(legal.length).toBeGreaterThan(0);
    await seed(page, seedSave({ ...state, score: 50 }));
    await page.goto('/');
    await clickCell(page, 0, 7, 8); // far corner: not adjacent to the seed
    await expect(page.locator('#notice')).toContainText('match every neighbour');
    await expect(page.locator('#tilesCount')).toHaveText('1/56');
    await clickCell(page, legal[0].cell, 7, 8);
    await expect(page.locator('#tilesCount')).toHaveText('2/56');
    await expect(page.locator('#scoreCount')).toHaveText(String(50 + 10 + 15 * (legal[0].neighbors - 1)));
    await expect(page.locator(`.tile[data-index="${legal[0].cell}"] .rune`)).toHaveCount(1);
    await page.locator('#discardBtn').click();
    await expect(page.locator('#discardsCount')).toHaveText('7');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('alchemy-save')));
    expect(saved.discardsUsed).toBe(1);
    expect(saved.placed).toBe(2);
});

test('tray selection switches the highlighted legal cells', async ({ page }) => {
    const state = L.newGame('normal', L.mulberry32(4));
    await seed(page, seedSave(state));
    await page.goto('/');
    await page.locator('.queue-item[data-tray="2"]').click();
    await expect(page.locator('.queue-item[data-tray="2"]')).toHaveClass(/selected/);
    const expected = L.legalPlacements(state, state.queue[2]).length;
    await expect(page.locator('.cell.legal')).toHaveCount(expected);
});

test('hard mode redeals 8x9 with 5 discards', async ({ page }) => {
    await seed(page, seedSave(L.newGame('normal', L.mulberry32(1))));
    await page.goto('/');
    await page.locator('.mode-btn[data-mode="hard"]').click();
    await expect(page.locator('.tile')).toHaveCount(72);
    await expect(page.locator('#tilesCount')).toHaveText('1/72');
    await expect(page.locator('#discardsCount')).toHaveText('5');
});

test('seeded near-complete save survives reload; last tile clears; record saves locally', async ({ page }) => {
    const rng = L.mulberry32(7);
    const solution = L.generateSolution('normal', rng);
    const order = L.growthOrder('normal', rng);
    const last = order[order.length - 1];
    const grid = solution.map((tile, i) => (i === last ? null : { ...tile }));
    const save = seedSave({
        mode: 'normal', grid, seed: order[0], queue: [{ ...solution[last] }],
        score: 1000, placed: 55, discardsLeft: 8, discardsUsed: 0,
        phase: 'playing', cleared: false, lastPlaced: order[order.length - 2]
    });
    await page.goto('/');
    await page.evaluate(value => {
        localStorage.setItem('alchemy-save', JSON.stringify(value));
    }, save);
    await page.reload();
    await expect(page.locator('#tilesCount')).toHaveText('55/56');
    await clickCell(page, last, 7, 8);
    await expect(page.locator('#leaderboardScreen')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('#resultTitle')).toHaveText('Board complete!');
    await expect(page.locator('#finalTiles')).toHaveText('56');
    const finalScore = Number(await page.locator('#finalScore').textContent());
    expect(finalScore).toBeGreaterThanOrEqual(1000 + 10 + 200); // tile + clear bonus
    await page.locator('#playerName').fill('tester');
    await page.locator('#nameForm button[type="submit"]').click();
    await expect(page.locator('.entry-name')).toHaveText('tester');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('alchemy-leaderboard')));
    expect(saved[0]).toMatchObject({ name: 'tester', mode: 'normal', tiles: 56 });
});

test('rune colours and legal highlight contrast with the board', async ({ page }) => {
    const state = L.newGame('normal', L.mulberry32(1));
    await seed(page, seedSave(state));
    await page.goto('/');
    const check = await page.evaluate(() => {
        const seedRune = document.querySelector('.tile.seed .rune');
        const legal = document.querySelector('.cell.legal');
        const board = getComputedStyle(document.querySelector('#board'));
        return {
            seedBorder: getComputedStyle(seedRune).borderTopColor,
            seedBg: getComputedStyle(seedRune).backgroundColor,
            symbolFill: seedRune.querySelector('g').getAttribute('fill'),
            legalBg: legal ? getComputedStyle(legal).backgroundImage : '',
            boardBg: board.backgroundImage,
            selectedShadow: getComputedStyle(document.querySelector('.queue-item.selected')).boxShadow
        };
    });
    expect(check.seedBorder).not.toBe(check.seedBg);
    expect(check.symbolFill).toMatch(/^#[0-9a-f]{6}$/i);
    expect(check.legalBg).toContain('gradient');
    expect(check.boardBg).toContain('gradient');
    expect(check.selectedShadow).toContain('251, 140, 0'); // orange highlight
});

test('records screen, language toggle, how to play', async ({ page }) => {
    await seed(page, seedSave(L.newGame('normal', L.mulberry32(1))));
    await page.goto('/');
    await page.locator('#recordsBtn').click();
    await expect(page.locator('#leaderboardScreen')).toBeVisible();
    await page.locator('#continueBtn').click();
    await expect(page.locator('#gameScreen')).toBeVisible();
    await page.locator('.lang-btn[data-lang="ko"]').first().click();
    await expect(page.locator('#newGameBtn2')).toHaveText('새 게임');
    await expect(page.locator('#discardBtn')).toHaveText('버리기');
    await page.locator('[data-action="howToPlay"]').first().click();
    await expect(page.locator('#howToPlayDialog')).toBeVisible();
    await page.locator('#howToPlayClose').click();
});
