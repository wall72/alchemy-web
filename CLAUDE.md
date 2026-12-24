# Alchemy — project notes

Series game (Summing / FruitsNINE / SameGame / Lights Out / Rush Hour /
Sokoban / Bejeweled / Vexed / MineHunt / Memory / Plumber): keep the bright
series look, `logic.js` + tests, vanilla JS UI, localStorage keys prefixed
`alchemy-`, Apps Script leaderboard, PWA, GitHub Pages via Actions.

Rules that must not drift:

- PalmOS Alchemy style: Normal = 7 cols x 8 rows, 4 colours x 4 shapes,
  8 discards; Hard = 8x9, 5x5, 5 discards. One move = placing one tray
  tile (first three queued; next two previewed dimmed). A tile may go on
  an empty cell with at least one placed neighbour only if it matches
  EVERY neighbour by colour OR shape. Centre seed is pre-placed.
- Fair dealing by construction: generate a full valid board first
  (row-major, match left/top, no identical adjacents, reject boards with
  a colour/shape share over 38%), then deal its tiles in a growth order
  from the seed. Replaying the intended cells always clears — unit tests
  verify 1,000 deals per mode. Discard sends the chosen tray tile to the
  back of the queue (board stays fillable), -10 points, limited; the game
  ends on a full board (clear) or when no tray tile fits and no useful
  discard remains (stuck).
- Scoring: +10 per placement, +15 per extra neighbour beyond the first,
  -10 per discard (score floors at 0), clear bonus +200/+300. A
  discard-free clear always scores 1380 (normal) / 1850 (hard) because
  placement points sum over board edges regardless of order. Records
  rank by score descending, then tiles placed descending, per mode.
  Rules are stated in README and How to Play; keep in sync.
- Greedy tray bot (most neighbours, random tie-break, discard only when
  stuck, no lookahead) over 1,000 games per mode, seed 42: Normal placed
  p25/med/p75 51/52/53 of 56, score 885/925/1045, clear 0.2%; Hard
  placed 64/65/66 of 72, score 1145/1200/1255, clear 0%. Clears are
  deliberately rare; do not weaken the test bands without re-running the
  simulation.
- Saved game (`alchemy-save`, version 1) restores grid, queue, counters
  and tray selection; validated by `isValidSavedGame` (placed + queued =
  board size, adjacent placed pairs match, discard counters sum to the
  mode limit). E2E seeds that exact format, reloads, clears with the
  last tile, and saves a record.
- Board width uses `100dvh - 345px` so header + tray + actions fit a
  phone viewport; verify with a phone screenshot when touching layout.
  Tile padding is fixed px, not % (percentage padding resolves against
  the board width and shrinks runes). Rune tiles are pale tints with
  saturated border/symbol; check rendered contrast when touching tile
  styles (the MineHunt white-on-white lesson).
- Ship a real PNG `apple-touch-icon.png` (180x180) in the repo root,
  linked with the per-game query `?v=alchemy1` for both apple-touch-icon
  and rel=icon. Include the PNG in the workflow cp list and the service
  worker shell. Icon strip colour is purple (#8e24aa), 3x3 rune motif.
- Bump `CACHE` in `sw.js` in the same commit whenever a shell file
  changes, and update the e2e cache-version expectation with it.
- `config.js` ships with an empty `leaderboardApiUrl`; the real Apps
  Script URL goes in the `LEADERBOARD_API_URL` repository variable,
  never in git.
