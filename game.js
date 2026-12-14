// phone-game — баскетбол: оттяни мяч пальцем и отпусти.
// Физика в physics.js (Phys), здесь — состояние, ввод, отрисовка.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hint = document.getElementById('hint');

const C = Phys.C;
const COL = {
  bg0: '#0d0f14',
  bg1: '#141a24',
  floor: '#232c3a',
  rim: '#e8793b',
  rimDark: '#b85a28',
  net: 'rgba(220, 230, 245, 0.45)',
  board: 'rgba(230, 238, 250, 0.18)',
  boardEdge: 'rgba(230, 238, 250, 0.5)',
  ball: '#d9752f',
  ballDark: '#8a4517',
  aim: 'rgba(88, 166, 255, 0.55)',
  text: '#e6edf3',
  dim: 'rgba(230, 237, 243, 0.55)',
};

const state = {
  w: 0, h: 0, dpr: 1,
  world: null,
  hoop: { x: 0, y: 0, rx: 0.68, ry: 0.44 },
  ball: { x: 0, y: 0, vx: 0, vy: 0, r: C.R, spin: 0 },
  phase: 'aim',            // aim | flight
  drag: null,              // {x, y} — где палец сейчас
  dragStart: null,         // {x, y} — где палец коснулся экрана
  flightTime: 0,
  restTimer: 0,
  score: 0,
  best: 0,
  streak: 0,
  popups: [],              // {x, y, text, t}
  hintShown: true,
  shotCount: 0,
  safeTop: 0,
};

function loadBest() {
  try { state.best = parseInt(localStorage.getItem('phone-game-bball-best') || '0', 10) || 0; }
  catch (e) { state.best = 0; }
}

function saveBest() {
  try { localStorage.setItem('phone-game-bball-best', String(state.best)); } catch (e) {}
}

function resize() {
  state.dpr = Math.min(window.devicePixelRatio || 1, 3);
  state.w = window.innerWidth;
  state.h = window.innerHeight;
  const probe = document.getElementById('safe-probe');
  if (probe) state.safeTop = parseFloat(getComputedStyle(probe).paddingTop) || 0;
  canvas.width = Math.round(state.w * state.dpr);
  canvas.height = Math.round(state.h * state.dpr);
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
  state.world = Phys.makeWorld(state.w, state.h);
  state.hoop.x = Math.round(state.w * state.hoop.rx);
  state.hoop.y = Math.round(state.h * state.hoop.ry);
  if (state.phase === 'aim') placeBall();
}

function placeBall() {
  const w = state.world;
  state.ball.x = Math.round(state.w * 0.24);
  state.ball.y = w.groundY - C.R;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.spin = 0;
  state.drag = null;
  state.dragStart = null;
  state.phase = 'aim';
  state.flightTime = 0;
  state.restTimer = 0;
  state.lastDragLen = 0;
}

function newHoop() {
  state.hoop.rx = 0.58 + Math.random() * 0.18;
  state.hoop.ry = 0.40 + Math.random() * 0.08;
  state.hoop.x = Math.round(state.w * state.hoop.rx);
  state.hoop.y = Math.round(state.h * state.hoop.ry);
  if (state.phase === 'aim') placeBall();
}

// ── Ввод ──────────────────────────────────────────────────────────────
function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function onDown(e) {
  e.preventDefault();
  if (state.phase !== 'aim') return;
  const p = pointerPos(e);
  state.dragStart = p;
  state.drag = p;
}

function onMove(e) {
  if (state.phase !== 'aim' || !state.drag) return;
  e.preventDefault();
  state.drag = pointerPos(e);
}

function swipeVec() {
  if (!state.drag || !state.dragStart) return null;
  return { x: state.drag.x - state.dragStart.x, y: state.drag.y - state.dragStart.y };
}

function onUp(e) {
  e.preventDefault();
  if (state.phase !== 'aim' || !state.drag) return;
  state.drag = pointerPos(e);
  const vec = swipeVec();
  const v = vec ? Phys.launchVelocity(vec) : null;
  state.drag = null;
  state.dragStart = null;
  if (!v) return;                      // слишком короткий свайп — отмена
  state.lastDragLen = Math.min(Math.hypot(vec.x, vec.y), C.MAX_DRAG);
  const b = state.ball;
  b.vx = v.vx;
  b.vy = v.vy;
  state.phase = 'flight';
  state.flightTime = 0;
  state.restTimer = 0;
  state.shotCount++;
  if (state.hintShown) { state.hintShown = false; hint.classList.add('off'); }
}

canvas.addEventListener('pointerdown', onDown, { passive: false });
canvas.addEventListener('pointermove', onMove, { passive: false });
canvas.addEventListener('pointerup', onUp, { passive: false });
canvas.addEventListener('pointercancel', onUp, { passive: false });
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);

// ── Логика ────────────────────────────────────────────────────────────
function onScored() {
  const far = state.lastDragLen >= C.MAX_DRAG * 0.8;
  const pts = far ? 3 : 2;
  state.score += pts;
  state.streak++;
  if (state.score > state.best) { state.best = state.score; saveBest(); }
  state.popups.push({ x: state.hoop.x, y: state.hoop.y - 34, text: '+' + pts, t: 0 });
}

function update(dt) {
  const w = state.world;
  const b = state.ball;
  state.popups = state.popups.filter((p) => { p.t += dt; return p.t < 1.1; });

  if (state.phase !== 'flight') return;

  state.flightTime += dt;
  const ev = { rim: false, board: false, floor: false, scored: false };
  Phys.step(b, dt, w, state.hoop, ev);

  b.spin += (b.vx / 60) * dt;          // вращение мяча для вида

  if (ev.scored) {
    onScored();
    newHoop();
    placeBall();
    return;
  }

  const speed = Math.hypot(b.vx, b.vy);
  const onFloor = b.y + b.r >= w.groundY - 0.5;
  if (onFloor && speed < 40) state.restTimer += dt;
  else state.restTimer = 0;

  const off = b.x < -80 || b.x > w.w + 80 || b.y > w.h + 200;
  if (state.restTimer > C.PEBBLE_WAIT || state.flightTime > C.MAX_FLIGHT || off) {
    if (state.streak > 0) state.streak = 0;
    placeBall();
  }
}

// ── Отрисовка ─────────────────────────────────────────────────────────
function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, state.h);
  g.addColorStop(0, COL.bg1);
  g.addColorStop(1, COL.bg0);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, state.w, state.h);

  const gy = state.world.groundY;
  ctx.fillStyle = 'rgba(20, 26, 36, 0.9)';
  ctx.fillRect(0, gy, state.w, state.h - gy);
  ctx.fillStyle = COL.floor;
  ctx.fillRect(0, gy, state.w, 2);

  ctx.strokeStyle = 'rgba(230, 237, 243, 0.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(state.w * 0.5, gy + 4, state.w * 0.42, 34, 0, Math.PI, 0);
  ctx.stroke();
}

function drawHoop() {
  const hoop = state.hoop;
  const w = state.world;
  const b = Phys.boardRect(w, hoop);
  const lx = hoop.x - w.rimW / 2;
  const rx = hoop.x + w.rimW / 2;

  // щит
  ctx.fillStyle = COL.board;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = COL.boardEdge;
  ctx.lineWidth = 2;
  ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);

  // крепление дужки к щиту
  ctx.lineCap = 'round';
  ctx.strokeStyle = COL.rimDark;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(rx, hoop.y);
  ctx.lineTo(b.x, hoop.y);
  ctx.stroke();

  // сама дужка
  ctx.strokeStyle = COL.rim;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(lx, hoop.y);
  ctx.lineTo(rx, hoop.y);
  ctx.stroke();

  // сетка
  ctx.strokeStyle = COL.net;
  ctx.lineWidth = 1.5;
  const netH = 30;
  const n = 5;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const xTop = lx + (rx - lx) * t;
    const xBot = hoop.x + (xTop - hoop.x) * 0.62;
    ctx.beginPath();
    ctx.moveTo(xTop, hoop.y + 3);
    ctx.lineTo(xBot, hoop.y + netH);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(lx + (rx - lx) * 0.16, hoop.y + netH * 0.55);
  ctx.lineTo(rx - (rx - lx) * 0.16, hoop.y + netH * 0.55);
  ctx.stroke();
}

function drawBall() {
  const b = state.ball;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.spin);

  ctx.beginPath();
  ctx.arc(0, 0, b.r, 0, Math.PI * 2);
  ctx.fillStyle = COL.ball;
  ctx.fill();

  ctx.strokeStyle = COL.ballDark;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, b.r * 0.62, 0, Math.PI * 2);
  ctx.moveTo(-b.r, 0);
  ctx.lineTo(b.r, 0);
  ctx.moveTo(0, -b.r);
  ctx.lineTo(0, b.r);
  ctx.stroke();
  ctx.restore();
}

function drawAim() {
  if (state.phase !== 'aim' || !state.drag) return;
  const vec = swipeVec();
  if (!vec) return;
  const v = Phys.launchVelocity(vec);
  if (!v) return;

  const b = state.ball;
  const pts = Phys.previewPoints(b, v, 14, 0.055);
  ctx.fillStyle = COL.aim;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (p.y > state.world.groundY + 10) break;
    ctx.beginPath();
    ctx.arc(p.x, p.y, Math.max(1, 3.4 - i * 0.15), 0, Math.PI * 2);
    ctx.fill();
  }

  // линия свайпа: от точки касания до пальца
  ctx.strokeStyle = 'rgba(230, 237, 243, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(state.dragStart.x, state.dragStart.y);
  ctx.lineTo(state.drag.x, state.drag.y);
  ctx.stroke();

  // вектор броска: от мяча в сторону свайпа
  const len = Math.min(Math.hypot(vec.x, vec.y), C.MAX_DRAG);
  const ux = vec.x / Math.hypot(vec.x, vec.y);
  const uy = vec.y / Math.hypot(vec.x, vec.y);
  ctx.strokeStyle = 'rgba(88, 166, 255, 0.75)';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(b.x + ux * len * 0.6, b.y + uy * len * 0.6);
  ctx.stroke();
}

function drawHud() {
  const pad = 18;
  const top = 14 + state.safeTop;
  ctx.textBaseline = 'top';

  ctx.textAlign = 'left';
  ctx.fillStyle = COL.text;
  ctx.font = '700 22px -apple-system, system-ui, sans-serif';
  ctx.fillText(String(state.score), pad, top);
  ctx.font = '500 12px -apple-system, system-ui, sans-serif';
  ctx.fillStyle = COL.dim;
  ctx.fillText('очки', pad, top + 28);

  ctx.textAlign = 'right';
  ctx.fillStyle = COL.dim;
  ctx.font = '500 12px -apple-system, system-ui, sans-serif';
  ctx.fillText('рекорд ' + state.best, state.w - pad, top + 4);

  if (state.streak >= 2) {
    ctx.fillStyle = COL.rim;
    ctx.font = '700 14px -apple-system, system-ui, sans-serif';
    ctx.fillText('серия ×' + state.streak, state.w - pad, top + 24);
  }

  ctx.textAlign = 'center';
  for (const p of state.popups) {
    const k = 1 - p.t / 1.1;
    ctx.fillStyle = 'rgba(232, 121, 59, ' + (0.9 * k).toFixed(3) + ')';
    ctx.font = '700 ' + Math.round(20 + (1 - k) * 8) + 'px -apple-system, system-ui, sans-serif';
    ctx.fillText(p.text, p.x, p.y - (1 - k) * 34);
  }
}

let last = 0;
function frame(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
  last = now;

  update(dt);

  drawBackground();
  drawHoop();
  drawAim();
  drawBall();
  drawHud();

  requestAnimationFrame(frame);
}

loadBest();
resize();
placeBall();
requestAnimationFrame(frame);
