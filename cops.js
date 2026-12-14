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
  hair: '#17130f',
  jacket: '#8b7a67',
  jacketSh: '#6a5d4e',
  tee: '#ece8e0',
  teePrint: '#c63b3b',
  pants: '#9c9c98',
  shoe: '#2b2b2e',
  cig: '#f1ede4',
  cigFilter: '#c86a38',
  // мент
  copBlue: '#2f4b7c',
  copTie: '#0d1017',
  copCollar: '#eef1f5',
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
  sprite: null,
  spriteReady: false,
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

// ── Стиль: плоские вырезки БЕЗ обводки, как в Южном Парке ────────────
function flat(color) { ctx.fillStyle = color; ctx.fill(); }

function shadow(x, y, rx, ry) {
  ctx.beginPath();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.ellipse(x, y + 3, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Прокурор Бажен — по фото: расстёгнутый серо-коричневый бомбер, белая футболка с красным
// принтом, серые джоггеры, тёмные «шторки», сигарета в углу рта. Стоит — большой палец вверх.
function drawBazhen(x, y, face, run, scale, idle) {
  const s = scale || 1;

  // Фото-спрайт (вырезка с фото) — приоритетный вариант
  if (state.spriteReady) {
    const img = state.sprite;
    const hgt = 132 * s;
    const wid = hgt * (img.width / img.height);
    const bob = idle ? Math.sin(state.sim.time * 2.2) * 1.5 : Math.abs(Math.sin(run)) * 3;
    const squash = idle ? 1 + Math.sin(state.sim.time * 2.2) * 0.012 : 1;

    // тень: мягкая полутень + тёмное контактное пятно под коленями
    ctx.beginPath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)';
    ctx.ellipse(x, y + 2, wid * 0.46, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
    ctx.ellipse(x, y, wid * 0.30, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(x, y - bob);
    ctx.scale(face * s, squash * s);
    ctx.drawImage(img, -wid / 2, -hgt, wid, hgt);
    ctx.restore();
    return;
  }

  const swing = Math.sin(run) * 0.5;
  const bob = idle ? 0 : Math.abs(Math.sin(run)) * 3;

  shadow(x, y, 27 * s, 8 * s);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face * s, s);
  ctx.translate(0, -bob);

  // ── ноги: серые джоггеры с просветом между штанинами ──
  ctx.save();
  ctx.translate(-17, -44);
  ctx.rotate(swing);
  rr(0, -2, 14, 46, 7); flat(PAL.pants);
  rr(-1, 36, 18, 11, 5); flat(PAL.shoe);
  ctx.restore();

  ctx.save();
  ctx.translate(17, -44);
  ctx.rotate(-swing);
  rr(-14, -2, 14, 46, 7); flat(PAL.pants);
  rr(-17, 36, 18, 11, 5); flat(PAL.shoe);
  ctx.restore();

  // ── белая футболка с красным принтом (под расстёгнутой курткой) ──
  rr(-14, -97, 28, 48, 5); flat(PAL.tee);
  ellipse(0, -98, 9, 6); flat(PAL.skin);              // шея в вырезе
  rr(-9, -86, 18, 20, 4); flat(PAL.teePrint);         // красный принт
  rr(-5, -80, 10, 3, 1.5); flat(PAL.tee);
  rr(-5, -73, 10, 3, 1.5); flat(PAL.tee);

  // ── полы расстёгнутого бомбера ──
  rr(-27, -96, 15, 58, 9); flat(PAL.jacket);
  rr(12, -96, 15, 58, 9); flat(PAL.jacket);
  // воротник-резинка (две половинки, стык на груди)
  rr(-27, -100, 21, 12, 6); flat(PAL.jacketSh);
  rr(6, -100, 21, 12, 6); flat(PAL.jacketSh);
  // манжеты-планки по краю борта
  ctx.fillStyle = PAL.jacketSh;
  ctx.fillRect(-14, -94, 2.5, 52);
  ctx.fillRect(11.5, -94, 2.5, 52);

  // ── левая рука (опущена) ──
  ctx.save();
  ctx.translate(-25, -86);
  ctx.rotate(swing * 0.7 + 0.12);
  rr(-8, 0, 14, 32, 7); flat(PAL.jacket);
  rr(-8, 24, 14, 8, 4); flat(PAL.jacketSh);
  ellipse(-1, 35, 7.5, 7.5); flat(PAL.skin);
  ctx.restore();

  // ── правая рука при беге ──
  if (!idle) {
    ctx.save();
    ctx.translate(25, -86);
    ctx.rotate(-swing * 0.7 - 0.12);
    rr(-6, 0, 14, 32, 7); flat(PAL.jacket);
    rr(-6, 24, 14, 8, 4); flat(PAL.jacketSh);
    ellipse(1, 35, 7.5, 7.5); flat(PAL.skin);
    ctx.restore();
  }

  // ── голова ──
  ellipse(0, -118, 26, 24); flat(PAL.skin);

  // волосы «шторки»: шапка + две пряди на висках + чёлки
  ellipse(0, -138, 27, 11); flat(PAL.hair);
  ellipse(-22, -122, 4.5, 9); flat(PAL.hair);
  ellipse(22, -122, 4.5, 9); flat(PAL.hair);
  ctx.beginPath();
  ctx.moveTo(-2, -134); ctx.quadraticCurveTo(-14, -136, -19, -125);
  ctx.quadraticCurveTo(-9, -131, -2, -134); ctx.closePath(); flat(PAL.hair);
  ctx.beginPath();
  ctx.moveTo(2, -134); ctx.quadraticCurveTo(14, -136, 19, -125);
  ctx.quadraticCurveTo(9, -131, 2, -134); ctx.closePath(); flat(PAL.hair);

  // глаза
  ellipse(-9, -113, 8.8, 9.6); flat('#ffffff');
  ellipse(9, -113, 8.8, 9.6); flat('#ffffff');
  ctx.beginPath(); ctx.fillStyle = '#1a1412';
  ctx.arc(-8, -112, 2.5, 0, 6.28); ctx.fill();
  ctx.beginPath(); ctx.arc(10, -112, 2.5, 0, 6.28); ctx.fill();

  // брови
  ctx.save(); ctx.translate(-10, -125); ctx.rotate(-0.12); rr(-8, -2.5, 16, 5, 2.5); flat(PAL.hair); ctx.restore();
  ctx.save(); ctx.translate(10, -125); ctx.rotate(0.05); rr(-8, -2.5, 16, 5, 2.5); flat(PAL.hair); ctx.restore();

  // ухмылка
  ctx.beginPath();
  ctx.strokeStyle = '#1a1412';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.moveTo(-4, -99);
  ctx.quadraticCurveTo(3, -94, 10, -99);
  ctx.stroke();

  // ── сигарета: торчит из угла рта влево-вниз, белая с оранжевым фильтром ──
  ctx.save();
  ctx.translate(-16, -101);
  ctx.rotate(Math.PI - 0.22);          // направление влево-вниз
  rr(0, -3.5, 9, 7, 3); flat(PAL.cigFilter);       // фильтр у рта
  rr(7, -3, 26, 6, 3); flat(PAL.cig);              // белая папироса
  rr(29, -4, 6, 8, 3); flat('#b23122');            // тлеющий кончик
  ctx.restore();

  // ── большой палец вверх поверх всего (в покое) ──
  if (idle) {
    ctx.save();
    ctx.translate(34, -86);
    ctx.rotate(0.35);
    // рукав поднят вверх
    rr(-10, -26, 20, 28, 9); flat(PAL.jacket);
    rr(-10, -27, 20, 7, 4); flat(PAL.jacketSh);         // манжета
    // кулак — темнее, чтобы большой палец читался отдельно
    rr(-13, -44, 26, 20, 8); flat(PAL.skinSh);
    // костяшки
    ctx.fillStyle = PAL.skin;
    rr(-9, -42, 6, 5, 2); flat(PAL.skin);
    rr(1, -42, 6, 5, 2); flat(PAL.skin);
    // большой палец: светлый, торчит вверх
    rr(-10, -68, 11, 26, 5.5); flat(PAL.skin);
    ctx.restore();
  }

  ctx.restore();
}

// ── Мент: тёмно-синяя рубашка с короткими рукавами, чёрный галстук,
//     фуражка с золотой кокардой, ремень с бляхой и кобурой, усы ──
// look: 0 — без усов, 1 — тёмные усы, 2 — седые усы
function drawCop(x, y, face, run, scale, look) {
  const s = scale || 1;
  const swing = Math.sin(run) * 0.55;
  const bob = Math.abs(Math.sin(run)) * 3;

  shadow(x, y, 25 * s, 7.5 * s);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face * s, s);
  ctx.translate(0, -bob);

  // ноги с просветом
  ctx.save();
  ctx.translate(-16, -40);
  ctx.rotate(swing);
  rr(0, -2, 13, 42, 6); flat(PAL.copBlueDark);
  rr(-1, 33, 17, 11, 5); flat(PAL.copCapVisor);
  ctx.restore();

  ctx.save();
  ctx.translate(16, -40);
  ctx.rotate(-swing);
  rr(-13, -2, 13, 42, 6); flat(PAL.copBlueDark);
  rr(-16, 33, 17, 11, 5); flat(PAL.copCapVisor);
  ctx.restore();

  // китель
  rr(-26, -92, 52, 54, 15); flat(PAL.copBlue);
  // белый воротничок
  ctx.beginPath();
  ctx.moveTo(-9, -94); ctx.lineTo(-1, -94); ctx.lineTo(-5, -84); ctx.closePath(); flat(PAL.copCollar);
  ctx.beginPath();
  ctx.moveTo(9, -94); ctx.lineTo(1, -94); ctx.lineTo(5, -84); ctx.closePath(); flat(PAL.copCollar);
  // галстук
  ctx.beginPath();
  ctx.moveTo(-4, -90); ctx.lineTo(4, -90); ctx.lineTo(7, -70); ctx.lineTo(0, -60); ctx.lineTo(-7, -70);
  ctx.closePath(); flat(PAL.copTie);
  // именная плашка
  rr(10, -82, 12, 4.5, 2); flat(PAL.copBadge);
  // ремень, пряжка, кобура
  rr(-26, -46, 52, 9, 3); flat(PAL.copTie);
  rr(-6, -47, 12, 11, 2); flat(PAL.copBadge);
  rr(19, -40, 9, 15, 3); flat(PAL.copTie);

  // руки: короткий рукав + предплечье + кисть
  ctx.save();
  ctx.translate(-27, -84);
  ctx.rotate(-swing * 0.5 - 0.06);
  rr(-8, 0, 14, 15, 7); flat(PAL.copBlue);           // короткий рукав
  rr(-6, 12, 11, 18, 5); flat(PAL.copSkin);         // предплечье
  ellipse(-0.5, 32, 6, 6); flat(PAL.copSkin);        // кисть
  ctx.restore();

  ctx.save();
  ctx.translate(27, -84);
  ctx.rotate(swing * 0.5 + 0.06);
  rr(-6, 0, 14, 15, 7); flat(PAL.copBlue);
  rr(-5, 12, 11, 18, 5); flat(PAL.copSkin);
  ellipse(0.5, 32, 6, 6); flat(PAL.copSkin);
  ctx.restore();

  // голова
  ellipse(0, -116, 24, 22); flat(PAL.copSkin);
  ellipse(-22, -108, 4, 6.5); flat(PAL.hair);
  ellipse(22, -108, 4, 6.5); flat(PAL.hair);

  // глаза
  ellipse(-9, -112, 8.2, 9); flat('#ffffff');
  ellipse(9, -112, 8.2, 9); flat('#ffffff');
  ctx.beginPath(); ctx.fillStyle = '#14100e';
  ctx.arc(-8, -111, 2.4, 0, 6.28); ctx.fill();
  ctx.beginPath(); ctx.arc(10, -111, 2.4, 0, 6.28); ctx.fill();

  // брови
  ctx.save(); ctx.translate(-10, -123); ctx.rotate(0.22); rr(-8, -2.5, 16, 5, 2.5); flat(PAL.hair); ctx.restore();
  ctx.save(); ctx.translate(10, -123); ctx.rotate(-0.22); rr(-8, -2.5, 16, 5, 2.5); flat(PAL.hair); ctx.restore();

  // усы
  if (look === 1) {
    ctx.beginPath();
    ctx.moveTo(-17, -100); ctx.quadraticCurveTo(-8, -109, 0, -104);
    ctx.quadraticCurveTo(8, -109, 17, -100);
    ctx.quadraticCurveTo(8, -96, 0, -99);
    ctx.quadraticCurveTo(-8, -96, -17, -100);
    ctx.closePath(); flat('#2c2420');
  } else if (look === 2) {
    ctx.beginPath();
    ctx.moveTo(-16, -101); ctx.quadraticCurveTo(-8, -108, 0, -104);
    ctx.quadraticCurveTo(8, -108, 16, -101);
    ctx.quadraticCurveTo(8, -97, 0, -100);
    ctx.quadraticCurveTo(-8, -97, -16, -101);
    ctx.closePath(); flat('#9aa0a8');
  }

  // рот
  ellipse(0, -95, 5, 3.6); flat('#1a1412');

  // фуражка
  ctx.beginPath();
  ctx.moveTo(-26, -130); ctx.lineTo(-21, -156); ctx.lineTo(21, -156); ctx.lineTo(26, -130);
  ctx.closePath(); flat(PAL.copCap);
  ellipse(0, -129, 27, 7); flat(PAL.copCapVisor);
  ellipse(0, -143, 7.5, 6.5); flat(PAL.copBadge);
  ellipse(0, -143, 2.8, 2.8); flat(PAL.copCapVisor);

  ctx.restore();
}

// ── Фон ───────────────────────────────────────────────────────────────
function drawBackground() {
  const w = state.w, h = state.h;
  const cam = state.camX;

  // небо
  ctx.fillStyle = PAL.sky;
  ctx.fillRect(0, 0, w, h);

  // облака
  const cx = (cam * 0.25) % 480;
  ctx.fillStyle = PAL.cloud;
  for (let i = -1; i < 4; i++) {
    const bx = i * 480 - cx + 60;
    const by = h * 0.12 + (i % 2) * 44;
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

  // дома вдоль улицы — плоские, без контуров
  const camP = cam * 0.7;
  const spacing = 320;
  const start = Math.floor(camP / spacing) - 1;
  for (let i = start; i < start + 4; i++) {
    const hx = i * spacing - camP + 40;
    const hh = 120 + ((i * 37) % 40);
    const hw = 150;
    const baseY = h * 0.50;
    ctx.fillStyle = PAL.house;
    ctx.fillRect(hx, baseY - hh, hw, hh);
    // крыша
    ctx.fillStyle = PAL.roof;
    ctx.beginPath();
    ctx.moveTo(hx - 8, baseY - hh);
    ctx.lineTo(hx + hw / 2, baseY - hh - 46);
    ctx.lineTo(hx + hw + 8, baseY - hh);
    ctx.closePath();
    ctx.fill();
    // окна с переплётом
    ctx.fillStyle = PAL.window;
    for (let wx = 0; wx < 2; wx++) {
      for (let wy = 0; wy < 2; wy++) {
        const ox = hx + 24 + wx * 62, oy = baseY - hh + 22 + wy * 48;
        ctx.fillRect(ox, oy, 42, 34);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ox + 19, oy, 4, 34);
        ctx.fillRect(ox, oy + 15, 42, 4);
        ctx.fillStyle = PAL.window;
      }
    }
    // кустик у дома
    ctx.fillStyle = PAL.hill;
    ctx.beginPath();
    ctx.arc(hx + 12, baseY - 10, 14, 0, 6.28);
    ctx.arc(hx + 26, baseY - 16, 16, 0, 6.28);
    ctx.fill();
  }

  // тротуар
  ctx.fillStyle = PAL.sidewalk;
  ctx.fillRect(0, h * 0.50, w, h * 0.06);

  // дорога
  ctx.fillStyle = PAL.road;
  ctx.fillRect(0, h * 0.56, w, h * 0.44);

  // разметка между полосами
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
      drawCop(toScreen(c.x), state.laneY[Math.round(c.lane)], c.dir < 0 ? -1 : 1, c.phase, 0.9, c.look || 0);
    } });
  }
  actors.push({ lane: sim.player.lane, draw: function () {
    const p = sim.player;
    const idle = !state.joy.active || Math.hypot(state.joy.x, state.joy.y) < 0.08;
    drawBazhen(toScreen(p.x), state.laneY[Math.round(p.lane)], p.face, p.runPhase, 1, idle);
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

  ctx.font = '600 13px -apple-system, system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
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

function loadSprite() {
  const img = new Image();
  img.onload = function () { state.sprite = img; state.spriteReady = true; };
  img.src = 'assets/bazhen-photo.png';
}

loadBest();
loadSprite();
resize();
reset();
requestAnimationFrame(frame);
