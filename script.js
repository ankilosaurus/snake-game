(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const levelEl = document.getElementById('level');
  const highScoreEl = document.getElementById('highScore');
  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayMsg = document.getElementById('overlayMsg');
  const overlayBtn = document.getElementById('overlayBtn');
  const settingsOverlay = document.getElementById('settingsOverlay');
  const gridWidthInput = document.getElementById('gridWidth');
  const gridHeightInput = document.getElementById('gridHeight');
  const autoSizeBtn = document.getElementById('autoSizeBtn');
  const confirmStartBtn = document.getElementById('confirmStartBtn');
  const cancelSettingsBtn = document.getElementById('cancelSettingsBtn');
  const gameWrapper = document.getElementById('gameWrapper');

  const HIGH_SCORE_KEY = 'snake-high-score';

  // Speed: level 1 is intentionally slow; each level steps up clearly
  const BASE_SPEED_MS = 260;   // level 1
  const SPEED_STEP_MS = 28;    // subtract per level
  const MIN_SPEED_MS = 70;
  const FOOD_PER_LEVEL = 5;    // clear level-up every 5 foods

  let gridW = 20;
  let gridH = 20;
  let cellSize = 20;
  let snake = [];
  let direction = { x: 1, y: 0 };
  let nextDirection = { x: 1, y: 0 };
  let food = { x: 0, y: 0 };
  let score = 0;
  let level = 1;
  let foodsEaten = 0;
  let highScore = parseInt(localStorage.getItem(HIGH_SCORE_KEY) || '0', 10);
  let gameLoop = null;
  let isRunning = false;

  highScoreEl.textContent = highScore;

  function speedForLevel(lv) {
    return Math.max(MIN_SPEED_MS, BASE_SPEED_MS - (lv - 1) * SPEED_STEP_MS);
  }

  function computeDefaultGrid() {
    const wrapper = gameWrapper.getBoundingClientRect();
    const availableW = Math.max(200, wrapper.width - 16);
    const availableH = Math.max(200, wrapper.height - 16);
    const preferredCell = window.innerWidth < 500 ? 16 : 20;

    let cols = Math.floor(availableW / preferredCell);
    let rows = Math.floor(availableH / preferredCell);

    cols = Math.max(10, Math.min(36, cols));
    rows = Math.max(10, Math.min(36, rows));

    if (availableW / availableH > 1.2) {
      cols = Math.min(40, cols + 2);
    }

    return { w: cols, h: rows };
  }

  function applyAutoSizeToInputs() {
    const { w, h } = computeDefaultGrid();
    gridWidthInput.value = w;
    gridHeightInput.value = h;
  }

  function resizeCanvas() {
    const wrapper = gameWrapper.getBoundingClientRect();
    const maxW = wrapper.width - 8;
    const maxH = wrapper.height - 8;

    cellSize = Math.floor(Math.min(maxW / gridW, maxH / gridH));
    cellSize = Math.max(10, cellSize);

    canvas.width = gridW * cellSize;
    canvas.height = gridH * cellSize;
  }

  function randomFood() {
    const occupied = new Set(snake.map(s => `${s.x},${s.y}`));
    let x, y, attempts = 0;
    do {
      x = Math.floor(Math.random() * gridW);
      y = Math.floor(Math.random() * gridH);
      attempts++;
      if (attempts > 500) break;
    } while (occupied.has(`${x},${y}`));
    food = { x, y };
  }

  function resetGame() {
    const startX = Math.floor(gridW / 2);
    const startY = Math.floor(gridH / 2);
    snake = [
      { x: startX, y: startY },
      { x: startX - 1, y: startY },
      { x: startX - 2, y: startY }
    ];
    direction = { x: 1, y: 0 };
    nextDirection = { x: 1, y: 0 };
    score = 0;
    level = 1;
    foodsEaten = 0;
    scoreEl.textContent = score;
    levelEl.textContent = level;
    randomFood();
  }

  function drawCell(x, y, color, radius = 0) {
    const px = x * cellSize;
    const py = y * cellSize;
    const pad = Math.max(1, cellSize * 0.08);
    ctx.fillStyle = color;
    if (radius > 0 && cellSize > 12 && ctx.roundRect) {
      const r = Math.min(radius, (cellSize - pad * 2) / 2);
      ctx.beginPath();
      ctx.roundRect(px + pad, py + pad, cellSize - pad * 2, cellSize - pad * 2, r);
      ctx.fill();
    } else {
      ctx.fillRect(px + pad, py + pad, cellSize - pad * 2, cellSize - pad * 2);
    }
  }

  function draw() {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= gridW; x++) {
      ctx.beginPath();
      ctx.moveTo(x * cellSize, 0);
      ctx.lineTo(x * cellSize, canvas.height);
      ctx.stroke();
    }
    for (let y = 0; y <= gridH; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * cellSize);
      ctx.lineTo(canvas.width, y * cellSize);
      ctx.stroke();
    }

    drawCell(food.x, food.y, '#f97316', cellSize * 0.35);

    snake.forEach((seg, i) => {
      const isHead = i === 0;
      drawCell(seg.x, seg.y, isHead ? '#86efac' : '#4ade80', isHead ? cellSize * 0.3 : cellSize * 0.2);
    });
  }

  function restartLoop() {
    if (gameLoop) clearInterval(gameLoop);
    gameLoop = setInterval(tick, speedForLevel(level));
  }

  function tick() {
    if (!isRunning) return;

    direction = { ...nextDirection };
    const head = snake[0];
    const newHead = {
      x: head.x + direction.x,
      y: head.y + direction.y
    };

    if (
      newHead.x < 0 || newHead.x >= gridW ||
      newHead.y < 0 || newHead.y >= gridH
    ) {
      endGame();
      return;
    }

    if (snake.some(s => s.x === newHead.x && s.y === newHead.y)) {
      endGame();
      return;
    }

    snake.unshift(newHead);

    if (newHead.x === food.x && newHead.y === food.y) {
      score += 10;
      foodsEaten += 1;
      scoreEl.textContent = score;

      if (score > highScore) {
        highScore = score;
        highScoreEl.textContent = highScore;
        localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
      }

      // Clear level-up: every FOOD_PER_LEVEL foods → level +1, speed steps up
      const newLevel = Math.floor(foodsEaten / FOOD_PER_LEVEL) + 1;
      if (newLevel > level) {
        level = newLevel;
        levelEl.textContent = level;
        restartLoop();
      }

      randomFood();
    } else {
      snake.pop();
    }

    draw();
  }

  function openSettings() {
    applyAutoSizeToInputs();
    overlay.classList.add('hidden');
    settingsOverlay.classList.remove('hidden');
  }

  function closeSettings() {
    settingsOverlay.classList.add('hidden');
    if (!isRunning) {
      overlay.classList.remove('hidden');
    }
  }

  function startGame() {
    gridW = Math.max(8, Math.min(40, parseInt(gridWidthInput.value, 10) || 20));
    gridH = Math.max(8, Math.min(40, parseInt(gridHeightInput.value, 10) || 20));
    gridWidthInput.value = gridW;
    gridHeightInput.value = gridH;

    settingsOverlay.classList.add('hidden');
    overlay.classList.add('hidden');

    resizeCanvas();
    resetGame();
    draw();

    isRunning = true;
    restartLoop();
  }

  function endGame() {
    isRunning = false;
    if (gameLoop) {
      clearInterval(gameLoop);
      gameLoop = null;
    }
    overlayTitle.textContent = 'Game Over';
    overlayMsg.textContent =
      `Score: ${score} · Level ${level}` +
      (score >= highScore && score > 0 ? ' — New best!' : '');
    overlayBtn.textContent = 'Play Again';
    overlay.classList.remove('hidden');
  }

  function setDirection(dx, dy) {
    if (dx === -direction.x && dy === -direction.y) return;
    nextDirection = { x: dx, y: dy };
  }

  // Keyboard
  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', ' '].includes(key)) {
      e.preventDefault();
    }

    if (!isRunning && !settingsOverlay.classList.contains('hidden')) {
      if (key === 'enter') startGame();
      return;
    }

    if (!isRunning && (key === 'enter' || key === ' ')) {
      openSettings();
      return;
    }

    if (key === 'arrowup' || key === 'w') setDirection(0, -1);
    else if (key === 'arrowdown' || key === 's') setDirection(0, 1);
    else if (key === 'arrowleft' || key === 'a') setDirection(-1, 0);
    else if (key === 'arrowright' || key === 'd') setDirection(1, 0);
  });

  // Touch swipe on canvas
  let touchStartX = 0;
  let touchStartY = 0;
  canvas.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
  }, { passive: true });

  canvas.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (Math.max(absX, absY) < 24) return;
    if (absX > absY) setDirection(dx > 0 ? 1 : -1, 0);
    else setDirection(0, dy > 0 ? 1 : -1);
  }, { passive: true });

  document.getElementById('mobilePad').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-dir]');
    if (!btn) return;
    const dir = btn.dataset.dir;
    if (dir === 'up') setDirection(0, -1);
    else if (dir === 'down') setDirection(0, 1);
    else if (dir === 'left') setDirection(-1, 0);
    else if (dir === 'right') setDirection(1, 0);
  });

  overlayBtn.addEventListener('click', openSettings);
  autoSizeBtn.addEventListener('click', applyAutoSizeToInputs);
  confirmStartBtn.addEventListener('click', startGame);
  cancelSettingsBtn.addEventListener('click', closeSettings);

  window.addEventListener('resize', () => {
    if (isRunning) {
      resizeCanvas();
      draw();
    } else {
      const { w, h } = computeDefaultGrid();
      gridW = w;
      gridH = h;
      resizeCanvas();
      resetGame();
      draw();
    }
  });

  // Init: auto grid for idle preview board
  const def = computeDefaultGrid();
  gridW = def.w;
  gridH = def.h;
  resizeCanvas();
  resetGame();
  draw();
})();
