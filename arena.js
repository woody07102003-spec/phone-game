// arena.js — отрисовка и ввод арены. Логика в arena_core.js (ArenaCore).

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hint = document.getElementById('hint');

const Core = ArenaCore;
const COL = {
  bg: '#0d0f14',
  floor: '#11151d',
  floorAlt: '#131822',
  grid: 'rgba(120, 140, 180, 0.07)',
  wall: '#3b4658',
  hero: '#e6edf3',
  heroGlow: 'rgba(88, 166, 255, 0.35)',
  bullet: '#ffd166',
  orb: '#58a6ff',
  text: '#e6edf3',
  dim: 'rgba(230, 237, 243, 0.55)',
  hp: '#3fb950',
  hpLow: '#f85149',
  xp: '#58a6ff',
  overlay: 'rgba(5, 7, 10, 0.72)',
};

const UP_COLORS = { str: '#f85149', agi: '#3fb950', dmg: '#e8793b' };

const state = {
  w: 0, h: 0, dpr: 1, safeTop: 0,
  sim: null,
  cam: { x: 0, y: 0 },
  joy: { active: false, bx: 0, by: 0, x: 0, y: 0 },
  pointer: { down: false, x: 0, y: 0, sx: 0, sy: 0, moved: false, id: null },
  cardRects: [],
  best: 0,
};

function loadBest() {
  try { state.best = parseFloat(localStorage.getItem('phone-game-arena-best') || '0') || 0; }
  catch (e) { state.best = 0; }
}
function saveBest(t) {
  try { localStorage.setItem('phone-game-arena-best', String(t)); } catch (e) {}
}

function reset() {
  state.sim = Core.createSim();
  state.cam.x = 0;
  state.cam.y = 0;
  state.joy.active = false;
  state.pointer.down = false;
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
}

// ── Ввод ──────────────────────────────────────────────────────────────
function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function onDown(e) {
  e.preventDefault();
  const p = pointerPos(e);
  const pt = state.pointer;
  pt.down = true; pt.x = p.x; pt.y = p.y; pt.sx = p.x; pt.sy = p.y; pt.moved = false;

  if (state.sim.mode === 'play') {
    state.joy.active = true;
    state.joy.bx = p.x; state.joy.by = p.y;
    state.joy.x = 0; state.joy.y = 0;
  }
}

function onMove(e) {
  if (!state.pointer.down) return;
  e.preventDefault();
  const p = pointerPos(e);
  const pt = state.pointer;
  pt.x = p.x; pt.y = p.y;
  if (Math.hypot(p.x - pt.sx, p.y - pt.sy) > 14) pt.moved = true;

  if (state.joy.active) {
    const dx = p.x - state.joy.bx;
    const dy = p.y - state.joy.by;
    const len = Math.hypot(dx, dy);
    if (len > 18 && hint) hint.classList.add('off');
    const max = 64;
    const k = len > max ? max / len : 1;
    state.joy.x = (dx * k) / max;
    state.joy.y = (dy * k) / max;
    // если палец ушёл далеко — подтягиваем базу
    if (len > max * 1.6) {
      state.joy.bx = p.x - dx * (max * 1.6 / len);
      state.joy.by = p.y - dy * (max * 1.6 / len);
    }
  }
}

function onUp(e) {
  e.preventDefault();
  const p = pointerPos(e);
  const pt = state.pointer;
  const wasTap = pt.down && !pt.moved;
  pt.down = false;
  state.joy.active = false;
  state.joy.x = 0; state.joy.y = 0;

  if (!wasTap) return;
  const sim = state.sim;
  if (sim.mode === 'levelup') {
    for (const rect of state.cardRects) {
      if (p.x >= rect.x && p.x <= rect.x + rect.w && p.y >= rect.y && p.y <= rect.y + rect.h) {
        Core.applyUpgrade(sim, rect.index);
        break;
      }
    }
  } else if (sim.mode === 'dead') {
    const delay = sim.deadAt === undefined ? 0 : sim.deadAt;
    if (sim.time - delay > 0.3) reset();
  }
}

canvas.addEventListener('pointerdown', onDown, { passive: false });
canvas.addEventListener('pointermove', onMove, { passive: false });
canvas.addEventListener('pointerup', onUp, { passive: false });
canvas.addEventListener('pointercancel', onUp, { passive: false });
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);

// ── Отрисовка ─────────────────────────────────────────────────────────
function w2s(x, y) {
  return { x: x - state.cam.x + state.w / 2, y: y - state.cam.y + state.h / 2 };
}

function drawFloor() {
  const sim = state.sim;
  const half = sim.half;

  ctx.fillStyle = COL.bg;
  ctx.fillRect(0, 0, state.w, state.h);

  const p0 = w2s(-half, -half);
  const w = half * 2, h = half * 2;
  ctx.fillStyle = COL.floor;
  ctx.fillRect(p0.x, p0.y, w, h);

  // шахматные плиты 200×200 — чтобы читалось движение
  const cell = 200;
  for (let gx = -half; gx < half; gx += cell) {
    for (let gy = -half; gy < half; gy += cell) {
      const gx0 = Math.floor((gx + half) / cell), gy0 = Math.floor((gy + half) / cell);
      if ((gx0 + gy0) % 2 === 0) continue;
      const q = w2s(gx, gy);
      ctx.fillStyle = COL.floorAlt;
      ctx.fillRect(q.x, q.y, cell, cell);
    }
  }

  // тонкая сетка
  ctx.strokeStyle = COL.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let gx = -half; gx <= half; gx += 100) {
    const a = w2s(gx, -half), b = w2s(gx, half);
    ctx.moveTo(a.x + 0.5, a.y);
    ctx.lineTo(b.x + 0.5, b.y);
  }
  for (let gy = -half; gy <= half; gy += 100) {
    const a = w2s(-half, gy), b = w2s(half, gy);
    ctx.moveTo(a.x, a.y + 0.5);
    ctx.lineTo(b.x + 0.5, b.y + 0.5);
  }
  ctx.stroke();

  // стены арены
  ctx.strokeStyle = COL.wall;
  ctx.lineWidth = 4;
  ctx.strokeRect(p0.x, p0.y, w, h);
}

function polygon(x, y, r, corners, rot) {
  ctx.beginPath();
  for (let i = 0; i < corners; i++) {
    const a = rot + (i / corners) * Math.PI * 2 - Math.PI / 2;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawOrbs() {
  for (const o of state.sim.orbs) {
    const p = w2s(o.x, o.y);
    if (p.x < -20 || p.x > state.w + 20 || p.y < -20 || p.y > state.h + 20) continue;
    ctx.beginPath();
    ctx.fillStyle = 'rgba(88, 166, 255, 0.22)';
    ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = COL.orb;
    ctx.arc(p.x, p.y, 4 + Math.min(2, o.xp), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEnemies() {
  for (const e of state.sim.enemies) {
    const p = w2s(e.x, e.y);
    if (p.x < -60 || p.x > state.w + 60 || p.y < -60 || p.y > state.h + 60) continue;

    ctx.save();
    ctx.translate(p.x, p.y);

    polygon(0, 0, e.r, e.corners, e.rot);
    ctx.fillStyle = e.flash > 0 ? '#ffffff' : e.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.stroke();

    // полоска HP над врагом, если он ранен
    if (e.hp < e.maxHp) {
      const bw = e.r * 2;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(-bw / 2, -e.r - 9, bw, 4);
      ctx.fillStyle = COL.hp;
      ctx.fillRect(-bw / 2, -e.r - 9, bw * Math.max(0, e.hp / e.maxHp), 4);
    }
    ctx.restore();
  }
}

function drawBullets() {
  ctx.fillStyle = COL.bullet;
  for (const b of state.sim.bullets) {
    const p = w2s(b.x, b.y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles() {
  for (const q of state.sim.particles) {
    const p = w2s(q.x, q.y);
    const k = Math.max(0, q.life / q.maxLife);
    ctx.globalAlpha = k;
    ctx.fillStyle = q.color;
    ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
}

function drawHero() {
  const pl = state.sim.player;
  const p = w2s(pl.x, pl.y);

  // мигание при неуязвимости после удара
  const blink = pl.invuln > 0 && Math.floor(pl.invuln * 20) % 2 === 0;
  ctx.globalAlpha = blink ? 0.45 : 1;

  ctx.beginPath();
  ctx.fillStyle = COL.heroGlow;
  ctx.arc(p.x, p.y, pl.r + 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.fillStyle = COL.hero;
  ctx.arc(p.x, p.y, pl.r, 0, Math.PI * 2);
  ctx.fill();

  // «глаз» — куда смотрит
  ctx.beginPath();
  ctx.fillStyle = '#0d0f14';
  ctx.arc(p.x + pl.dirX * 6, p.y + pl.dirY * 6, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawJoystick() {
  if (!state.joy.active) return;
  const j = state.joy;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.fillStyle = 'rgba(230, 237, 243, 0.10)';
  ctx.arc(j.bx, j.by, 64, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(230, 237, 243, 0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.beginPath();
  ctx.fillStyle = 'rgba(230, 237, 243, 0.75)';
  ctx.arc(j.bx + j.x * 64, j.by + j.y * 64, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function fmtTime(t) {
  const sec = Math.floor(t);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m + ':' + (s < 10 ? '0' : '') + s;
}

function drawHud() {
  const sim = state.sim;
  const w = state.w;
  const top = state.safeTop;

  // полоса опыта — на всю ширину экрана
  ctx.fillStyle = 'rgba(230, 237, 243, 0.10)';
  ctx.fillRect(0, top, w, 5);
  ctx.fillStyle = COL.xp;
  ctx.fillRect(0, top, w * Math.min(1, sim.xp / sim.xpNext), 5);

  // hp
  const hpW = Math.min(180, w * 0.46);
  const hx = 16, hy = top + 14;
  ctx.fillStyle = 'rgba(230, 237, 243, 0.12)';
  ctx.fillRect(hx, hy, hpW, 10);
  const frac = Math.max(0, sim.player.hp / sim.player.maxHp);
  ctx.fillStyle = frac > 0.3 ? COL.hp : COL.hpLow;
  ctx.fillRect(hx, hy, hpW * frac, 10);

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = COL.dim;
  ctx.font = '600 12px -apple-system, system-ui, sans-serif';
  ctx.fillText(Math.max(0, Math.ceil(sim.player.hp)) + ' / ' + Math.round(sim.player.maxHp), hx, hy + 14);

  // справа: время, убийства, уровень
  ctx.textAlign = 'right';
  ctx.fillStyle = COL.text;
  ctx.font = '700 18px -apple-system, system-ui, sans-serif';
  ctx.fillText(fmtTime(sim.time), w - 16, hy);
  ctx.fillStyle = COL.dim;
  ctx.font = '500 12px -apple-system, system-ui, sans-serif';
  ctx.fillText('убито ' + sim.kills + ' · ур. ' + sim.level, w - 16, hy + 22);
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawLevelUp() {
  const sim = state.sim;
  ctx.fillStyle = COL.overlay;
  ctx.fillRect(0, 0, state.w, state.h);

  const cardW = Math.min(state.w - 40, 420);
  const cardH = 92;
  const gap = 12;
  const totalH = sim.cards.length * cardH + (sim.cards.length - 1) * gap;
  let y = Math.max(state.safeTop + 60, (state.h - totalH) / 2 + 20);
  const x = (state.w - cardW) / 2;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = COL.text;
  ctx.font = '700 22px -apple-system, system-ui, sans-serif';
  ctx.fillText('Уровень ' + sim.level, state.w / 2, y - 58);
  ctx.fillStyle = COL.dim;
  ctx.font = '500 13px -apple-system, system-ui, sans-serif';
  ctx.fillText('выбери одну модификацию', state.w / 2, y - 28);

  state.cardRects = [];
  for (let i = 0; i < sim.cards.length; i++) {
    const up = Core.UPGRADES[sim.cards[i]];
    const color = UP_COLORS[up.id] || COL.xp;

    ctx.fillStyle = 'rgba(22, 27, 36, 0.96)';
    roundRect(x, y, cardW, cardH, 16);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();

    // цветная полоска слева
    ctx.fillStyle = color;
    roundRect(x + 14, y + 18, 6, cardH - 36, 3);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = COL.text;
    ctx.font = '700 20px -apple-system, system-ui, sans-serif';
    ctx.fillText(up.title, x + 34, y + 18);
    ctx.fillStyle = color;
    ctx.font = '700 11px -apple-system, system-ui, sans-serif';
    ctx.fillText(up.tag, x + 34, y + 42);
    ctx.fillStyle = COL.dim;
    ctx.font = '500 13px -apple-system, system-ui, sans-serif';
    ctx.fillText(up.text, x + 34, y + 60);

    state.cardRects.push({ x: x, y: y, w: cardW, h: cardH, index: sim.cards[i] });
    y += cardH + gap;
  }
}

function drawDead() {
  const sim = state.sim;
  if (sim.deadAt === undefined) sim.deadAt = sim.time;

  ctx.fillStyle = COL.overlay;
  ctx.fillRect(0, 0, state.w, state.h);

  const isRecord = sim.time >= state.best - 0.05;
  if (isRecord) { state.best = sim.time; saveBest(state.best); }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = COL.text;
  ctx.font = '700 28px -apple-system, system-ui, sans-serif';
  ctx.fillText('Ты продержался ' + fmtTime(sim.time), state.w / 2, state.h * 0.30);

  ctx.fillStyle = COL.dim;
  ctx.font = '500 15px -apple-system, system-ui, sans-serif';
  ctx.fillText('убито врагов: ' + sim.kills + '  ·  уровень: ' + sim.level, state.w / 2, state.h * 0.30 + 44);
  ctx.fillText('рекорд: ' + fmtTime(state.best) + (isRecord ? '  — новый!' : ''), state.w / 2, state.h * 0.30 + 68);

  ctx.fillStyle = COL.xp;
  ctx.font = '700 16px -apple-system, system-ui, sans-serif';
  ctx.fillText('Коснись экрана — заново', state.w / 2, state.h * 0.30 + 120);
}

// ── Цикл ──────────────────────────────────────────────────────────────
let last = 0;
function frame(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
  last = now;

  const sim = state.sim;
  if (sim.mode === 'play') {
    Core.step(sim, dt, state.joy.active ? { x: state.joy.x, y: state.joy.y } : null);
    // плавная камера за героем, с ограничением по границам арены
    const tx = sim.player.x, ty = sim.player.y;
    state.cam.x += (tx - state.cam.x) * Math.min(1, dt * 8);
    state.cam.y += (ty - state.cam.y) * Math.min(1, dt * 8);
    const limX = Math.max(0, sim.half - state.w / 2);
    const limY = Math.max(0, sim.half - state.h / 2);
    state.cam.x = Math.max(-limX, Math.min(limX, state.cam.x));
    state.cam.y = Math.max(-limY, Math.min(limY, state.cam.y));
  } else if (sim.mode === 'levelup') {
    if (sim.deadAt !== undefined) sim.deadAt = undefined;
  }

  drawFloor();
  drawOrbs();
  drawParticles();
  drawEnemies();
  drawBullets();
  drawHero();
  drawJoystick();
  drawHud();

  if (sim.mode === 'levelup') drawLevelUp();
  else if (sim.mode === 'dead') drawDead();
  else state.cardRects = [];

  requestAnimationFrame(frame);
}

loadBest();
resize();
reset();
requestAnimationFrame(frame);
