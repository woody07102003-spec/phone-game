// cops_core.js — логика игры «Прокурор Бажен»: бегает по улице, ловит ментов.
// Без DOM, тестируется в node (tools/test_cops.js).

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CopsCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STREET_W = 2600;     // длина улицы, px
  const LANES = 3;           // три полосы (0 — дальняя, 2 — ближняя)
  const ROUND = 60;          // длительность раунда, сек
  const CATCH_DX = 30;       // радиус поимки по X
  const CATCH_DY = 0.55;     // радиус поимки по полосам (в долях полосы)
  const FLEE_R = 330;        // с какого расстояния мент начинает убегать

  function createSim(opts) {
    opts = opts || {};
    return {
      rng: opts.rng || Math.random,
      w: STREET_W,
      lanes: LANES,
      time: 0,
      timeLeft: ROUND,
      mode: 'play',            // play | over
      score: 0,
      best: 0,
      combo: 0,
      comboT: 0,
      maxCombo: 0,
      spawnTimer: 0.6,
      cops: [],
      events: [],              // {type:'catch'|'spawn', x, lane, t}
      player: {
        x: 320,
        lane: 1,
        speedX: 250,
        speedY: 165,           // px/c перехода между полосами (в пикселях экрана)
        vx: 0, vy: 0,
        face: 1,
        runPhase: 0,
      },
    };
  }

  function spawnCop(s) {
    // спавним подальше от героя, чтобы не появлялись под носом
    let x = 0;
    for (let i = 0; i < 8; i++) {
      x = 120 + s.rng() * (s.w - 240);
      if (Math.abs(x - s.player.x) > 460) break;
    }
    const lane = Math.floor(s.rng() * s.lanes);
    const speed = 190 + s.rng() * 45;
    s.cops.push({
      x: x,
      lane: lane,
      dir: s.rng() < 0.5 ? -1 : 1,
      speed: speed,
      pause: s.rng() < 0.15 ? 0.3 + s.rng() * 0.4 : 0,
      laneCd: 0.5 + s.rng(),
      look: Math.floor(s.rng() * 3),   // 0 — без усов, 1 — тёмные, 2 — седые
      caught: false,
      phase: s.rng() * 6.28,
    });
    s.events.push({ type: 'spawn', x: x, lane: lane, t: s.time });
  }

  function step(s, dt, input) {
    if (s.mode !== 'play') return;

    s.time += dt;
    s.timeLeft -= dt;
    s.comboT = Math.max(0, s.comboT - dt);
    if (s.comboT <= 0 && s.combo > 0) s.combo = 0;

    // ── герой ───────────────────────────────────────────────────────
    const p = s.player;
    let ix = input ? input.x : 0;
    let iy = input ? input.y : 0;
    const il = Math.hypot(ix, iy);
    if (il > 1) { ix /= il; iy /= il; }

    p.vx = ix * p.speedX;
    p.vy = iy * p.speedY;
    p.x = Math.max(40, Math.min(s.w - 40, p.x + p.vx * dt));
    p.lane = Math.max(0, Math.min(s.lanes - 1, p.lane + (iy * p.speedY * dt) / 56));
    if (Math.abs(ix) > 0.1) p.face = ix > 0 ? 1 : -1;
    if (Math.hypot(ix, iy) > 0.1) p.runPhase += dt * 11 * Math.min(1, Math.hypot(ix, iy));
    else p.runPhase += dt * 2;

    // ── спавн ментов ────────────────────────────────────────────────
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      spawnCop(s);
      s.spawnTimer = Math.max(0.55, 1.4 - s.time * 0.012);
    }

    // ── менты: убегают от прокурора ─────────────────────────────────
    for (let i = s.cops.length - 1; i >= 0; i--) {
      const c = s.cops[i];
      if (c.pause > 0) {
        c.pause -= dt;
      } else {
        const dx = c.x - p.x;
        const dy = Math.abs(c.lane - p.lane);
        if (Math.abs(dx) < FLEE_R && dy < 1.6) {
          c.dir = dx >= 0 ? 1 : -1;
          c.speed = Math.min(255, c.speed + dt * 45);   // разгоняется, когда гонятся
        }

        // мент меняет полосу, если прокурор идёт по его полосе
        c.laneCd -= dt;
        if (c.laneCd <= 0 && Math.abs(dx) < 260 && dy < 0.5) {
          const other = [0, 1, 2].filter(function (l) { return l !== Math.round(c.lane); });
          const pick = Math.abs(other[0] - p.lane) >= Math.abs(other[1] - p.lane) ? other[0] : other[1];
          c.targetLane = pick;
          c.laneCd = 1.6 + s.rng();
        }
        if (c.targetLane !== undefined && Math.abs(c.targetLane - c.lane) > 0.05) {
          const step = 1.7 * dt;
          const delta = c.targetLane - c.lane;
          c.lane += Math.sign(delta) * Math.min(Math.abs(delta), step);
        }

        c.x += c.dir * c.speed * dt;
        // разворот у края улицы — уголок, тут его и ловят
        if (c.x < 40) { c.x = 40; c.dir = 1; }
        if (c.x > s.w - 40) { c.x = s.w - 40; c.dir = -1; }
        c.phase += dt * 12;
      }

      // поимка
      if (Math.abs(c.x - p.x) < CATCH_DX && Math.abs(c.lane - p.lane) < CATCH_DY) {
        s.cops.splice(i, 1);
        s.combo++;
        if (s.combo > s.maxCombo) s.maxCombo = s.combo;
        s.comboT = 2.5;
        const gain = 1 + Math.floor(s.combo / 4);
        s.score += gain;
        s.events.push({ type: 'catch', x: c.x, lane: c.lane, t: s.time, gain: gain, combo: s.combo });
      }
    }

    if (s.timeLeft <= 0) {
      s.timeLeft = 0;
      s.mode = 'over';
    }
  }

  // «Умный» бот для тестов: бежит к ближайшему менту, но подстраивается по полосе.
  function botInput(s) {
    const p = s.player;
    let best = null, bestD = 1e9;
    for (const c of s.cops) {
      const d = Math.abs(c.x - p.x) + Math.abs(c.lane - p.lane) * 120;
      if (d < bestD) { bestD = d; best = c; }
    }
    if (!best) return { x: 0, y: 0 };
    const dx = best.x - p.x;
    const dl = best.lane - p.lane;
    return {
      x: Math.abs(dx) < 8 ? 0 : Math.sign(dx),
      y: Math.abs(dl) < 0.12 ? 0 : Math.sign(dl),
    };
  }

  return {
    STREET_W: STREET_W,
    LANES: LANES,
    ROUND: ROUND,
    createSim: createSim,
    step: step,
    spawnCop: spawnCop,
    botInput: botInput,
  };
});
