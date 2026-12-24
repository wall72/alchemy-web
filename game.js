const {
    MODES, QUEUE_PREVIEW, TRAY_SIZE, rowOf, colOf, newGame, legalPlacements,
    placeTile, discardTile, isValidSavedGame,
    DEFAULT_PLAYER_NAME, sanitizePlayerName, normalizeEntries, entriesForMode,
    addLeaderboardEntry
} = AlchemyLogic;

const REMOTE_TIMEOUT_MS = 10000;
const DEFAULT_MODE = 'normal';

// localStorage keys are prefixed: GitHub Pages serves every wall72 game from one origin,
// so unprefixed keys would collide with sibling game saves.
const STORAGE_PREFIX = 'alchemy-';

const I18N = {
    en: {
        score: 'Score', tiles: 'Tiles', discards: 'Discards', tray: 'Tray',
        mode: 'Mode', modeNormal: 'Normal', modeHard: 'Hard',
        newGame: 'New Game', discard: 'Discard',
        records: 'Records', leaderboard: 'Leaderboard',
        nameLabel: 'Enter your name to save your record',
        namePlaceholder: 'Name (max 12 characters)',
        saveRecord: 'Save Record', saveAnon: 'Save as Anonymous',
        topRecords: modeName => `Top Records — ${modeName}`,
        continue: 'Continue', close: 'Close', language: 'Language',
        howToPlay: 'How to Play', boardLabel: 'Alchemy board', queueLabel: 'Rune tray',
        ready: 'Pick a tray tile, then tap a highlighted cell. Fill the whole board!',
        placed: points => `+${points}`,
        illegal: 'That tile must match every neighbour by colour or shape.',
        discarded: 'Discarded (-10). The tile went to the back of the queue.',
        noDiscard: 'No discards left.',
        cleared: 'Board complete!',
        stuck: 'Stuck! No tray tile fits.',
        inProgress: 'In Progress', noRecords: 'No records yet.',
        confirmNewGame: 'Discard the current game and start a new one?',
        confirmMode: 'Switching mode discards the current game. Continue?',
        status: (score, placed, total) => `Score ${score}, ${placed} of ${total} tiles placed.`,
        recordLine: (score, tiles) => `${score} pts · ${tiles} tiles`,
        htpPlaceTitle: 'Place —',
        htpPlace: 'One move is placing one tile from the tray (the first three queued tiles; the next two are previewed dimmed). Tap a tray tile to select it, then tap a highlighted cell. A tile may go next to the placed tiles only if it matches every neighbour by colour OR by rune shape. The double-bordered tile in the middle is the seed.',
        htpDiscardTitle: 'Discard —',
        htpDiscard: 'Discard sends the selected tray tile to the back of the queue and brings the next tile into the tray, for -10 points. Discards are limited (Normal 8, Hard 5). The game ends when the board is full, or no tray tile fits anywhere and no useful discard remains.',
        htpScoreTitle: 'Score —',
        htpScore: '+10 per tile placed, +15 for each extra neighbour beyond the first, so filling pockets last pays. Clear bonus +200 (Normal) / +300 (Hard); a clear without discards always scores the same, so records reward getting further with fewer discards. Records rank by score, then tiles placed.',
        htpModeTitle: 'Modes —',
        htpMode: 'Normal: 7x8 board, 4 colours x 4 shapes, 8 discards. Hard: 8x9 board, 5 colours x 5 shapes, 5 discards.',
        htpAssistTitle: 'Note —',
        htpAssist: 'Every deal is solvable: a full valid board is generated first and dealt in an order that can fill it, so getting stuck is about placement choices, not a bad deal. Your game is saved automatically. Keys: 1-3 select tray tile, D discard, N new game.',
        loading: 'Loading server records…', submitting: 'Saving your record…',
        offline: 'Cannot reach the server. Showing records from this device.',
        saveFailed: 'Could not save to the server. Saved on this device only.',
        saved: 'Record saved.'
    },
    ko: {
        score: '점수', tiles: '타일', discards: '버리기', tray: '트레이',
        mode: '모드', modeNormal: '보통', modeHard: '어려움',
        newGame: '새 게임', discard: '버리기',
        records: '기록 보기', leaderboard: '리더보드',
        nameLabel: '이름을 입력해 기록을 저장하세요',
        namePlaceholder: '이름 (최대 12자)',
        saveRecord: '기록 저장', saveAnon: '익명으로 저장',
        topRecords: modeName => `상위 기록 — ${modeName}`,
        continue: '계속하기', close: '닫기', language: '언어',
        howToPlay: '게임 방법', boardLabel: '알케미 보드', queueLabel: '룬 트레이',
        ready: '트레이 타일을 고르고 강조된 칸을 누르세요. 보드를 전부 채우면 됩니다!',
        placed: points => `+${points}`,
        illegal: '모든 이웃과 색이나 모양 중 하나는 같아야 합니다.',
        discarded: '버렸습니다 (-10). 타일은 대기열 맨 뒤로 갔습니다.',
        noDiscard: '버리기가 남지 않았습니다.',
        cleared: '보드 완성!',
        stuck: '막혔습니다! 트레이 타일이 들어갈 곳이 없습니다.',
        inProgress: '진행 중', noRecords: '기록이 없습니다.',
        confirmNewGame: '진행 중인 게임을 버리고 새 게임을 시작할까요?',
        confirmMode: '모드를 바꾸면 진행 중인 게임이 사라집니다. 계속할까요?',
        status: (score, placed, total) => `점수 ${score}, 타일 ${placed}/${total} 배치.`,
        recordLine: (score, tiles) => `${score}점 · 타일 ${tiles}개`,
        htpPlaceTitle: '배치 —',
        htpPlace: '1수는 트레이(대기열 앞 세 타일, 다음 두 개는 흐리게 미리보기)에서 타일 하나를 놓는 것입니다. 트레이 타일을 눌러 고른 뒤 강조된 칸을 누르세요. 타일은 이웃한 모든 타일과 색이나 룬 모양 중 하나가 같아야 놓을 수 있습니다. 가운데 이중 테두리 타일이 시작 타일입니다.',
        htpDiscardTitle: '버리기 —',
        htpDiscard: '버리기는 고른 트레이 타일을 대기열 맨 뒤로 보내고 다음 타일을 트레이로 가져오며 -10점입니다. 횟수 제한이 있습니다(보통 8회, 어려움 5회). 보드를 다 채우거나, 트레이 타일이 어디에도 안 들어가고 쓸 버리기도 없으면 게임이 끝납니다.',
        htpScoreTitle: '점수 —',
        htpScore: '타일마다 +10, 이웃이 둘 이상이면 추가 이웃마다 +15라 빈틈을 마지막에 메울수록 이득입니다. 완성 보너스 보통 +200, 어려움 +300. 버리기 없이 완성하면 점수는 항상 같아서, 기록은 더 멀리 가고 덜 버리는 쪽이 유리합니다. 기록은 점수, 그다음 배치한 타일 수 순입니다.',
        htpModeTitle: '모드 —',
        htpMode: '보통: 7x8 보드, 색 4 x 모양 4, 버리기 8회. 어려움: 8x9 보드, 색 5 x 모양 5, 버리기 5회.',
        htpAssistTitle: '참고 —',
        htpAssist: '모든 판은 풀 수 있게 나눠줍니다. 완성된 보드를 먼저 만들고 채울 수 있는 순서로 타일을 주므로, 막히는 건 나쁜 판이 아니라 배치 선택 때문입니다. 게임은 자동 저장됩니다. 키: 1-3 트레이 선택, D 버리기, N 새 게임.',
        loading: '서버 기록을 불러오는 중…', submitting: '기록을 저장하는 중…',
        offline: '서버에 연결할 수 없어 이 기기의 기록을 표시합니다.',
        saveFailed: '서버에 저장하지 못해 이 기기에만 기록했습니다.',
        saved: '기록을 저장했습니다.'
    }
};
const DEFAULT_LANGUAGE = 'en';
const MODE_KEYS = { normal: 'modeNormal', hard: 'modeHard' };
let language = DEFAULT_LANGUAGE;
const t = (key, ...args) => {
    const value = I18N[language][key];
    return typeof value === 'function' ? value(...args) : value;
};
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function readStorage(key) {
    try {
        const data = localStorage.getItem(STORAGE_PREFIX + key);
        return data ? JSON.parse(data) : null;
    } catch (error) {
        console.warn(`Failed to read "${key}". Resetting saved data.`, error);
        try { localStorage.removeItem(STORAGE_PREFIX + key); } catch (e) { /* unavailable */ }
        return null;
    }
}
function writeStorage(key, value) {
    try {
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (error) {
        console.warn(`Failed to save "${key}".`, error);
    }
}

// Rune tiles: pale tint of the colour, saturated border, saturated symbol.
// Shapes: 0 circle, 1 triangle, 2 diamond, 3 plus, 4 star.
const TILE_COLORS = [
    { main: '#e53935', bg: '#ffebee' },
    { main: '#ef6c00', bg: '#fff3e0' },
    { main: '#43a047', bg: '#e8f5e9' },
    { main: '#1e88e5', bg: '#e3f2fd' },
    { main: '#8e24aa', bg: '#f3e5f5' }
];
const SHAPE_SVG = [
    '<circle cx="50" cy="50" r="27"/>',
    '<path d="M50 20 L82 78 L18 78 Z"/>',
    '<path d="M50 16 L84 50 L50 84 L16 50 Z"/>',
    '<path d="M38 16 h24 v22 h22 v24 h-22 v22 h-24 v-22 h-22 v-24 h22 Z"/>',
    '<path d="M50 14 L62 39 L89 41 L67 58 L75 85 L50 69 L25 85 L33 58 L11 41 L38 39 Z"/>'
];
function runeHtml(tile) {
    const color = TILE_COLORS[tile.color];
    return `<div class="rune" data-color="${tile.color}" data-shape="${tile.shape}"`
        + ` style="background:${color.bg};border-color:${color.main}">`
        + `<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="${color.main}">${SHAPE_SVG[tile.shape]}</g></svg></div>`;
}

// Talks to the Google Apps Script web app (server/apps-script). Disabled when no URL is configured.
class RemoteLeaderboard {
    constructor(url) {
        this.url = typeof url === 'string' ? url.trim() : '';
    }
    get enabled() { return this.url !== ''; }

    async request(url, options = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
        try {
            const response = await fetch(url, { ...options, signal: controller.signal, redirect: 'follow' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (!data || data.ok !== true) throw new Error('Unexpected leaderboard response');
            return normalizeEntries(data.entries);
        } finally {
            clearTimeout(timer);
        }
    }

    list() {
        const url = new URL(this.url);
        url.searchParams.set('action', 'list');
        return this.request(url.toString());
    }

    // Sent as text/plain so the browser does not make a CORS preflight request (Apps Script cannot answer one).
    submit({ name, mode, score, tiles }) {
        return this.request(this.url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'submit', name, mode, score, tiles })
        });
    }
}

// Local records are always kept (offline fallback); server records, when loaded, are shown instead.
class LeaderboardManager {
    constructor() {
        this.entries = this.load();
        this.remoteEntries = null;
    }
    load() { return normalizeEntries(readStorage('leaderboard')); }
    addEntry(name, mode, score, tiles) {
        const entry = {
            name: sanitizePlayerName(name) || DEFAULT_PLAYER_NAME,
            mode, score, tiles,
            date: new Date().toISOString(),
            timestamp: Date.now()
        };
        // Re-read first so records saved by another tab are not overwritten.
        this.entries = addLeaderboardEntry(this.load(), entry);
        writeStorage('leaderboard', this.entries);
    }
    getTopEntries(mode, count = 10) {
        return entriesForMode(this.remoteEntries || this.entries, mode).slice(0, count);
    }
}

class AlchemyGame {
    constructor() {
        this.mode = DEFAULT_MODE;
        this.state = null;
        this.selectedTray = 0;
        this.submitted = true;
        this.generation = 0;
        this.tiles = [];
        this.cells = [];
        this.boardSignature = '';
        this.leaderboard = new LeaderboardManager();
        this.remote = new RemoteLeaderboard((window.ALCHEMY_CONFIG || {}).leaderboardApiUrl);
        this.remoteToken = 0;
        this.leaderboardStatusKey = '';
        this.initElements();
        this.initLanguage();
        const save = readStorage('save');
        if (isValidSavedGame(save)) this.restore(save);
        else this.deal(DEFAULT_MODE);
        this.syncModeButtons();
        this.render();
        this.loadRemoteLeaderboard();
    }

    get spec() { return MODES[this.mode]; }
    get phase() { return this.state ? this.state.phase : 'playing'; }

    initElements() {
        const $ = id => document.getElementById(id);
        this.gameScreen = $('gameScreen');
        this.leaderboardScreen = $('leaderboardScreen');
        this.boardElement = $('board');
        this.queueElement = $('queue');
        this.scoreElement = $('scoreCount');
        this.tilesElement = $('tilesCount');
        this.discardsElement = $('discardsCount');
        this.statusElement = $('status');
        this.noticeElement = $('notice');
        this.modeButtons = [...document.querySelectorAll('.mode-btn')];
        this.resultTitle = $('resultTitle');
        this.finalMode = $('finalMode');
        this.finalScore = $('finalScore');
        this.finalTiles = $('finalTiles');
        this.topRecordsTitle = $('topRecordsTitle');
        this.leaderboardEntries = $('leaderboardEntries');
        this.leaderboardStatus = $('leaderboardStatus');
        this.nameForm = $('nameForm');
        this.playerNameInput = $('playerName');
        this.newGameBtn = $('newGameBtn');
        this.continueBtn = $('continueBtn');
        this.discardBtn = $('discardBtn');

        $('newGameBtn2').addEventListener('click', () => this.confirmNewGame());
        $('recordsBtn').addEventListener('click', () => this.showResult());
        this.discardBtn.addEventListener('click', () => this.discard());
        this.newGameBtn.addEventListener('click', () => this.deal(this.mode));
        this.continueBtn.addEventListener('click', () => this.showGameScreen());
        this.modeButtons.forEach(button => {
            button.addEventListener('click', () => this.changeMode(button.dataset.mode));
        });
        this.nameForm.addEventListener('submit', event => {
            event.preventDefault();
            this.submitRecord(this.playerNameInput.value);
        });
        $('skipScoreBtn').addEventListener('click', () => this.submitRecord(''));

        this.boardElement.addEventListener('pointerdown', event => {
            if (event.button !== undefined && event.button !== 0) return;
            const cell = this.cellFromEvent(event);
            if (cell !== null) this.tapCell(cell);
        });
        this.boardElement.addEventListener('contextmenu', event => event.preventDefault());
        this.queueElement.addEventListener('click', event => {
            const item = event.target.closest('[data-tray]');
            if (item) this.selectTray(Number(item.dataset.tray));
        });

        document.addEventListener('keydown', event => {
            if (this.gameScreen.classList.contains('hidden')) return;
            if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
            if (event.key === 'n' || event.key === 'N') this.confirmNewGame();
            if (event.key === 'd' || event.key === 'D') this.discard();
            if (['1', '2', '3'].includes(event.key)) this.selectTray(Number(event.key) - 1);
        });

        this.howToPlayDialog = $('howToPlayDialog');
        document.addEventListener('click', event => {
            const trigger = event.target.closest('[data-action="howToPlay"]');
            if (trigger) this.howToPlayDialog.showModal();
        });
        $('howToPlayClose').addEventListener('click', () => this.howToPlayDialog.close());
        this.howToPlayDialog.addEventListener('click', event => {
            if (event.target === this.howToPlayDialog) this.howToPlayDialog.close();
        });
    }

    cellFromEvent(event) {
        const rect = this.boardElement.getBoundingClientRect();
        const c = Math.floor((event.clientX - rect.left) / rect.width * this.spec.cols);
        const r = Math.floor((event.clientY - rect.top) / rect.height * this.spec.rows);
        return r >= 0 && r < this.spec.rows && c >= 0 && c < this.spec.cols
            ? r * this.spec.cols + c : null;
    }

    initLanguage() {
        const saved = readStorage('language');
        language = saved === 'ko' ? 'ko' : DEFAULT_LANGUAGE;
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                language = btn.dataset.lang;
                writeStorage('language', language);
                this.applyLanguage();
            });
        });
        this.applyLanguage();
    }

    applyLanguage() {
        document.documentElement.lang = language;
        document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
        document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.lang === language));
        });
        if (this.state && this.phase === 'playing' && this.state.placed === 1) {
            this.noticeElement.textContent = t('ready');
        }
        this.renderLeaderboard();
        this.setLeaderboardStatus(this.leaderboardStatusKey);
        this.render();
    }

    deal(mode) {
        this.mode = mode;
        this.generation++;
        this.submitted = true;
        this.selectedTray = 0;
        this.boardSignature = '';
        this.state = newGame(mode);
        this.save();
        this.syncModeButtons();
        this.showGameScreen();
        this.noticeElement.textContent = t('ready');
        this.render();
        this.loadRemoteLeaderboard();
    }

    restore(save) {
        this.mode = save.mode;
        this.generation++;
        this.boardSignature = '';
        this.state = {
            mode: save.mode,
            grid: save.grid.map(cell => (cell ? { ...cell } : null)),
            seed: save.seed,
            queue: save.queue.map(tile => ({ ...tile })),
            score: save.score, placed: save.placed,
            discardsLeft: save.discardsLeft, discardsUsed: save.discardsUsed,
            phase: save.phase, cleared: save.cleared, lastPlaced: save.lastPlaced
        };
        this.selectedTray = Number.isInteger(save.selectedTray)
            ? Math.min(Math.max(save.selectedTray, 0), Math.max(0, Math.min(TRAY_SIZE, this.state.queue.length) - 1))
            : 0;
        this.submitted = save.submitted !== false;
        this.noticeElement.textContent = this.phase === 'over'
            ? t(this.state.cleared ? 'cleared' : 'stuck')
            : this.state.placed === 1 ? t('ready') : '';
    }

    save() {
        if (!this.state) return;
        writeStorage('save', {
            version: 1,
            ...this.state,
            grid: this.state.grid.map(cell => (cell ? { ...cell } : null)),
            queue: this.state.queue.map(tile => ({ ...tile })),
            selectedTray: this.selectedTray,
            submitted: this.submitted
        });
    }

    isInProgress() {
        return this.state && this.phase !== 'over' && this.state.placed > 1;
    }
    confirmNewGame() {
        if (this.isInProgress() && !window.confirm(t('confirmNewGame'))) return;
        this.deal(this.mode);
    }
    changeMode(mode) {
        if (mode === this.mode) return;
        if (this.isInProgress() && !window.confirm(t('confirmMode'))) return;
        this.deal(mode);
    }
    syncModeButtons() {
        this.modeButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.mode === this.mode)));
    }

    selectTray(index) {
        if (index < 0 || index >= Math.min(TRAY_SIZE, this.state.queue.length)) return;
        this.selectedTray = index;
        this.save();
        this.render();
    }

    tapCell(cell) {
        if (this.phase === 'over') return;
        const { state, event, points } = placeTile(this.state, cell, this.selectedTray);
        if (event === 'illegal') {
            this.noticeElement.textContent = t('illegal');
            return;
        }
        if (event === 'ignored') return;
        this.state = state;
        this.selectedTray = Math.min(this.selectedTray,
            Math.max(0, Math.min(TRAY_SIZE, this.state.queue.length) - 1));
        this.noticeElement.textContent = event === 'cleared' ? t('cleared')
            : event === 'stuck' ? t('stuck') : t('placed', points);
        this.afterAction(event);
    }

    discard() {
        if (this.phase === 'over') return;
        const { state, event } = discardTile(this.state, this.selectedTray);
        if (event === 'ignored') {
            this.noticeElement.textContent = t('noDiscard');
            return;
        }
        this.state = state;
        this.noticeElement.textContent = event === 'stuck' ? t('stuck') : t('discarded');
        this.afterAction(event);
    }

    afterAction(event) {
        if (this.phase === 'over') this.submitted = false;
        this.save();
        this.render();
        if (this.phase === 'over') {
            const gen = this.generation;
            delay(1300).then(() => { if (gen === this.generation) this.showResult(); });
        }
    }

    async loadRemoteLeaderboard() {
        if (!this.remote.enabled) { this.renderLeaderboard(); return; }
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('loading');
        try {
            const entries = await this.remote.list();
            if (token !== this.remoteToken) return;
            this.leaderboard.remoteEntries = entries;
            this.setLeaderboardStatus('');
        } catch (error) {
            if (token !== this.remoteToken) return;
            console.warn('Failed to load the server leaderboard.', error);
            this.leaderboard.remoteEntries = null;
            this.setLeaderboardStatus('offline');
        }
        this.renderLeaderboard();
    }

    showResult() {
        const over = this.phase === 'over';
        this.resultTitle.textContent = over
            ? t(this.state.cleared ? 'cleared' : 'stuck') : t('inProgress');
        this.finalMode.textContent = t(MODE_KEYS[this.mode]);
        this.finalScore.textContent = this.state ? this.state.score : 0;
        this.finalTiles.textContent = this.state ? this.state.placed : 0;
        this.renderLeaderboard();

        const awaitingName = over && !this.submitted;
        this.nameForm.classList.toggle('hidden', !awaitingName);
        if (awaitingName) {
            const remembered = readStorage('playerName');
            this.playerNameInput.value = typeof remembered === 'string' ? remembered : '';
        }
        this.gameScreen.classList.add('hidden');
        this.leaderboardScreen.classList.remove('hidden');
        this.continueBtn.classList.toggle('hidden', over);
        if (awaitingName) this.playerNameInput.focus();
        else (over ? this.newGameBtn : this.continueBtn).focus();
        this.loadRemoteLeaderboard();
    }

    setLeaderboardStatus(key) {
        this.leaderboardStatusKey = key;
        const text = key ? t(key) : '';
        if (this.leaderboardStatus.textContent !== text) this.leaderboardStatus.textContent = text;
    }

    async submitRecord(rawName) {
        if (this.phase !== 'over' || this.submitted) return;
        const name = sanitizePlayerName(rawName) || DEFAULT_PLAYER_NAME;
        const result = {
            name, mode: this.mode,
            score: this.state.score, tiles: this.state.placed
        };
        if (name !== DEFAULT_PLAYER_NAME) writeStorage('playerName', name);

        this.submitted = true;
        this.leaderboard.addEntry(result.name, result.mode, result.score, result.tiles);
        this.save();
        this.nameForm.classList.add('hidden');
        this.newGameBtn.focus();
        this.renderLeaderboard();

        if (!this.remote.enabled) return;
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('submitting');
        try {
            const entries = await this.remote.submit(result);
            if (token === this.remoteToken) {
                this.leaderboard.remoteEntries = entries;
                this.setLeaderboardStatus('saved');
            }
        } catch (error) {
            if (token === this.remoteToken) {
                console.warn('Failed to submit to the server leaderboard.', error);
                this.leaderboard.remoteEntries = null;
                this.setLeaderboardStatus('saveFailed');
            }
        }
        if (token === this.remoteToken) this.renderLeaderboard();
    }

    renderLeaderboard() {
        if (!this.leaderboardEntries) return;
        const entries = this.leaderboard.getTopEntries(this.mode);
        this.topRecordsTitle.textContent = t('topRecords', t(MODE_KEYS[this.mode]));
        this.leaderboardEntries.replaceChildren();
        if (entries.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'entries-empty';
            empty.textContent = t('noRecords');
            this.leaderboardEntries.appendChild(empty);
            return;
        }
        entries.forEach((entry, index) => {
            const date = new Date(entry.date);
            const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;
            const item = document.createElement('div');
            item.className = `entry rank-${index + 1}`;
            const rank = document.createElement('div');
            rank.className = 'entry-rank';
            rank.textContent = index + 1;
            const details = document.createElement('div');
            details.className = 'entry-details';
            const name = document.createElement('div');
            name.className = 'entry-name';
            name.textContent = entry.name;
            const score = document.createElement('div');
            score.className = 'entry-score';
            score.textContent = t('recordLine', entry.score, entry.tiles);
            const info = document.createElement('div');
            info.className = 'entry-info';
            info.textContent = dateStr;
            details.append(name, score, info);
            item.append(rank, details);
            this.leaderboardEntries.appendChild(item);
        });
    }

    showGameScreen() {
        this.gameScreen.classList.remove('hidden');
        this.leaderboardScreen.classList.add('hidden');
    }

    buildTiles() {
        const { cols, rows } = this.spec;
        const pctW = 100 / cols;
        const pctH = 100 / rows;
        const frag = document.createDocumentFragment();
        this.tiles = [];
        this.cells = [];
        for (let i = 0; i < cols * rows; i++) {
            const cell = document.createElement('div');
            cell.className = 'cell' + ((rowOf(cols, i) + colOf(cols, i)) % 2 ? ' alt' : '');
            cell.style.left = colOf(cols, i) * pctW + '%';
            cell.style.top = rowOf(cols, i) * pctH + '%';
            cell.style.width = pctW + '%';
            cell.style.height = pctH + '%';
            frag.appendChild(cell);
            this.cells.push(cell);
        }
        for (let i = 0; i < cols * rows; i++) {
            const tile = document.createElement('div');
            tile.dataset.index = i;
            tile.style.left = colOf(cols, i) * pctW + '%';
            tile.style.top = rowOf(cols, i) * pctH + '%';
            tile.style.width = pctW + '%';
            tile.style.height = pctH + '%';
            tile.className = 'tile';
            frag.appendChild(tile);
            this.tiles.push(tile);
        }
        this.boardElement.replaceChildren(frag);
    }

    render() {
        if (!this.state) return; // language init renders before the first deal
        const { cols, rows } = this.spec;
        this.boardElement.style.setProperty('--cols', cols);
        this.boardElement.style.setProperty('--rows', rows);
        if (this.mode !== this.boardSignature) {
            this.boardSignature = this.mode;
            this.buildTiles();
        }
        const selected = this.state.queue[this.selectedTray];
        const legal = new Set(this.phase === 'playing' && selected
            ? legalPlacements(this.state, selected).map(p => p.cell) : []);
        for (let i = 0; i < cols * rows; i++) {
            const tile = this.tiles[i];
            const cell = this.state.grid[i];
            const html = cell ? runeHtml(cell) : '';
            if (tile._html !== html) {
                tile._html = html;
                tile.innerHTML = html;
            }
            tile.className = 'tile'
                + (i === this.state.seed ? ' seed' : '')
                + (i === this.state.lastPlaced && this.state.placed > 1 ? ' last' : '');
            const base = 'cell' + ((rowOf(cols, i) + colOf(cols, i)) % 2 ? ' alt' : '');
            this.cells[i].className = base + (legal.has(i) ? ' legal' : '');
        }
        const preview = this.state.queue.slice(0, QUEUE_PREVIEW);
        const queueHtml = preview.map((tile, index) => {
            if (index < TRAY_SIZE) {
                return `<button type="button" class="queue-item${index === this.selectedTray ? ' selected' : ''}"`
                    + ` data-tray="${index}" aria-pressed="${index === this.selectedTray}">${runeHtml(tile)}</button>`;
            }
            return `${index === TRAY_SIZE ? '<div class="queue-divider"></div>' : ''}`
                + `<div class="queue-item preview">${runeHtml(tile)}</div>`;
        }).join('');
        if (this.queueElement._html !== queueHtml) {
            this.queueElement._html = queueHtml;
            this.queueElement.innerHTML = queueHtml;
        }
        this.scoreElement.textContent = this.state.score;
        this.tilesElement.textContent = `${this.state.placed}/${cols * rows}`;
        this.discardsElement.textContent = this.state.discardsLeft;
        this.discardBtn.disabled = this.phase !== 'playing'
            || this.state.discardsLeft <= 0 || this.state.queue.length <= TRAY_SIZE;
        this.statusElement.textContent = t('status', this.state.score, this.state.placed, cols * rows);
    }
}

let game;
if (document.getElementById('board')) {
    document.addEventListener('DOMContentLoaded', () => {
        game = new AlchemyGame();
    });
}

if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(error => console.warn('Service worker failed.', error));
    });
}
