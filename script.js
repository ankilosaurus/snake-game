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
  const pauseOverlay = document.getElementById('pauseOverlay');
  const midSettingsOverlay = document.getElementById('midSettingsOverlay');
  const gridWidthInput = document.getElementById('gridWidth');
  const gridHeightInput = document.getElementById('gridHeight');
  const autoSizeBtn = document.getElementById('autoSizeBtn');
  const confirmStartBtn = document.getElementById('confirmStartBtn');
  const cancelSettingsBtn = document.getElementById('cancelSettingsBtn');
  const controlModeSelect = document.getElementById('controlMode');
  const soundEnabledCheck = document.getElementById('soundEnabled');
  const midControlMode = document.getElementById('midControlMode');
  const midSoundEnabled = document.getElementById('midSoundEnabled');
  const pauseBtn = document.getElementById('pauseBtn');
  const resumeBtn = document.getElementById('resumeBtn');
  const pauseSettingsBtn = document.getElementById('pauseSettingsBtn');
  const quitBtn = document.getElementById('quitBtn');
  const midSettingsBack = document.getElementById('midSettingsBack');
  const midSettingsSave = document.getElementById('midSettingsSave');
  const gameWrapper = document.getElementById('gameWrapper');
  const mobilePad = document.getElementById('mobilePad');

  const HIGH_SCORE_KEY = 'snake-high-score';
  const SETTINGS_KEY = 'snake-settings';
  const BASE_SPEED_MS = 260;
  const SPEED_STEP_MS = 28;
  const MIN_SPEED_MS = 70;
  const FOOD_PER_LEVEL = 5;
  const TILT_THRESHOLD = 18; // degrees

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
  let isPaused = false;
  let animPhase = 0;

  // Settings
  let controlMode = 'buttons'; // buttons | tilt | both
  let soundOn = true;
  let tiltListening = false;

  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    if (saved.controlMode) controlMode = saved.controlMode;
    if (typeof saved.soundOn === 'boolean') soundOn = saved.soundOn;
  } catch (_) {}

  highScoreEl.textContent = highScore;
  controlModeSelect.value = controlMode;
  soundEnabledCheck.checked = soundOn;

  // -------- Audio --------
  let audioCtx = null;
  let musicTimer = null;
  let musicMaster = null;
  let musicPlaying = false;

  function ensureAudioSync() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!audioCtx) audioCtx = new AC();
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  async function ensureAudio() {
    const ctxA = ensureAudioSync();
    if (!ctxA) return null;
    if (ctxA.state === 'suspended') {
      try { await ctxA.resume(); } catch (_) {}
    }
    return ctxA;
  }

  function playTone(freq, start, dur, type, peak, dest) {
    if (!audioCtx) return;
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(peak, start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(dest || audioCtx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.03);
  }

  function playEatSound() {
    if (!soundOn) return;
    const ctxA = ensureAudioSync();
    if (!ctxA) return;
    const t = ctxA.currentTime;
    // Gains are relative; final loudness follows device volume
    playTone(523.25, t, 0.1, 'sine', 0.35);
    playTone(659.25, t + 0.07, 0.11, 'sine', 0.3);
    playTone(783.99, t + 0.14, 0.14, 'triangle', 0.22);
  }

  function playGameOverSound() {
    if (!soundOn) return;
    const ctxA = ensureAudioSync();
    if (!ctxA) return;
    const t = ctxA.currentTime;
    playTone(392, t, 0.16, 'sine', 0.28);
    playTone(311.13, t + 0.14, 0.2, 'sine', 0.22);
    playTone(246.94, t + 0.3, 0.28, 'triangle', 0.18);
  }

  function stopMusic() {
    musicPlaying = false;
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
    if (musicMaster && audioCtx) {
      try {
        const t = audioCtx.currentTime;
        musicMaster.gain.cancelScheduledValues(t);
        musicMaster.gain.setValueAtTime(musicMaster.gain.value, t);
        musicMaster.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      } catch (_) {}
      musicMaster = null;
    }
  }

  function startMusic() {
    if (!soundOn) return;
    const ctxA = ensureAudioSync();
    if (!ctxA || musicPlaying) return;

    stopMusic();

    musicMaster = ctxA.createGain();
    musicMaster.gain.value = 0.0001;
    musicMaster.connect(ctxA.destination);
    musicMaster.gain.exponentialRampToValueAtTime(0.12, ctxA.currentTime + 0.8);

    // Soft pad
    [130.81, 164.81, 196.0].forEach((freq, i) => {
      const osc = ctxA.createOscillator();
      const g = ctxA.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      g.gain.value = 0.2 - i * 0.04;
      osc.connect(g);
      g.connect(musicMaster);
      osc.start();
    });

    const melody = [261.63, 329.63, 392.0, 523.25, 392.0, 329.63];
    const noteLen = 0.6;
    let idx = 0;

    function tickNote() {
      if (!musicPlaying || !musicMaster || !audioCtx) return;
      const start = audioCtx.currentTime;
      const freq = melody[idx % melody.length];
      idx++;
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1400;
      osc.type = 'triangle';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.35, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, start + noteLen * 0.85);
      osc.connect(filter);
      filter.connect(g);
      g.connect(musicMaster);
      osc.start(start);
      osc.stop(start + noteLen);
    }

    musicPlaying = true;
    tickNote();
    musicTimer = setInterval(tickNote, noteLen * 1000);
  }

  // -------- Tilt / Gyroscope --------
  function useTilt() {
    return controlMode === 'tilt' || controlMode === 'both';
  }

  function useButtons() {
    return controlMode === 'buttons' || controlMode === 'both';
  }

  function updatePadVisibility() {
    const showPad = useButtons();
    mobilePad.classList.toggle('hidden-pad', !showPad);
  }

  async function enableTilt() {
    if (!useTilt() || tiltListening) return;

    // iOS 13+ permission
    if (typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function') {
      try {
        const perm = await DeviceOrientationEvent.requestPermission();
        if (perm !== 'granted') {
          alert('Tilt permission denied. Switch controls to Buttons/Swipe in Settings.');
          return;
        }
      } catch (_) {
        alert('Could not enable tilt. Use Buttons/Swipe instead.');
        return;
      }
    }

    window.addEventListener('deviceorientation', onTilt, true);
    tiltListening = true;
  }

  function disableTilt() {
    if (!tiltListening) return;
    window.removeEventListener('deviceorientation', onTilt, true);
    tiltListening = false;
  }

  function onTilt(e) {
    if (!isRunning || isPaused || !useTilt()) return;

    // beta: front/back (-180..180), gamma: left/right (-90..90)
    const beta = e.beta;   // x tilt
    const gamma = e.gamma; // y tilt
    if (beta == null || gamma == null) return;

    const absB = Math.abs(beta - 45); // hold phone ~45° natural
    // Simpler: use gamma for left/right, beta for up/down relative to upright portrait
    const g = gamma;
    const b = beta;

    // Prefer the stronger axis
    if (Math.abs(g) < TILT_THRESHOLD && Math.abs(b - 45) < TILT_THRESHOLD) return;

    if (Math.abs(g) > Math.abs(b - 45)) {
      if (g > TILT_THRESHOLD) setDirection(1, 0);
      else if (g < -TILT_THRESHOLD) setDirection(-1, 0);
    } else {
      if (b > 45 + TILT_THRESHOLD) setDirection(0, 1);
      else if (b < 45 - TILT_THRESHOLD) setDirection(0, -1);
    }
  }

  function saveSettings() {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ controlMode, soundOn }));
  }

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
    if (availableW / availableH > 1.2) cols = Math.min(40, cols + 2);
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
    cellSize = Math.max(10, Math.floor(Math.min(maxW / gridW, maxH / gridH)));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(gridW * cellSize * dpr);
    canvas.height = Math.floor(gridH * cellSize * dpr);
    canvas.style.width = gridW * cellSize + 'px';
    canvas.style.height = gridH * cellSize + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

  function cellCenter(x, y) {
    return { cx: x * cellSize + cellSize / 2, cy: y * cellSize + cellSize / 2 };
  }

  function drawRoundRect(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawBodySegment(x, y, isNearHead) {
    const pad = cellSize * 0.12;
    const px = x * cellSize + pad;
    const py = y * cellSize + pad;
    const s = cellSize - pad * 2;
    const r = s * 0.35;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    drawRoundRect(px + 1, py + 2, s, s, r);
    ctx.fill();
    const grad = ctx.createLinearGradient(px, py, px, py + s);
    grad.addColorStop(0, isNearHead ? '#6ee7b7' : '#4ade80');
    grad.addColorStop(1, isNearHead ? '#34d399' : '#22c55e');
    ctx.fillStyle = grad;
    drawRoundRect(px, py, s, s, r);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    drawRoundRect(px + s * 0.15, py + s * 0.12, s * 0.55, s * 0.28, r * 0.5);
    ctx.fill();
  }

  function drawCuteHead(x, y, dir) {
    const { cx, cy } = cellCenter(x, y);
    const r = cellSize * 0.42;
    ctx.beginPath();
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.arc(cx + 1, cy + 2, r, 0, Math.PI * 2);
    ctx.fill();
    const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    grad.addColorStop(0, '#bbf7d0');
    grad.addColorStop(0.55, '#4ade80');
    grad.addColorStop(1, '#16a34a');
    ctx.beginPath();
    ctx.fillStyle = grad;
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    let fx = dir.x, fy = dir.y;
    if (fx === 0 && fy === 0) fx = 1;
    const sideX = -fy, sideY = fx;

    ctx.fillStyle = 'rgba(251, 146, 160, 0.45)';
    const cheekOff = r * 0.42;
    ctx.beginPath();
    ctx.arc(cx + sideX * cheekOff, cy + sideY * cheekOff, r * 0.16, 0, Math.PI * 2);
    ctx.arc(cx - sideX * cheekOff, cy - sideY * cheekOff, r * 0.16, 0, Math.PI * 2);
    ctx.fill();

    const eyeDist = r * 0.32, eyeForward = r * 0.22, eyeR = Math.max(2.5, r * 0.2);
    const ex1 = cx + fx * eyeForward + sideX * eyeDist;
    const ey1 = cy + fy * eyeForward + sideY * eyeDist;
    const ex2 = cx + fx * eyeForward - sideX * eyeDist;
    const ey2 = cy + fy * eyeForward - sideY * eyeDist;

    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ex1, ey1, eyeR, 0, Math.PI * 2);
    ctx.arc(ex2, ey2, eyeR, 0, Math.PI * 2);
    ctx.fill();

    const pupilR = eyeR * 0.55, look = eyeR * 0.25;
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(ex1 + fx * look, ey1 + fy * look, pupilR, 0, Math.PI * 2);
    ctx.arc(ex2 + fx * look, ey2 + fy * look, pupilR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ex1 - eyeR * 0.25, ey1 - eyeR * 0.25, pupilR * 0.35, 0, Math.PI * 2);
    ctx.arc(ex2 - eyeR * 0.25, ey2 - eyeR * 0.25, pupilR * 0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#166534';
    ctx.lineWidth = Math.max(1.5, r * 0.08);
    ctx.lineCap = 'round';
    const mouthF = r * 0.38, smile = r * 0.18;
    const mx = cx + fx * mouthF, my = cy + fy * mouthF;
    ctx.beginPath();
    if (Math.abs(fx) > Math.abs(fy)) {
      ctx.moveTo(mx - sideY * smile, my - sideX * smile * 0.1);
      ctx.quadraticCurveTo(mx + fx * smile * 0.3, my + Math.abs(fx) * smile * 0.5, mx + sideY * smile, my + sideX * smile * 0.1);
    } else {
      ctx.moveTo(mx - smile, my);
      ctx.quadraticCurveTo(mx, my + (fy > 0 ? smile * 0.7 : -smile * 0.15), mx + smile, my);
    }
    ctx.stroke();

    if (Math.sin(animPhase * 3) > 0.65) {
      ctx.strokeStyle = '#fb7185';
      ctx.lineWidth = Math.max(1.2, r * 0.07);
      const tx = cx + fx * (r * 0.7), ty = cy + fy * (r * 0.7);
      ctx.beginPath();
      ctx.moveTo(cx + fx * (r * 0.45), cy + fy * (r * 0.45));
      ctx.lineTo(tx, ty);
      ctx.lineTo(tx + fx * r * 0.12 + sideX * r * 0.1, ty + fy * r * 0.12 + sideY * r * 0.1);
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx + fx * r * 0.12 - sideX * r * 0.1, ty + fy * r * 0.12 - sideY * r * 0.1);
      ctx.stroke();
    }
  }

  function drawApple(x, y) {
    const { cx, cy } = cellCenter(x, y);
    const r = cellSize * 0.34;
    const bob = Math.sin(animPhase * 2) * cellSize * 0.03;
    const ay = cy + bob;
    ctx.beginPath();
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.ellipse(cx, cy + r * 0.75, r * 0.7, r * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
    const grad = ctx.createRadialGradient(cx - r * 0.3, ay - r * 0.3, r * 0.1, cx, ay, r);
    grad.addColorStop(0, '#fb923c');
    grad.addColorStop(0.5, '#f97316');
    grad.addColorStop(1, '#c2410c');
    ctx.beginPath();
    ctx.fillStyle = grad;
    ctx.arc(cx, ay, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.25, ay - r * 0.25, r * 0.22, r * 0.14, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = Math.max(1.5, cellSize * 0.06);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, ay - r * 0.75);
    ctx.quadraticCurveTo(cx + r * 0.15, ay - r * 1.05, cx + r * 0.05, ay - r * 1.15);
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(cx + r * 0.28, ay - r * 0.95, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  function draw() {
    const bg = ctx.createLinearGradient(0, 0, 0, gridH * cellSize);
    bg.addColorStop(0, '#0f1c2e');
    bg.addColorStop(1, '#0a1524');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, gridW * cellSize, gridH * cellSize);
    for (let y = 0; y < gridH; y++) {
      for (let x = 0; x < gridW; x++) {
        if ((x + y) % 2 === 0) {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.05)';
          ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
        }
      }
    }
    drawApple(food.x, food.y);
    for (let i = snake.length - 1; i >= 1; i--) drawBodySegment(snake[i].x, snake[i].y, i === 1);
    if (snake.length) drawCuteHead(snake[0].x, snake[0].y, direction);
  }

  function restartLoop() {
    if (gameLoop) clearInterval(gameLoop);
    gameLoop = setInterval(tick, speedForLevel(level));
  }

  function tick() {
    if (!isRunning || isPaused) return;
    direction = { ...nextDirection };
    const head = snake[0];
    const newHead = { x: head.x + direction.x, y: head.y + direction.y };

    if (
      newHead.x < 0 || newHead.x >= gridW ||
      newHead.y < 0 || newHead.y >= gridH ||
      snake.some(s => s.x === newHead.x && s.y === newHead.y)
    ) {
      endGame();
      return;
    }

    snake.unshift(newHead);

    if (newHead.x === food.x && newHead.y === food.y) {
      score += 10;
      foodsEaten += 1;
      scoreEl.textContent = score;
      playEatSound();
      if (score > highScore) {
        highScore = score;
        highScoreEl.textContent = highScore;
        localStorage.setItem(HIGH_SCORE_KEY, String(highScore));
      }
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

    animPhase += 0.25;
    draw();
  }

  let idleTimer = null;
  function startIdleAnim() {
    stopIdleAnim();
    idleTimer = setInterval(() => {
      if (isRunning && !isPaused) return;
      animPhase += 0.08;
      draw();
    }, 80);
  }
  function stopIdleAnim() {
    if (idleTimer) clearInterval(idleTimer);
    idleTimer = null;
  }

  function hideAllOverlays() {
    overlay.classList.add('hidden');
    settingsOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    midSettingsOverlay.classList.add('hidden');
  }

  function openNewGameSettings() {
    ensureAudio();
    applyAutoSizeToInputs();
    controlModeSelect.value = controlMode;
    soundEnabledCheck.checked = soundOn;
    hideAllOverlays();
    settingsOverlay.classList.remove('hidden');
  }

  function pauseGame() {
    if (!isRunning || isPaused) return;
    isPaused = true;
    if (gameLoop) {
      clearInterval(gameLoop);
      gameLoop = null;
    }
    stopMusic();
    pauseBtn.classList.add('hidden');
    hideAllOverlays();
    pauseOverlay.classList.remove('hidden');
    startIdleAnim();
  }

  function resumeGame() {
    if (!isRunning || !isPaused) return;
    isPaused = false;
    hideAllOverlays();
    pauseBtn.classList.remove('hidden');
    stopIdleAnim();
    restartLoop();
    if (soundOn) startMusic();
  }

  function quitToMenu() {
    isRunning = false;
    isPaused = false;
    if (gameLoop) {
      clearInterval(gameLoop);
      gameLoop = null;
    }
    stopMusic();
    disableTilt();
    pauseBtn.classList.add('hidden');
    hideAllOverlays();
    overlayTitle.textContent = 'Snake';
    overlayMsg.textContent = 'Eat the apples. Don\'t hit walls or yourself!';
    overlayBtn.textContent = 'Start Game';
    overlay.classList.remove('hidden');
    startIdleAnim();
  }

  async function startGame() {
    await ensureAudio();

    gridW = Math.max(8, Math.min(40, parseInt(gridWidthInput.value, 10) || 20));
    gridH = Math.max(8, Math.min(40, parseInt(gridHeightInput.value, 10) || 20));
    gridWidthInput.value = gridW;
    gridHeightInput.value = gridH;

    controlMode = controlModeSelect.value || 'buttons';
    soundOn = !!soundEnabledCheck.checked;
    saveSettings();
    updatePadVisibility();

    hideAllOverlays();
    stopIdleAnim();

    resizeCanvas();
    resetGame();
    draw();

    isRunning = true;
    isPaused = false;
    pauseBtn.classList.remove('hidden');
    restartLoop();

    if (soundOn) startMusic();
    if (useTilt()) await enableTilt();
    else disableTilt();
  }

  function endGame() {
    isRunning = false;
    isPaused = false;
    if (gameLoop) {
      clearInterval(gameLoop);
      gameLoop = null;
    }
    stopMusic();
    disableTilt();
    playGameOverSound();
    pauseBtn.classList.add('hidden');
    hideAllOverlays();
    overlayTitle.textContent = 'Game Over';
    overlayMsg.textContent =
      `Score: ${score} · Level ${level}` +
      (score >= highScore && score > 0 ? ' — New best!' : '');
    overlayBtn.textContent = 'Play Again';
    overlay.classList.remove('hidden');
    startIdleAnim();
  }

  function setDirection(dx, dy) {
    if (dx === -direction.x && dy === -direction.y) return;
    nextDirection = { x: dx, y: dy };
  }

  // Keyboard
  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', ' ', 'escape', 'p'].includes(key)) {
      e.preventDefault();
    }

    if (key === 'escape' || key === 'p') {
      if (isRunning && !isPaused) pauseGame();
      else if (isRunning && isPaused && !midSettingsOverlay.classList.contains('hidden')) {
        midSettingsOverlay.classList.add('hidden');
        pauseOverlay.classList.remove('hidden');
      } else if (isRunning && isPaused) resumeGame();
      return;
    }

    if (!isRunning && !settingsOverlay.classList.contains('hidden') && key === 'enter') {
      startGame();
      return;
    }
    if (!isRunning && overlay && !overlay.classList.contains('hidden') && (key === 'enter' || key === ' ')) {
      openNewGameSettings();
      return;
    }

    if (!useButtons() && controlMode === 'tilt') return;

    if (key === 'arrowup' || key === 'w') setDirection(0, -1);
    else if (key === 'arrowdown' || key === 's') setDirection(0, 1);
    else if (key === 'arrowleft' || key === 'a') setDirection(-1, 0);
    else if (key === 'arrowright' || key === 'd') setDirection(1, 0);
  });

  // Swipe
  let touchStartX = 0, touchStartY = 0;
  canvas.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
  }, { passive: true });

  canvas.addEventListener('touchend', (e) => {
    if (!useButtons()) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) setDirection(dx > 0 ? 1 : -1, 0);
    else setDirection(0, dy > 0 ? 1 : -1);
  }, { passive: true });

  // D-pad
  mobilePad.querySelectorAll('button[data-dir]').forEach((btn) => {
    const dir = btn.dataset.dir;
    const apply = () => {
      if (!useButtons()) return;
      if (dir === 'up') setDirection(0, -1);
      else if (dir === 'down') setDirection(0, 1);
      else if (dir === 'left') setDirection(-1, 0);
      else if (dir === 'right') setDirection(1, 0);
    };
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.classList.add('pressed');
      apply();
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => {
      btn.addEventListener(ev, () => btn.classList.remove('pressed'));
    });
  });

  // UI buttons
  overlayBtn.addEventListener('click', () => {
    ensureAudio();
    openNewGameSettings();
  });
  autoSizeBtn.addEventListener('click', applyAutoSizeToInputs);
  confirmStartBtn.addEventListener('click', () => startGame());
  cancelSettingsBtn.addEventListener('click', () => {
    hideAllOverlays();
    overlay.classList.remove('hidden');
  });

  pauseBtn.addEventListener('click', pauseGame);
  resumeBtn.addEventListener('click', resumeGame);
  quitBtn.addEventListener('click', quitToMenu);

  pauseSettingsBtn.addEventListener('click', () => {
    midControlMode.value = controlMode;
    midSoundEnabled.checked = soundOn;
    pauseOverlay.classList.add('hidden');
    midSettingsOverlay.classList.remove('hidden');
  });

  midSettingsBack.addEventListener('click', () => {
    midSettingsOverlay.classList.add('hidden');
    pauseOverlay.classList.remove('hidden');
  });

  midSettingsSave.addEventListener('click', async () => {
    controlMode = midControlMode.value || 'buttons';
    const wasSound = soundOn;
    soundOn = !!midSoundEnabled.checked;
    saveSettings();
    updatePadVisibility();

    if (useTilt()) await enableTilt();
    else disableTilt();

    if (!soundOn) stopMusic();
    else if (wasSound !== soundOn && isRunning && isPaused) {
      // will start on resume
    }

    midSettingsOverlay.classList.add('hidden');
    pauseOverlay.classList.remove('hidden');
  });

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

  // Init
  updatePadVisibility();
  const def = computeDefaultGrid();
  gridW = def.w;
  gridH = def.h;
  resizeCanvas();
  resetGame();
  draw();
  startIdleAnim();
})();
