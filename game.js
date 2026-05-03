const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const startScreen = document.getElementById('startScreen');
const endScreen = document.getElementById('endScreen');
const hud = document.getElementById('hud');
const usernameInput = document.getElementById('username');
const startBtn = document.getElementById('startBtn');
const restartBtn = document.getElementById('restartBtn');
const leaderboardEl = document.getElementById('leaderboard');

const ui = {
  pilotName: document.getElementById('pilotName'),
  roundNum: document.getElementById('roundNum'),
  kills: document.getElementById('kills'),
  targetKills: document.getElementById('targetKills'),
  shieldHits: document.getElementById('shieldHits'),
  score: document.getElementById('score'),
  statusText: document.getElementById('statusText'),
  endTitle: document.getElementById('endTitle'),
  endMessage: document.getElementById('endMessage'),
  finalScore: document.getElementById('finalScore'),
  finalKills: document.getElementById('finalKills'),
  finalHits: document.getElementById('finalHits'),
};

const ROUND_TARGETS = [5, 10, 15];
let state;
let mouse = { x: 0, y: 0, down: false };
let keys = new Set();
let lastTime = 0;

function resize() {
  canvas.width = window.innerWidth * devicePixelRatio;
  canvas.height = window.innerHeight * devicePixelRatio;
  ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  mouse.x = window.innerWidth / 2;
  mouse.y = window.innerHeight / 2;
}
window.addEventListener('resize', resize);
resize();

function freshState(name) {
  return {
    running: true,
    name,
    round: 0,
    roundKills: 0,
    totalKills: 0,
    score: 0,
    shieldHits: 0,
    enemies: [],
    playerLasers: [],
    enemyLasers: [],
    particles: [],
    spawnTimer: 0,
    fireCooldown: 0,
    roundBanner: 2.2,
    shake: 0,
  };
}

function startGame() {
  const name = (usernameInput.value || 'Rookie').trim().slice(0, 18);
  state = freshState(name);
  ui.pilotName.textContent = name;
  startScreen.classList.add('hidden');
  endScreen.classList.add('hidden');
  hud.classList.remove('hidden');
  lastTime = performance.now();
  requestAnimationFrame(loop);
}

function endGame(won) {
  state.running = false;
  hud.classList.add('hidden');
  endScreen.classList.remove('hidden');
  ui.endTitle.textContent = won ? 'Mission Complete' : 'Ship Destroyed';
  ui.endMessage.textContent = won
    ? `Great flying, ${state.name}. The freighter survived all 3 rounds.`
    : `${state.name}, shields failed and the ship was destroyed.`;
  ui.finalScore.textContent = state.score;
  ui.finalKills.textContent = state.totalKills;
  ui.finalHits.textContent = state.shieldHits;
  saveScore(state.name, state.score, state.totalKills, won);
  renderLeaderboard();
}

function saveScore(name, score, kills, won) {
  const board = JSON.parse(localStorage.getItem('quadTurretScores') || '[]');
  board.push({ name, score, kills, won, date: new Date().toLocaleDateString() });
  board.sort((a, b) => b.score - a.score);
  localStorage.setItem('quadTurretScores', JSON.stringify(board.slice(0, 10)));
}

function renderLeaderboard() {
  const board = JSON.parse(localStorage.getItem('quadTurretScores') || '[]');
  leaderboardEl.innerHTML = board.length ? '' : '<li>No flights logged yet.</li>';
  board.forEach(row => {
    const li = document.createElement('li');
    li.textContent = `${row.name} — ${row.score} pts, ${row.kills} kills ${row.won ? '✓' : '✕'}`;
    leaderboardEl.appendChild(li);
  });
}
renderLeaderboard();

function rand(min, max) { return Math.random() * (max - min) + min; }
function dist(a, b, c, d) { return Math.hypot(a - c, b - d); }

function spawnEnemy() {
  const side = Math.floor(rand(0, 4));
  let x, y;
  if (side === 0) { x = rand(0, innerWidth); y = -60; }
  if (side === 1) { x = innerWidth + 60; y = rand(0, innerHeight); }
  if (side === 2) { x = rand(0, innerWidth); y = innerHeight + 60; }
  if (side === 3) { x = -60; y = rand(0, innerHeight); }
  const speed = rand(38, 72) + state.round * 16;
  const angle = Math.atan2(innerHeight / 2 - y, innerWidth / 2 - x) + rand(-0.65, 0.65);
  state.enemies.push({
    x, y,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    size: rand(15, 24),
    hp: 1 + (state.round === 2 && Math.random() < .25 ? 1 : 0),
    fireTimer: rand(1.0, 2.8),
    wobble: rand(0, Math.PI * 2),
  });
}

function firePlayerLaser() {
  if (state.fireCooldown > 0) return;
  const cx = innerWidth / 2;
  const cy = innerHeight / 2;
  const angle = Math.atan2(mouse.y - cy, mouse.x - cx);
  state.playerLasers.push({ x: cx, y: cy, vx: Math.cos(angle) * 920, vy: Math.sin(angle) * 920, life: .8 });
  state.fireCooldown = .105;
}

function enemyFire(enemy) {
  const cx = innerWidth / 2, cy = innerHeight / 2;
  const angle = Math.atan2(cy - enemy.y, cx - enemy.x);
  state.enemyLasers.push({ x: enemy.x, y: enemy.y, vx: Math.cos(angle) * 420, vy: Math.sin(angle) * 420, life: 2.2 });
}

function addExplosion(x, y, count = 16) {
  for (let i = 0; i < count; i++) {
    const a = rand(0, Math.PI * 2), s = rand(40, 260);
    state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rand(.25, .8), r: rand(1, 4) });
  }
}

function update(dt) {
  if (!state.running) return;
  state.spawnTimer -= dt;
  state.fireCooldown -= dt;
  state.roundBanner -= dt;
  state.shake = Math.max(0, state.shake - dt * 12);

  if ((mouse.down || keys.has('Space')) && state.roundBanner <= 0) firePlayerLaser();

  const spawnRate = Math.max(.45, 1.15 - state.round * .22 - state.totalKills * .008);
  if (state.spawnTimer <= 0 && state.roundBanner <= 0) {
    spawnEnemy();
    state.spawnTimer = spawnRate;
  }

  state.enemies.forEach(e => {
    e.wobble += dt * 5;
    e.x += (e.vx + Math.sin(e.wobble) * 30) * dt;
    e.y += (e.vy + Math.cos(e.wobble) * 30) * dt;
    e.fireTimer -= dt;
    if (e.fireTimer <= 0) { enemyFire(e); e.fireTimer = rand(1.3, 3.1) - state.round * .18; }
  });

  state.playerLasers.forEach(l => { l.x += l.vx * dt; l.y += l.vy * dt; l.life -= dt; });
  state.enemyLasers.forEach(l => { l.x += l.vx * dt; l.y += l.vy * dt; l.life -= dt; });
  state.particles.forEach(p => { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; });

  // Player laser collisions
  for (let li = state.playerLasers.length - 1; li >= 0; li--) {
    const l = state.playerLasers[li];
    for (let ei = state.enemies.length - 1; ei >= 0; ei--) {
      const e = state.enemies[ei];
      if (dist(l.x, l.y, e.x, e.y) < e.size + 7) {
        state.playerLasers.splice(li, 1);
        e.hp--;
        if (e.hp <= 0) {
          state.enemies.splice(ei, 1);
          state.roundKills++;
          state.totalKills++;
          state.score += 100 + state.round * 50;
          addExplosion(e.x, e.y, 22);
          if (state.roundKills >= ROUND_TARGETS[state.round]) advanceRound();
        }
        break;
      }
    }
  }

  // Enemy laser hits against ship center zone
  const cx = innerWidth / 2, cy = innerHeight / 2;
  for (let i = state.enemyLasers.length - 1; i >= 0; i--) {
    const l = state.enemyLasers[i];
    if (dist(l.x, l.y, cx, cy) < 45) {
      state.enemyLasers.splice(i, 1);
      state.shieldHits++;
      state.shake = .8;
      addExplosion(cx + rand(-30, 30), cy + rand(-30, 30), 9);
      if (state.shieldHits > 30) return endGame(false);
    }
  }

  state.playerLasers = state.playerLasers.filter(l => l.life > 0 && l.x > -100 && l.x < innerWidth + 100 && l.y > -100 && l.y < innerHeight + 100);
  state.enemyLasers = state.enemyLasers.filter(l => l.life > 0 && l.x > -100 && l.x < innerWidth + 100 && l.y > -100 && l.y < innerHeight + 100);
  state.enemies = state.enemies.filter(e => e.x > -160 && e.x < innerWidth + 160 && e.y > -160 && e.y < innerHeight + 160);
  state.particles = state.particles.filter(p => p.life > 0);
  updateUI();
}

function advanceRound() {
  if (state.round === 2) return endGame(true);
  state.round++;
  state.roundKills = 0;
  state.enemies = [];
  state.enemyLasers = [];
  state.playerLasers = [];
  state.roundBanner = 2.4;
  state.score += 500;
}

function updateUI() {
  ui.roundNum.textContent = state.round + 1;
  ui.kills.textContent = state.roundKills;
  ui.targetKills.textContent = ROUND_TARGETS[state.round];
  ui.shieldHits.textContent = state.shieldHits;
  ui.score.textContent = state.score;
  ui.statusText.textContent = state.roundBanner > 0
    ? `Round ${state.round + 1}: destroy ${ROUND_TARGETS[state.round]} fighters`
    : 'Move mouse to aim. Click or hold space to fire.';
}

function drawStars(t) {
  ctx.save();
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 140; i++) {
    const x = (i * 137.5 + t * (8 + i % 9)) % innerWidth;
    const y = (i * 73.9 + t * (3 + i % 5)) % innerHeight;
    const r = (i % 3) * .45 + .55;
    ctx.globalAlpha = .35 + (i % 5) * .12;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawTurret() {
  const cx = innerWidth / 2, cy = innerHeight / 2;
  ctx.save();
  ctx.strokeStyle = 'rgba(125,231,255,.18)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 180, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 260, 0, Math.PI * 2); ctx.stroke();
  const a = Math.atan2(mouse.y - cy, mouse.x - cx);
  ctx.strokeStyle = 'rgba(255,243,110,.42)';
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 118, cy + Math.sin(a) * 118); ctx.stroke();
  ctx.strokeStyle = 'rgba(125,231,255,.55)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a - .07) * 170, cy + Math.sin(a - .07) * 170); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a + .07) * 170, cy + Math.sin(a + .07) * 170); ctx.stroke();
  ctx.restore();
}

function drawEnemy(e) {
  ctx.save();
  ctx.translate(e.x, e.y);
  const a = Math.atan2(e.vy, e.vx);
  ctx.rotate(a);
  ctx.fillStyle = '#1a274a';
  ctx.strokeStyle = '#7de7ff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(e.size, 0); ctx.lineTo(-e.size, -e.size * .7); ctx.lineTo(-e.size * .45, 0); ctx.lineTo(-e.size, e.size * .7); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff36e';
  ctx.fillRect(-e.size * .25, -2, e.size * .5, 4);
  ctx.restore();
}

function drawLaser(l, enemy = false) {
  ctx.save();
  ctx.strokeStyle = enemy ? 'rgba(255,95,95,.95)' : 'rgba(255,243,110,.95)';
  ctx.lineWidth = enemy ? 3 : 4;
  ctx.beginPath();
  ctx.moveTo(l.x, l.y);
  ctx.lineTo(l.x - l.vx * .035, l.y - l.vy * .035);
  ctx.stroke();
  ctx.restore();
}

function draw() {
  const t = performance.now() / 1000;
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  const sx = state?.shake ? rand(-state.shake * 9, state.shake * 9) : 0;
  const sy = state?.shake ? rand(-state.shake * 9, state.shake * 9) : 0;
  ctx.save();
  ctx.translate(sx, sy);
  drawStars(t);
  if (state) {
    state.enemies.forEach(drawEnemy);
    state.playerLasers.forEach(l => drawLaser(l, false));
    state.enemyLasers.forEach(l => drawLaser(l, true));
    state.particles.forEach(p => {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = '#fff36e';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    drawTurret();
    if (state.roundBanner > 0) {
      ctx.fillStyle = 'rgba(3,10,28,.68)'; ctx.fillRect(0, innerHeight/2 - 70, innerWidth, 140);
      ctx.fillStyle = '#eaf6ff'; ctx.textAlign = 'center'; ctx.font = '800 46px system-ui';
      ctx.fillText(`ROUND ${state.round + 1}`, innerWidth/2, innerHeight/2 - 8);
      ctx.font = '500 20px system-ui'; ctx.fillStyle = '#91ddff';
      ctx.fillText(`Destroy ${ROUND_TARGETS[state.round]} enemy fighters`, innerWidth/2, innerHeight/2 + 32);
    }
  }
  ctx.restore();
}

function loop(now) {
  const dt = Math.min(.033, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  draw();
  if (state?.running) requestAnimationFrame(loop);
}

canvas.addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
canvas.addEventListener('mousedown', () => { mouse.down = true; });
window.addEventListener('mouseup', () => { mouse.down = false; });
window.addEventListener('keydown', e => keys.add(e.code));
window.addEventListener('keyup', e => keys.delete(e.code));
startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', () => { endScreen.classList.add('hidden'); startScreen.classList.remove('hidden'); });
usernameInput.addEventListener('keydown', e => { if (e.key === 'Enter') startGame(); });
