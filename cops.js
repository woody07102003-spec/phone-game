// cops.js — «Прокурор Бажен»: рисуем плоскими вырезками (стиль Южного Парка),
// бегаем по улице и ловим ментов. Логика — в cops_core.js (CopsCore).

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hint = document.getElementById('hint');

const Core = CopsCore;

const PAL = {
  outline: '#171a20',
  sky: '#a9d8f2',
  cloud: '#ffffff',
  hill: '#74c043',
  hillFar: '#5aa838',
  house: '#e8dcc8',
  roof: '#c0503f',
  window: '#8ec5e8',
  sidewalk: '#cdd2d6',
  road: '#70757d',
  roadLine: '#e8ecf0',
  // прокурор Бажен — по фото
  skin: '#e2b698',
  skinSh: '#c79a7c',
  hair: '#1d1918',
  jacket: '#7a6a58',
  jacketSh: '#5e5145',
  tee: '#ece8e0',
  teePrint: '#c63b3b',
  pants: '#9c9c98',
  shoe: '#2b2b2e',
  cig: '#f1ede4',
  cigFilter: '#c86a38',
  // мент
  copBlue: '#2f4b7c',
  copBlueDark: '#22375c',
  copCap: '#1d3152',
  copBadge: '#e3c64a',
  copSkin: '#e8bd9e',
  copCapVisor: '#12181f',
};

const state = {
  w: 0, h: 0, dpr: 1, safeTop: 0,
  sim: null,
  camX: 0,
  laneY: [0, 0, 0],
  joy: { active: false, bx: 0, by: 0, x: 0, y: 0 },
  pointer: { down: false, sx: 0, sy: 0, moved: false },
  popups: [],
  best: 0,
  overAt: 0,
};

function loadBest() {
  try { state.best = parseInt(localStorage.getItem('phone-game-cops-best') || '0', 10) || 0; }
  catch (e) { state.best = 0; }
}
function saveBest(v) { try { localStorage.setItem('phone-game-cops-best', String(v)); } catch (e) {} }

function reset() {
  state.sim = Core.createSim();
  state.camX = 0;
  state.popups = [];
  state.joy.active = false;
  state.pointer.down = false;
  state.overAt = 0;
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

  // три полосы: дальняя выше, ближняя ниже
  const base = state.h * 0.70;
  state.laneY = [base - 62, base - 28, base + 8];
  state.roadTop = state.h * 0.56;
  state.sideTop = state.h * 0.50;
}

// ── Ввод: тот же джойстик, что в арене ──────────────────────────────
function pointerPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function onDown(e) {
  e.preventDefault();
  const p = pointerPos(e);
  state.pointer.down = true; state.pointer.sx = p.x; state.pointer.sy = p.y; state.pointer.moved = false;
  if (state.sim.mode === 'play') {
    state.joy.active = true;
    state.joy.bx = p.x; state.joy.by = p.y; state.joy.x = 0; state.joy.y = 0;
  }
}

function onMove(e) {
  if (!state.pointer.down) return;
  e.preventDefault();
  const p = pointerPos(e);
  if (Math.hypot(p.x - state.pointer.sx, p.y - state.pointer.sy) > 14) state.pointer.moved = true;
  if (state.joy.active) {
    const dx = p.x - state.joy.bx, dy = p.y - state.joy.by;
    const len = Math.hypot(dx, dy);
    if (len > 18 && hint) hint.classList.add('off');
    const max = 64;
    const k = len > max ? max / len : 1;
    state.joy.x = (dx * k) / max;
    state.joy.y = (dy * k) / max;
  }
}

function onUp(e) {
  e.preventDefault();
  const wasTap = state.pointer.down && !state.pointer.moved;
  state.pointer.down = false;
  state.joy.active = false;
  state.joy.x = 0; state.joy.y = 0;
  if (wasTap && state.sim.mode === 'over' && state.sim.time - state.overAt > 0.5) reset();
}

canvas.addEventListener('pointerdown', onDown, { passive: false });
canvas.addEventListener('pointermove', onMove, { passive: false });
canvas.addEventListener('pointerup', onUp, { passive: false });
canvas.addEventListener('pointercancel', onUp, { passive: false });
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);

// ── Примитивы в стиле вырезки ────────────────────────────────────────
function shape(fill, lw) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = PAL.outline;
  ctx.lineWidth = lw || 2;
  if (lw === 0) return;
  ctx.stroke();
}

function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function ellipse(x, y, rx, ry, rot) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2);
}

// ── Прокурор Бажен ───────────────────────────────────────────────────
// (x, y) — точка под ногами; face: 1 вправо, -1 влево; run: фаза бега
function drawBazhen(x, y, face, run, scale) {
  const s = scale || 1;
  const swing = Math.sin(run) * 0.55;
  const bob = Math.abs(Math.sin(run)) * 3;

  // тень-подставка под ногами
  ctx.beginPath();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.ellipse(x, y + 4, 24 * s, 8 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face * s, s);
  ctx.translate(0, -bob);

  // ноги (серые штаны) — вращаются вокруг бедра
  ctx.save();
  ctx.translate(-10, -40);
  ctx.rotate(swing);
  rr(0, -2, 14, 44, 6);
  shape(PAL.pants);
  rr(-2, 34, 18, 10, 4);            // ботинок
  shape(PAL.shoe);
  ctx.restore();

  ctx.save();
  ctx.translate(10, -40);
  ctx.rotate(-swing);
  rr(-14, -2, 14, 44, 6);
  shape(PAL.pants);
  rr(-18, 34, 18, 10, 4);
  shape(PAL.shoe);
  ctx.restore();

  // корпус: бомбер
  rr(-22, -92, 44, 56, 14);
  shape(PAL.jacket);
  // белая футболка с красным принтом
  rr(-8, -90, 16, 40, 5);
  shape(PAL.tee, 1.5);
  ctx.fillStyle = PAL.teePrint;
  ctx.beginPath();
  ctx.moveTo(-6, -80); ctx.lineTo(6, -80); ctx.lineTo(0, -70); ctx.closePath();
  ctx.fill();
  // молния-полоса и воротник-резинка
  ctx.strokeStyle = PAL.jacketSh;
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-9, -90); ctx.lineTo(-9, -40); ctx.moveTo(9, -90); ctx.lineTo(9, -40); ctx.stroke();
  rr(-22, -94, 44, 10, 5);
  shape(PAL.jacketSh, 1.5);

  // руки-рукава (вращаются в противофазе ногам)
  ctx.save();
  ctx.translate(-20, -84);
  ctx.rotate(-swing * 0.9);
  rr(-10, 0, 13, 34, 6);
  shape(PAL.jacket);
  ellipse(-4, 36, 7, 7); shape(PAL.skin, 1.6);   // кисть
  ctx.restore();

  ctx.save();
  ctx.translate(20, -84);
  ctx.rotate(swing * 0.9);
  rr(-3, 0, 13, 34, 6);
  shape(PAL.jacket);
  ellipse(4, 36, 7, 7); shape(PAL.skin, 1.6);
  ctx.restore();

  // голова: большая круглая, как в Южном Парке
  ellipse(0, -118, 22, 21); shape(PAL.skin, 2);
  // ухо
  ellipse(-21, -116, 5, 6); shape(PAL.skin, 1.5);

  // волосы «шторки»: две большие пряди + затылок
  ctx.beginPath();
  ctx.moveTo(-23, -124);
  ctx.quadraticCurveTo(-25, -147, -4, -146);
  ctx.quadraticCurveTo(-6, -138, -10, -133);
  ctx.quadraticCurveTo(-18, -131, -21, -122);
  ctx.closePath();
  shape(PAL.hair, 1.8);

  ctx.beginPath();
  ctx.moveTo(23, -124);
  ctx.quadraticCurveTo(25, -147, 4, -146);
  ctx.quadraticCurveTo(6, -138, 10, -133);
  ctx.quadraticCurveTo(18, -131, 21, -122);
  ctx.closePath();
  shape(PAL.hair, 1.8);

  // брови, глаза, ухмылка
  ctx.strokeStyle = PAL.hair;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-13, -126); ctx.lineTo(-4, -125);
  ctx.moveTo(4, -125); ctx.lineTo(13, -126);
  ctx.stroke();

  ellipse(-8, -119, 4.2, 4.6); shape('#ffffff', 1.5);
  ellipse(8, -119, 4.2, 4.6); shape('#ffffff', 1.5);
  ctx.fillStyle = '#261812';
  ctx.beginPath(); ctx.arc(-7, -118, 2, 0, 6.28); ctx.fill();
  ctx.beginPath(); ctx.arc(9, -118, 2, 0, 6.28); ctx.fill();

  ctx.strokeStyle = PAL.outline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-7, -109);
  ctx.quadraticCurveTo(0, -103, 8, -108);
  ctx.stroke();

  // сигарета в углу рта: белая папироса + оранжевый фильтр
  ctx.save();
  ctx.translate(-10, -107);
  ctx.rotate(0.35);
  rr(0, -2.5, 17, 5, 2); shape(PAL.cig, 1.2);
  rr(16, -3, 8, 6, 2); shape(PAL.cigFilter, 1.2);
  ctx.restore();

  ctx.restore();
}

// ── Мент ─────────────────────────────────────────────────────────────
function drawCop(x, y, face, run, scale) {
  const s = scale || 1;
  const swing = Math.sin(run) * 0.6;
  const bob = Math.abs(Math.sin(run)) * 3;

  ctx.beginPath();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.ellipse(x, y + 4, 22 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face * s, s);
  ctx.translate(0, -bob);

  // ноги
  ctx.save();
  ctx.translate(-9, -38);
  ctx.rotate(swing);
  rr(0, -2, 13, 42, 6);
  shape(PAL.copBlueDark);
  rr(-2, 32, 17, 10, 4);
  shape(PAL.copCapVisor);
  ctx.restore();

  ctx.save();
  ctx.translate(9, -38);
  ctx.rotate(-swing);
  rr(-13, -2, 13, 42, 6);
  shape(PAL.copBlueDark);
  rr(-17, 32, 17, 10, 4);
  shape(PAL.copCapVisor);
  ctx.restore();

  // корпус, погоны, пояс
  rr(-21, -88, 42, 52, 13);
  shape(PAL.copBlue);
  // ремень
  rr(-21, -44, 42, 8, 3);
  shape(PAL.outline, 0);
  ctx.fillStyle = PAL.copBadge;
  ctx.fillRect(-5, -44, 10, 8);
  // пуговицы
  ctx.fillStyle = PAL.copBadge;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(0, -80 + i * 11, 2.2, 0, 6.28); ctx.fill(); }

  // руки (взмахивают, когда убегают)
  ctx.save();
  ctx.translate(-19, -80);
  ctx.rotate(-swing);
  rr(-10, 0, 12, 32, 6);
  shape(PAL.copBlue);
  ellipse(-4, 34, 6.5, 6.5); shape(PAL.copSkin, 1.6);
  ctx.restore();

  ctx.save();
  ctx.translate(19, -80);
  ctx.rotate(swing);
  rr(-2, 0, 12, 32, 6);
  shape(PAL.copBlue);
  ellipse(4, 34, 6.5, 6.5); shape(PAL.copSkin, 1.6);
  ctx.restore();

  // голова
  ellipse(0, -112, 20, 19); shape(PAL.copSkin, 2);

  // фуражка: тулья + козырёк + кокарда
  ctx.beginPath();
  ctx.moveTo(-22, -122);
  ctx.quadraticCurveTo(-22, -140, 0, -140);
  ctx.quadraticCurveTo(22, -140, 22, -122);
  ctx.closePath();
  shape(PAL.copCap, 2);
  rr(-25, -124, 50, 7, 3);
  shape(PAL.copCapVisor, 1.6);
  ellipse(0, -128, 5, 5); shape(PAL.copBadge, 1.4);

  // глаза, брови (недовольные), усы
  ellipse(-7, -113, 3.6, 4); shape('#ffffff', 1.4);
  ellipse(7, -113, 3.6, 4); shape('#ffffff', 1.4);
  ctx.fillStyle = '#1a1210';
  ctx.beginPath(); ctx.arc(-7, -112, 1.8, 0, 6.28); ctx.fill();
  ctx.beginPath(); ctx.arc(7, -112, 1.8, 0, 6.28); ctx.fill();

  ctx.strokeStyle = PAL.outline;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-13, -120); ctx.lineTo(-3, -117);
  ctx.moveTo(13, -120); ctx.lineTo(3, -117);
  ctx.stroke();

  // усы
  ctx.strokeStyle = '#3a2c26';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-8, -104);
  ctx.quadraticCurveTo(-3, -108, 0, -105);
  ctx.quadraticCurveTo(3, -108, 8, -104);
  ctx.stroke();

  // рот — перекошенный от испуга
  ctx.strokeStyle = PAL.outline;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, -99, 5, 3, 0, 0, 6.28);
  ctx.stroke();

  ctx.restore();
}

// ── Фон ───────────────────────────────────────────────────────────────
function drawBackground() {
  const w = state.w, h = state.h;
  const cam = state.camX;

  // небо
  ctx.fillStyle = PAL.sky;
  ctx.fillRect(0, 0, w, h);
  // облака (лёгкий параллакс)
  const cx = (cam * 0.25) % 480;
  ctx.fillStyle = PAL.cloud;
  for (let i = -1; i < 4; i++) {
    const bx = i * 480 - cx + 80;
    const by = h * 0.12 + (i % 2) * 40;
    ctx.beginPath();
    ctx.arc(bx, by, 26, 0, 6.28);
    ctx.arc(bx + 28, by - 10, 30, 0, 6.28);
    ctx.arc(bx + 62, by, 24, 0, 6.28);
    ctx.fill();
  }

  // дальние холмы
  ctx.fillStyle = PAL.hillFar;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.52);
  for (let x = 0; x <= w; x += 60) {
    ctx.lineTo(x, h * 0.42 + Math.sin((x + cam * 0.5) * 0.01) * 18);
  }
  ctx.lineTo(w, h * 0.56); ctx.lineTo(0, h * 0.56); ctx.closePath();
  ctx.fill();

  // дома вдоль улицы
  const camP = cam * 0.7;
  const spacing = 320;
  const start = Math.floor(camP / spacing) - 1;
  for (let i = start; i < start + 4; i++) {
    const hx = i * spacing - camP + 40;
    const hh = 120 + ((i * 37) % 40);
    const hw = 150;
    const baseY = h * 0.50;
    ctx.fillStyle = PAL.house;
    ctx.strokeStyle = PAL.outline;
    ctx.lineWidth = 2;
    ctx.fillRect(hx, baseY - hh, hw, hh);
    ctx.strokeRect(hx, baseY - hh, hw, hh);
    // крыша
    ctx.fillStyle = PAL.roof;
    ctx.beginPath();
    ctx.moveTo(hx - 8, baseY - hh);
    ctx.lineTo(hx + hw / 2, baseY - hh - 46);
    ctx.lineTo(hx + hw + 8, baseY - hh);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    // окна
    ctx.fillStyle = PAL.window;
    for (let wx = 0; wx < 2; wx++) {
      for (let wy = 0; wy < 2; wy++) {
        ctx.fillRect(hx + 24 + wx * 62, baseY - hh + 22 + wy * 48, 42, 34);
        ctx.strokeRect(hx + 24 + wx * 62, baseY - hh + 22 + wy * 48, 42, 34);
      }
    }
  }

  // тротуар
  ctx.fillStyle = PAL.sidewalk;
  ctx.fillRect(0, h * 0.50, w, h * 0.06);
  ctx.strokeStyle = PAL.outline;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.50); ctx.lineTo(w, h * 0.50);
  ctx.stroke();

  // дорога
  ctx.fillStyle = PAL.road;
  ctx.fillRect(0, h * 0.56, w, h * 0.44);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.56); ctx.lineTo(w, h * 0.56);
  ctx.stroke();

  // разметка: пунктир между полосами
  ctx.strokeStyle = 'rgba(232, 236, 240, 0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([28, 26]);
  const off = -(cam % 54);
  for (let k = 0; k < 2; k++) {
    const y = (state.laneY[k] + state.laneY[k + 1]) / 2 + 2;
    ctx.beginPath();
    ctx.moveTo(off, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

// ── Сущности ──────────────────────────────────────────────────────────
function toScreen(x) { return x - state.camX; }

function drawWorld() {
  const sim = state.sim;

  // менты и герой — сортируем по полосе, ближние сверху (рисуются последними)
  const actors = [];
  for (const c of sim.cops) {
    actors.push({ lane: c.lane, draw: function () {
      drawCop(toScreen(c.x), state.laneY[Math.round(c.lane)], c.dir < 0 ? -1 : 1, c.phase, 0.92);
    } });
  }
  actors.push({ lane: sim.player.lane, draw: function () {
    const p = sim.player;
    drawBazhen(toScreen(p.x), state.laneY[Math.round(p.lane)], p.face, p.runPhase, 1);
  } });
  actors.sort(function (a, b) { return a.lane - b.lane; });
  for (const a of actors) a.draw();

  // всплывающие «+1» и «задержан»
  for (const p of state.popups) {
    const k = 1 - p.t / 1.1;
    ctx.globalAlpha = Math.max(0, k);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 3;
    ctx.font = '700 ' + Math.round(18 + (1 - k) * 6) + 'px -apple-system, system-ui, sans-serif';
    const ty = state.laneY[Math.round(p.lane)] - 150 - (1 - k) * 30;
    ctx.strokeText(p.text, toScreen(p.x), ty);
    ctx.fillText(p.text, toScreen(p.x), ty);
    ctx.globalAlpha = 1;
  }
}

function drawJoystick() {
  if (!state.joy.active) return;
  const j = state.joy;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 2;
  ctx.arc(j.bx, j.by, 60, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.arc(j.bx + j.x * 60, j.by + j.y * 60, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawHud() {
  const sim = state.sim;
  const w = state.w;
  const top = state.safeTop + 12;

  ctx.textBaseline = 'top';

  // время слева
  ctx.textAlign = 'left';
  ctx.fillStyle = '#171a20';
  ctx.font = '800 30px -apple-system, system-ui, sans-serif';
  const tstr = Math.ceil(Math.max(0, sim.timeLeft)) + 'с';
  ctx.fillStyle = sim.timeLeft < 10 ? '#f85149' : '#ffffff';
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 4;
  ctx.strokeText(tstr, 16, top);
  ctx.fillText(tstr, 16, top);

  // очки справа
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 26px -apple-system, system-ui, sans-serif';
  ctx.strokeText(String(sim.score), w - 16, top);
  ctx.fillText(String(sim.score), w - 16, top);

  ctx.font = '600 12px -apple-system, system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.strokeText('задержано · рекорд ' + state.best, w - 16, top + 32);
  ctx.fillText('задержано · рекорд ' + state.best, w - 16, top + 32);

  // комбо
  if (sim.combo >= 2) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = '800 22px -apple-system, system-ui, sans-serif';
    const txt = 'серия ×' + sim.combo;
    ctx.strokeText(txt, w / 2, top);
    ctx.fillText(txt, w / 2, top);
  }
}

function drawOver() {
  const sim = state.sim;
  if (!state.overAt) state.overAt = sim.time;

  ctx.fillStyle = 'rgba(10, 14, 20, 0.62)';
  ctx.fillRect(0, 0, state.w, state.h);

  const isRecord = sim.score > state.best;
  if (isRecord) { state.best = sim.score; saveBest(state.best); }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 28px -apple-system, system-ui, sans-serif';
  ctx.fillText('Смена окончена', state.w / 2, state.h * 0.30);

  ctx.font = '600 16px -apple-system, system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.fillText('задержано ментов: ' + sim.score, state.w / 2, state.h * 0.30 + 46);
  ctx.fillText('лучшая серия: ×' + sim.maxCombo, state.w / 2, state.h * 0.30 + 72);
  ctx.fillText('рекорд: ' + state.best + (isRecord ? ' — новый!' : ''), state.w / 2, state.h * 0.30 + 98);

  ctx.fillStyle = '#58a6ff';
  ctx.font = '700 16px -apple-system, system-ui, sans-serif';
  ctx.fillText('Коснись экрана — ещё раз', state.w / 2, state.h * 0.30 + 148);
}

// ── Цикл ──────────────────────────────────────────────────────────────
let last = 0;
function frame(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
  last = now;

  const sim = state.sim;
  if (sim.mode === 'play') {
    const before = sim.events.length;
    Core.step(sim, dt, state.joy.active ? { x: state.joy.x, y: state.joy.y } : null);
    for (let i = before; i < sim.events.length; i++) {
      const ev = sim.events[i];
      if (ev.type === 'catch') state.popups.push({ x: ev.x, lane: ev.lane, text: '+' + ev.gain, t: 0 });
    }
    if (sim.events.length > 60) sim.events.splice(0, sim.events.length - 30);

    // камера
    const target = Math.max(0, Math.min(sim.w - state.w, sim.player.x - state.w * 0.42));
    state.camX += (target - state.camX) * Math.min(1, dt * 8);
  }

  for (let i = state.popups.length - 1; i >= 0; i--) {
    state.popups[i].t += dt;
    if (state.popups[i].t > 1.1) state.popups.splice(i, 1);
  }

  drawBackground();
  drawWorld();
  drawJoystick();
  drawHud();
  if (sim.mode === 'over') drawOver();

  requestAnimationFrame(frame);
}

loadBest();
resize();
reset();
requestAnimationFrame(frame);
