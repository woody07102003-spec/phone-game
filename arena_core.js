// arena_core.js — чистая логика арены (survivor-lite), без DOM и canvas.
// Работает и в браузере (window.ArenaCore), и в node (require) для тестов.

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ArenaCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const HALF = 900;            // арена: квадрат [-HALF..HALF] по обеим осям
  const MAGNET = 105;          // радиус притяжения XP-сфер
  const SHOOT_RANGE = 175;     // радиус автоатаки: чтобы враг успевал войти в кадр
  const BULLET_SPEED = 620;

  // Враги: больше углов — больше HP и урона, но медленнее.
  const TYPES = [
    { corners: 3, hp: 14,  r: 13, speed: 86, dmg: 8,  xp: 2,  color: '#58a6ff' },
    { corners: 4, hp: 34,  r: 16, speed: 72, dmg: 12, xp: 4,  color: '#3fb950' },
    { corners: 5, hp: 62,  r: 19, speed: 60, dmg: 16, xp: 8,  color: '#d29922' },
    { corners: 6, hp: 105, r: 22, speed: 52, dmg: 22, xp: 14, color: '#f85149' },
  ];

  const UPGRADES = [
    {
      id: 'str', title: 'СИЛА', tag: '+HP',
      text: '+25 к максимальному запасу здоровья',
      apply: function (s) {
        s.player.maxHp += 25;
        s.player.hp = Math.min(s.player.maxHp, s.player.hp + 25);
      },
    },
    {
      id: 'agi', title: 'ЛОВКОСТЬ', tag: '+СКОРОСТЬ',
      text: '+15% к скорости бега и +12% к скорости атаки',
      apply: function (s) {
        s.player.speed *= 1.15;
        s.player.atkInterval *= 0.88;
      },
    },
    {
      id: 'dmg', title: 'УРОН', tag: '+УРОН',
      text: '+25% к урону выстрела',
      apply: function (s) {
        s.player.dmg *= 1.25;
      },
    },
  ];

  function xpForLevel(level) {
    return 10 + (level - 1) * 8;
  }

  function createSim(opts) {
    opts = opts || {};
    return {
      half: HALF,
      rng: opts.rng || Math.random,
      time: 0,
      kills: 0,
      spawnTimer: 0.8,
      mode: 'play',                 // play | levelup | dead
      level: 1,
      xp: 0,
      xpNext: xpForLevel(1),
      player: {
        x: 0, y: 0, r: 15,
        hp: 100, maxHp: 100,
        speed: 190,
        atkInterval: 0.6,
        atkCd: 0.3,
        dmg: 12,
        invuln: 0,
        dirX: 1, dirY: 0,
      },
      enemies: [],
      bullets: [],
      orbs: [],
      particles: [],
      cards: [],
    };
  }

  function clampArena(s, x, y, r) {
    const lim = s.half - r;
    return {
      x: Math.max(-lim, Math.min(lim, x)),
      y: Math.max(-lim, Math.min(lim, y)),
    };
  }

  function spawnEnemy(s, typeIndex, angle, radius) {
    const type = TYPES[typeIndex];
    const a = angle !== undefined ? angle : s.rng() * Math.PI * 2;
    const dist = radius !== undefined ? radius : 430 + s.rng() * 120;
    const hpScale = 1 + s.time / 240;
    const pos = clampArena(s, s.player.x + Math.cos(a) * dist, s.player.y + Math.sin(a) * dist, type.r);
    const e = {
      type: typeIndex,
      corners: type.corners,
      color: type.color,
      x: pos.x, y: pos.y,
      r: type.r,
      hp: type.hp * hpScale,
      maxHp: type.hp * hpScale,
      speed: type.speed,
      dmg: type.dmg,
      xp: type.xp,
      hitCd: 0,
      flash: 0,
      rot: s.rng() * Math.PI * 2,
    };
    s.enemies.push(e);
    return e;
  }

  function pickTypeIndex(s) {
    const t = s.time;
    const w = [1, 0, 0, 0];
    if (t > 15) w[1] = Math.min(0.75, (t - 15) / 45);
    if (t > 40) w[2] = Math.min(0.55, (t - 40) / 70);
    if (t > 70) w[3] = Math.min(0.40, (t - 70) / 90);
    const total = w[0] + w[1] + w[2] + w[3];
    let r = s.rng() * total;
    for (let i = 0; i < w.length; i++) {
      r -= w[i];
      if (r <= 0) return i;
    }
    return 0;
  }

  function spawnInterval(time) {
    return Math.max(0.45, 1.05 - time * 0.004);
  }

  function spawnOrbs(s, e) {
    const n = e.xp >= 4 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const a = s.rng() * Math.PI * 2;
      s.orbs.push({
        x: e.x, y: e.y,
        vx: Math.cos(a) * 60,
        vy: Math.sin(a) * 60,
        xp: e.xp / n,
        life: 20,
      });
    }
  }

  function burst(s, x, y, color, n) {
    for (let i = 0; i < (n || 6); i++) {
      const a = s.rng() * Math.PI * 2;
      const sp = 80 + s.rng() * 160;
      s.particles.push({
        x: x, y: y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.35 + s.rng() * 0.2,
        maxLife: 0.55,
        color: color,
      });
    }
  }

  function nearestEnemy(s, maxDist) {
    let best = null, bestD = maxDist * maxDist;
    for (let i = 0; i < s.enemies.length; i++) {
      const e = s.enemies[i];
      const dx = e.x - s.player.x, dy = e.y - s.player.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  function applyUpgrade(s, index) {
    const up = UPGRADES[index];
    if (!up || s.mode !== 'levelup') return false;
    up.apply(s);
    s.cards = [];
    s.mode = 'play';
    return true;
  }

  function rollCards(s) {
    // три разные карточки; пока модификаций ровно три — выпадают все
    const deck = UPGRADES.map(function (_, i) { return i; });
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(s.rng() * (i + 1));
      const tmp = deck[i]; deck[i] = deck[j]; deck[j] = tmp;
    }
    s.cards = deck.slice(0, 3);
  }

  // Главный шаг симуляции. input = {x, y} — направление джойстика (|v| <= 1).
  function step(s, dt, input) {
    if (s.mode !== 'play') return;

    const p = s.player;
    s.time += dt;
    p.invuln = Math.max(0, p.invuln - dt);

    // ── движение героя ──────────────────────────────────────────────
    let ix = input ? input.x : 0;
    let iy = input ? input.y : 0;
    const il = Math.hypot(ix, iy);
    if (il > 1) { ix /= il; iy /= il; }
    if (il > 0.05) { p.dirX = ix / il; p.dirY = iy / il; }
    const np = clampArena(s, p.x + ix * p.speed * dt, p.y + iy * p.speed * dt, p.r);
    p.x = np.x; p.y = np.y;

    // ── спавн врагов ────────────────────────────────────────────────
    s.spawnTimer -= dt;
    if (s.spawnTimer <= 0) {
      spawnEnemy(s, pickTypeIndex(s));
      if (s.time > 25 && s.rng() < Math.min(0.45, (s.time - 25) / 170)) {
        spawnEnemy(s, pickTypeIndex(s));
      }
      s.spawnTimer = spawnInterval(s.time);
    }

    // ── враги: идут к герою, бьют при контакте ──────────────────────
    for (let i = 0; i < s.enemies.length; i++) {
      const e = s.enemies[i];
      e.flash = Math.max(0, e.flash - dt);
      e.hitCd = Math.max(0, e.hitCd - dt);
      e.rot += dt * 0.6;

      const dx = p.x - e.x, dy = p.y - e.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (dist > e.r + p.r - 2) {
        e.x += (dx / dist) * e.speed * dt;
        e.y += (dy / dist) * e.speed * dt;
      }

      if (dist < e.r + p.r && e.hitCd <= 0 && p.invuln <= 0) {
        p.hp -= e.dmg;
        p.invuln = 0.25;
        e.hitCd = 0.9;
        // отбрасываем врага от героя, чтобы не слипался
        const push = e.r + p.r + 6;
        e.x -= (dx / dist) * push * 0.5;
        e.y -= (dy / dist) * push * 0.5;
        burst(s, p.x - (dx / dist) * p.r, p.y - (dy / dist) * p.r, '#f85149', 4);
      }
    }

    // расталкивание врагов, чтобы не сливались в кучу
    for (let i = 0; i < s.enemies.length; i++) {
      const a = s.enemies[i];
      for (let j = i + 1; j < s.enemies.length; j++) {
        const b = s.enemies[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minD = a.r + b.r;
        if (d > 0 && d < minD) {
          const push = (minD - d) * 0.5;
          a.x -= (dx / d) * push; a.y -= (dy / d) * push;
          b.x += (dx / d) * push; b.y += (dy / d) * push;
        }
      }
    }

    // ── автоатака ───────────────────────────────────────────────────
    p.atkCd -= dt;
    if (p.atkCd <= 0) {
      const target = nearestEnemy(s, SHOOT_RANGE);
      if (target) {
        const dx = target.x - p.x, dy = target.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        s.bullets.push({
          x: p.x + (dx / d) * (p.r + 4),
          y: p.y + (dy / d) * (p.r + 4),
          vx: (dx / d) * BULLET_SPEED,
          vy: (dy / d) * BULLET_SPEED,
          r: 5,
          dmg: p.dmg,
          life: SHOOT_RANGE / BULLET_SPEED + 0.05,
        });
        p.atkCd = p.atkInterval;
      } else {
        p.atkCd = 0.08;                 // врагов рядом нет — проверим чуть позже
      }
    }

    // ── пули ────────────────────────────────────────────────────────
    for (let i = s.bullets.length - 1; i >= 0; i--) {
      const b = s.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      let dead = b.life <= 0;
      if (!dead) {
        for (let j = 0; j < s.enemies.length; j++) {
          const e = s.enemies[j];
          const dx = e.x - b.x, dy = e.y - b.y;
          if (dx * dx + dy * dy < (e.r + b.r) * (e.r + b.r)) {
            e.hp -= b.dmg;
            e.flash = 0.12;
            burst(s, b.x, b.y, e.color, 3);
            dead = true;
            break;
          }
        }
      }
      if (dead) s.bullets.splice(i, 1);
    }

    // ── мёртвые враги → XP ──────────────────────────────────────────
    for (let i = s.enemies.length - 1; i >= 0; i--) {
      const e = s.enemies[i];
      if (e.hp <= 0) {
        s.kills++;
        spawnOrbs(s, e);
        burst(s, e.x, e.y, e.color, 8);
        s.enemies.splice(i, 1);
      }
    }

    // ── XP-сферы: притягиваются в радиусе, собираются при касании ───
    for (let i = s.orbs.length - 1; i >= 0; i--) {
      const o = s.orbs[i];
      o.life -= dt;
      const dx = p.x - o.x, dy = p.y - o.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < MAGNET) {
        const pull = 260 + (MAGNET - d) * 3;
        o.vx += (dx / d) * pull * dt * 3;
        o.vy += (dy / d) * pull * dt * 3;
      }
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.vx *= 0.94;
      o.vy *= 0.94;
      if (d < p.r + 6) {
        s.xp += o.xp;
        burst(s, o.x, o.y, '#58a6ff', 3);
        s.orbs.splice(i, 1);
      } else if (o.life <= 0) {
        s.orbs.splice(i, 1);
      }
    }

    // ── частицы ─────────────────────────────────────────────────────
    for (let i = s.particles.length - 1; i >= 0; i--) {
      const q = s.particles[i];
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vx *= 0.92;
      q.vy *= 0.92;
      q.life -= dt;
      if (q.life <= 0) s.particles.splice(i, 1);
    }

    // ── смерть / уровень ────────────────────────────────────────────
    if (p.hp <= 0) {
      p.hp = 0;
      s.mode = 'dead';
      return;
    }
    if (s.xp >= s.xpNext) {
      s.xp -= s.xpNext;
      s.level++;
      s.xpNext = xpForLevel(s.level);
      rollCards(s);
      s.mode = 'levelup';
    }
  }

  return {
    HALF: HALF,
    TYPES: TYPES,
    UPGRADES: UPGRADES,
    createSim: createSim,
    step: step,
    spawnEnemy: spawnEnemy,
    applyUpgrade: applyUpgrade,
    xpForLevel: xpForLevel,
  };
});
