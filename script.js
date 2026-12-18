(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const highScoreEl = document.getElementById('highScore');
  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayMsg = document.getElementById('overlayMsg');
  const overlayBtn = document.getElementById('overlayBtn');
  const startBtn = document.getElementById('startBtn');
  const resetSizeBtn = document.getElementById('resetSizeBtn');
  const gridWidthInput = document.getElementById('gridWidth');
  const gridHeightInput = document.getElementById('gridHeight');
  const controlsPanel = document.getElementById('controlsPanel');
  const gameWrapper = document.getElementById('gameWrapper');

  const HIGH_SCORE_KEY = 'snake-high-score';

  let gridW = 20;
  let gridH = 20;
  let cellSize = 20;
  let snake = [];
  let direction = { x: 1, y: 0 };
  let nextDirection = { x: 1, y: 0 };
  let food = { x: 0, y: 0 };
  let score = 0;
  let highScore = parseInt(localStorage.getItem(HIGH_SCORE_KEY) || '0', 10);
  let gameLoop = null;
  let isRunning = false;
  let isPaused = false;
  let speed = 120; // ms per tick

  highScoreEl.textContent = highScore;

  function computeDefaultGrid() {
    const wrapper = gameWrapper.getBoundingClientRect();
    const availableW = Math.max(200, wrapper.width - 16);
    const availableH = Math.max(200, wrapper.height - 16);
    const preferredCell = window.innerWidth < 500 ? 16 : 20;

    let cols = Math.floor(availableW / preferredCell);
    let rows = Math.floor(availableH / preferredCell);

    cols = Math.max(10, Math.min(36, cols));
    rows = Math.max(10, Math.min(36, rows));

    // Prefer a slightly wider board on landscape phones / desktop
    if (availableW / availableH > 1.2) {
      cols = Math.min(40, cols + 2);
    }

    return { w: cols, h: rows };
  }

  function applyAutoSize() {
    const { w, h } = computeDefaultGrid();
    gridWidthInput.value = w;
    gridHeightInput.value = h;
    gridW = w;
    gridH = h;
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
    scoreEl.textContent = score;
    speed = 120;
    randomFood();
  }

  function drawCell(x, y, color, radius = 0) {
    const px = x * cellSize;
    const py = y * cellSize;
    const pad = Math.max(1, cellSize * 0.08);
    ctx.fillStyle = color;
    if (radius > 0 && cellSize > 12) {
      const r = Math.min(radius, (cellSize - pad * 2) / 2);
      ctx.beginPath();
      ctx.roundRect(px + pad, py + pad, cellSize - pad * 2, cellSize - pad * 2, r);
      ctx.fill();
    } else {
      ctx.fillRect(px + pad, py + pad, cellSize - pad * 2, cellSize - pad * 2);
    }
  }

  function draw() {
    // Background
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle grid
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

    // Food
    drawCell(food.x, food.y, '#f97316', cellSize * 0.35);

    // Snake
    snake.forEach((seg, i) => {
      const isHead = i === 0;
      const color = isHead ? '#86efac' : '#4ade80';
      drawCell(seg.x, seg.y, color, isHead ? cellSize * 0.3 : cellSize * 0.2);
    });
  }

  function tick() {
    if (!isRunning || isPaused) return;

    direction = { ...nextDirection };
    const head = snake[0];
    const newHead = {
      x: head.x + direction.x,
      y: head.y + direction.y
    };

    // Wall collision
    if (
      newHead.x < 0 || newHead.x >= gridW ||
      newHead.y < 0 || newHead.y >= gridH
    ) {
      endGame();
      return;
    }

    // Self collision
    if (snake.some(s => s.x === newHead.x && s.y === newHead.y)) {
      endGame();
      return;
    }

    snake.unshift(newHead);

    if (newHead.x === food.x && newHead.y === food.y) {
      score += 10;
      scoreEl.textContent = score;
      if (score > highScore) {
        highScore = score;
        highScoreEl.textContent = highScore;
        localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
      }
      // Speed up slightly
      speed = Math.max(55, speed - 2);
      clearInterval(gameLoop);
      gameLoop = setInterval(tick, speed);
      randomFood();
    } else {
      snake.pop();
    }

    draw();
  }

  function startGame() {
    gridW = Math.max(8, Math.min(40, parseInt(gridWidthInput.value, 10) || 20));
    gridH = Math.max(8, Math.min(40, parseInt(gridHeightInput.value, 10) || 20));
    gridWidthInput.value = gridW;
    gridHeightInput.value = gridH;

    resizeCanvas();
    resetGame();
    draw();

    isRunning = true;
    isPaused = false;
    overlay.classList.add('hidden');
    controlsPanel.style.opacity = '0.55';

    if (gameLoop) clearInterval(gameLoop);
    gameLoop = setInterval(tick, speed);
  }

  function endGame() {
    isRunning = false;
    if (gameLoop) {
      clearInterval(gameLoop);
      gameLoop = null;
    }
    controlsPanel.style.opacity = '1';
    overlayTitle.textContent = 'Game Over';
    overlayMsg.textContent = `Score: ${score}` + (score >= highScore && score > 0 ? ' — New best!' : '');
    overlayBtn.textContent = 'Play Again';
    overlay.classList.remove('hidden');
  }

  function setDirection(dx, dy) {
    // Prevent 180° turns
    if (dx === -direction.x && dy === -direction.y) return;
    nextDirection = { x: dx, y: dy };
  }

  // Keyboard
  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', ' '].includes(key)) {
      e.preventDefault();
    }
    if (!isRunning && (key === 'enter' || key === ' ')) {
      startGame();
      return;
    }
    if (key === 'arrowup' || key === 'w') setDirection(0, -1);
    else if (key === 'arrowdown' || key === 's') setDirection(0, 1);
    else if (key === 'arrowleft' || key === 'a') setDirection(-1, 0);
    else if (key === 'arrowright' || key === 'd') setDirection(1, 0);
  });

  // Touch swipe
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
    if (absX > absY) {
      setDirection(dx > 0 ? 1 : -1, 0);
    } else {
      setDirection(0, dy > 0 ? 1 : -1);
    }
  }, { passive: true });

  // On-screen pad
  document.getElementById('mobilePad').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-dir]');
    if (!btn) return;
    const dir = btn.dataset.dir;
    if (dir === 'up') setDirection(0, -1);
    else if (dir === 'down') setDirection(0, 1);
    else if (dir === 'left') setDirection(-1, 0);
    else if (dir === 'right') setDirection(1, 0);
  });

  startBtn.addEventListener('click', startGame);
  overlayBtn.addEventListener('click', startGame);
  resetSizeBtn.addEventListener('click', () => {
    applyAutoSize();
    if (!isRunning) {
      resizeCanvas();
      resetGame();
      draw();
    }
  });

  window.addEventListener('resize', () => {
    if (isRunning) {
      resizeCanvas();
      draw();
    } else {
      applyAutoSize();
      resizeCanvas();
      resetGame();
      draw();
    }
  });

  // Init
  applyAutoSize();
  resizeCanvas();
  resetGame();
  draw();
})();
