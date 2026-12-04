'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - pale blue
  '#ffb74d', // L - orange
  '#b0bec5', // N - tuerca (gris metálico)
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // N - tuerca (hueco central)
];

const LINE_SCORES = [0, 100, 300, 500, 800];

// Cada skin define su propia paleta (mismo índice que COLORS) y un estilo de dibujo.
// Neon fuerza fondo oscuro del tablero (ver style.css) porque el glow no se lee bien en claro.
const SKINS = {
  retro: { colors: COLORS, style: 'flat' },
  neon: {
    colors: [null, '#00e5ff', '#faff00', '#ff00ff', '#39ff14', '#ff1744', '#00b0ff', '#ff9100', '#e0e0e0'],
    style: 'neon',
  },
  pastel: {
    colors: [null, '#a8d8ea', '#ffe8a3', '#dcb8e8', '#b8e6c1', '#f7b8c2', '#b8cdf0', '#ffcc99', '#d8d8e0'],
    style: 'pastel',
  },
  pixel: {
    colors: [null, '#00b8d4', '#f9d71c', '#ab47bc', '#66bb6a', '#ef5350', '#42a5f5', '#ff8a3d', '#9e9e9e'],
    style: 'pixel',
  },
};
const SKIN_NAMES = Object.keys(SKINS);

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeToggle = document.getElementById('theme-toggle');
const pauseOverlay = document.getElementById('pause-overlay');
const resumeBtn = document.getElementById('resume-btn');
const restartBtnPause = document.getElementById('restart-btn-pause');
const controlsToggleBtn = document.getElementById('controls-toggle-btn');
const pauseControlsList = document.getElementById('pause-controls-list');
const sidebarControlsList = document.getElementById('sidebar-controls-list');
const startLevelSelect = document.getElementById('start-level-select');
const skinSelect = document.getElementById('skin-select');

pauseControlsList.innerHTML = sidebarControlsList.innerHTML;

const startOverlay = document.getElementById('start-overlay');
const startHighscoreList = document.getElementById('start-highscore-list');
const startBestCombo = document.getElementById('start-best-combo');
const startMaxLines = document.getElementById('start-max-lines');
const resetScoresBtnStart = document.getElementById('reset-scores-btn-start');
const playBtn = document.getElementById('play-btn');

const nameEntry = document.getElementById('name-entry');
const nameInput = document.getElementById('name-input');
const saveScoreBtn = document.getElementById('save-score-btn');
const overlayBestCombo = document.getElementById('overlay-best-combo');
const overlayMaxLines = document.getElementById('overlay-max-lines');
const highscoreList = document.getElementById('highscore-list');
const resetScoresBtn = document.getElementById('reset-scores-btn');

const THEME_KEY = 'tetris-theme';
const START_LEVEL_KEY = 'tetris-start-level';
const SKIN_KEY = 'tetris-skin';
const HIGHSCORES_KEY = 'tetris-highscores';
const STATS_KEY = 'tetris-stats';
const MAX_HIGHSCORES = 5;

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId, startLevel, skin;
let combo, comboMax;

// gameOver=true hasta el primer init() (botón "Jugar"): bloquea el keydown listener,
// que ya está registrado, para que no toque current/board mientras aún son undefined.
gameOver = true;

function applyTheme(theme) {
  document.body.classList.toggle('light', theme === 'light');
  themeToggle.checked = theme === 'light';
  localStorage.setItem(THEME_KEY, theme);
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  applyTheme(saved === 'light' ? 'light' : 'dark');
}

themeToggle.addEventListener('change', () => {
  applyTheme(themeToggle.checked ? 'light' : 'dark');
});

function getStartLevel() {
  const saved = parseInt(localStorage.getItem(START_LEVEL_KEY), 10);
  return saved >= 1 && saved <= 10 ? saved : 1;
}

function initStartLevelSelect() {
  for (let i = 1; i <= 10; i++) {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = i;
    startLevelSelect.appendChild(opt);
  }
  startLevelSelect.value = getStartLevel();
}

startLevelSelect.addEventListener('change', () => {
  localStorage.setItem(START_LEVEL_KEY, startLevelSelect.value);
});

function applySkin(name) {
  skin = SKIN_NAMES.includes(name) ? name : 'retro';
  SKIN_NAMES.forEach(n => document.body.classList.toggle(`skin-${n}`, n === skin));
  skinSelect.value = skin;
  localStorage.setItem(SKIN_KEY, skin);
  // Re-renderiza al instante aunque el juego esté en pausa o game over.
  if (board && current && next) {
    draw();
    drawNext();
  }
}

function initSkin() {
  const saved = localStorage.getItem(SKIN_KEY);
  applySkin(SKIN_NAMES.includes(saved) ? saved : 'retro');
}

skinSelect.addEventListener('change', () => {
  applySkin(skinSelect.value);
});

function loadHighscores() {
  try {
    const raw = localStorage.getItem(HIGHSCORES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHighscores(list) {
  try {
    localStorage.setItem(HIGHSCORES_KEY, JSON.stringify(list));
  } catch {
    // localStorage no disponible: seguimos sin persistir
  }
}

function loadStats() {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      bestCombo: (parsed && Number(parsed.bestCombo)) || 0,
      maxLines: (parsed && Number(parsed.maxLines)) || 0,
    };
  } catch {
    return { bestCombo: 0, maxLines: 0 };
  }
}

function saveStats(stats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // localStorage no disponible: seguimos sin persistir
  }
}

function qualifiesForHighscore(sc) {
  const list = loadHighscores();
  if (list.length < MAX_HIGHSCORES) return true;
  return sc > list[list.length - 1].score;
}

function renderHighscores(listEl, highlightIndex) {
  const list = loadHighscores();
  listEl.textContent = '';
  const padSlots = !!listEl.closest('#overlay');
  if (list.length === 0 && !padSlots) {
    const li = document.createElement('li');
    li.className = 'highscore-empty';
    li.textContent = 'Sin puntuaciones aún';
    listEl.appendChild(li);
    return;
  }
  list.forEach((entry, i) => {
    const li = document.createElement('li');
    if (i === highlightIndex) li.classList.add('highscore-new');
    const name = document.createElement('span');
    name.className = 'hs-name';
    name.textContent = entry.name;
    const sc = document.createElement('span');
    sc.className = 'hs-score';
    sc.textContent = Number(entry.score).toLocaleString();
    li.appendChild(name);
    li.appendChild(sc);
    listEl.appendChild(li);
  });
  if (padSlots) {
    for (let i = list.length; i < 5; i++) {
      const li = document.createElement('li');
      li.classList.add('hs-placeholder');
      const name = document.createElement('span');
      name.className = 'hs-name';
      name.textContent = '---';
      const sc = document.createElement('span');
      sc.className = 'hs-score';
      sc.textContent = '0';
      li.appendChild(name);
      li.appendChild(sc);
      listEl.appendChild(li);
    }
  }
}

function updateStatsDisplays() {
  const stats = loadStats();
  startBestCombo.textContent = stats.bestCombo;
  startMaxLines.textContent = stats.maxLines;
  overlayBestCombo.textContent = stats.bestCombo;
  overlayMaxLines.textContent = stats.maxLines;
}

function resetHighscores() {
  if (!confirm('¿Borrar la tabla de records y las estadísticas guardadas?')) return;
  saveHighscores([]);
  saveStats({ bestCombo: 0, maxLines: 0 });
  renderHighscores(startHighscoreList, -1);
  renderHighscores(highscoreList, -1);
  updateStatsDisplays();
}

function saveScore() {
  const rawName = nameInput.value.trim();
  const name = (rawName || 'JUGADOR').slice(0, 12);
  const entry = { name, score, lines, combo: comboMax, date: new Date().toISOString() };
  const list = loadHighscores();
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  const idx = list.indexOf(entry);
  const trimmed = list.slice(0, MAX_HIGHSCORES);
  saveHighscores(trimmed);
  nameEntry.classList.add('hidden');
  renderHighscores(highscoreList, idx < MAX_HIGHSCORES ? idx : -1);
  renderHighscores(startHighscoreList, -1);
}

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * (PIECES.length - 1)) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = startLevel + Math.floor(lines / 10);
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
  return cleared;
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  const cleared = clearLines();
  if (cleared > 0) {
    combo++;
    if (combo > comboMax) comboMax = combo;
  } else {
    combo = 0;
  }
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const def = SKINS[skin] || SKINS.retro;
  const color = def.colors[colorIndex];
  const px = x * size + 1;
  const py = y * size + 1;
  const s = size - 2;
  context.globalAlpha = alpha ?? 1;
  switch (def.style) {
    case 'neon':
      drawNeonBlock(context, px, py, s, color);
      break;
    case 'pastel':
      drawPastelBlock(context, px, py, s, color);
      break;
    case 'pixel':
      drawPixelBlock(context, px, py, s, color);
      break;
    default:
      drawFlatBlock(context, px, py, s, color);
  }
  context.globalAlpha = 1;
  context.shadowBlur = 0; // por si el estilo activo dejó glow puesto
}

function drawFlatBlock(context, px, py, s, color) {
  context.fillStyle = color;
  context.fillRect(px, py, s, s);
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(px, py, s, 4);
}

function drawNeonBlock(context, px, py, s, color) {
  // relleno translúcido + borde brillante con glow
  context.fillStyle = color;
  context.globalAlpha *= 0.3;
  context.fillRect(px, py, s, s);
  context.globalAlpha /= 0.3;
  context.strokeStyle = color;
  context.shadowColor = color;
  context.shadowBlur = 12;
  context.lineWidth = 2;
  context.strokeRect(px + 1.5, py + 1.5, s - 3, s - 3);
}

function pathRoundRect(context, x, y, w, h, r) {
  if (context.roundRect) {
    context.roundRect(x, y, w, h, r);
    return;
  }
  // fallback manual con quadraticCurveTo para navegadores sin roundRect
  context.moveTo(x + r, y);
  context.lineTo(x + w - r, y);
  context.quadraticCurveTo(x + w, y, x + w, y + r);
  context.lineTo(x + w, y + h - r);
  context.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  context.lineTo(x + r, y + h);
  context.quadraticCurveTo(x, y + h, x, y + h - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}

function drawPastelBlock(context, px, py, s, color) {
  const r = Math.min(6, s / 3);
  context.fillStyle = color;
  context.beginPath();
  pathRoundRect(context, px, py, s, s, r);
  context.fill();
  context.fillStyle = 'rgba(255,255,255,0.35)';
  context.beginPath();
  pathRoundRect(context, px + 2, py + 2, s - 4, 4, 2);
  context.fill();
}

function drawPixelBlock(context, px, py, s, color) {
  context.fillStyle = color;
  context.fillRect(px, py, s, s);
  // rejilla de sub-píxeles determinista (misma posición cada frame, no aleatoria)
  const sub = 4;
  const subSize = s / sub;
  context.fillStyle = 'rgba(255,255,255,0.18)';
  for (let i = 0; i < sub; i++)
    for (let j = 0; j < sub; j++)
      if ((i + j) % 2 === 0) context.fillRect(px + i * subSize, py + j * subSize, subSize, subSize);
  context.strokeStyle = 'rgba(0,0,0,0.3)';
  context.lineWidth = 1;
  context.strokeRect(px + 0.5, py + 0.5, s - 1, s - 1);
}

function drawGrid() {
  ctx.strokeStyle = getComputedStyle(document.body).getPropertyValue('--grid-line').trim();
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  let minR = Infinity, maxR = -1, minC = Infinity, maxC = -1;
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      if (shape[r][c]) {
        minR = Math.min(minR, r); maxR = Math.max(maxR, r);
        minC = Math.min(minC, c); maxC = Math.max(maxC, c);
      }
  const cells = nextCanvas.width / NB;
  const offX = (cells - (maxC - minC + 1)) / 2 - minC;
  const offY = (nextCanvas.height / NB - (maxR - minR + 1)) / 2 - minR;
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;

  const stats = loadStats();
  let statsChanged = false;
  if (comboMax > stats.bestCombo) { stats.bestCombo = comboMax; statsChanged = true; }
  if (lines > stats.maxLines) { stats.maxLines = lines; statsChanged = true; }
  if (statsChanged) saveStats(stats);
  updateStatsDisplays();

  overlay.classList.remove('hidden');

  if (qualifiesForHighscore(score)) {
    nameEntry.classList.remove('hidden');
    nameInput.value = '';
    renderHighscores(highscoreList, -1);
    nameInput.focus();
  } else {
    nameEntry.classList.add('hidden');
    renderHighscores(highscoreList, -1);
  }
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    pauseOverlay.classList.add('hidden');
    lastTime = performance.now();
    dropAccum = 0;
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    pauseOverlay.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  if (gameOver) return;
  animId = requestAnimationFrame(loop);
}

function init() {
  initTheme();
  board = createBoard();
  score = 0;
  lines = 0;
  startLevel = getStartLevel();
  level = startLevel;
  paused = false;
  gameOver = false;
  dropInterval = Math.max(100, 1000 - (level - 1) * 90);
  dropAccum = 0;
  combo = 0;
  comboMax = 0;
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  initSkin();
  overlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  nameEntry.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  const active = document.activeElement;
  if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
  if (e.code === 'KeyP' || e.code === 'Escape') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

resumeBtn.addEventListener('click', () => {
  if (paused) togglePause();
});

restartBtnPause.addEventListener('click', () => {
  pauseOverlay.classList.add('hidden');
  init();
});

controlsToggleBtn.addEventListener('click', () => {
  const isHidden = pauseControlsList.classList.toggle('hidden');
  controlsToggleBtn.textContent = isHidden ? 'Ver controles' : 'Ocultar controles';
});

initStartLevelSelect();

playBtn.addEventListener('click', () => {
  startOverlay.classList.add('hidden');
  init();
});

saveScoreBtn.addEventListener('click', saveScore);
nameInput.addEventListener('keydown', e => {
  if (e.code === 'Enter') { e.preventDefault(); saveScore(); }
});

resetScoresBtnStart.addEventListener('click', resetHighscores);
resetScoresBtn.addEventListener('click', resetHighscores);

initTheme();
initSkin();
renderHighscores(startHighscoreList, -1);
updateStatsDisplays();
