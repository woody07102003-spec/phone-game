// tools/test_arena.js — тесты логики арены (без браузера): node tools/test_arena.js
const Core = require('../arena_core.js');

function ok(cond, msg) {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) process.exitCode = 1;
}

function lcg(seed) {
  let s = seed >>> 0;
  return function () {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function run(s, seconds, input, onLevel) {
  const dt = 1 / 60;
  let t = 0;
  while (t < seconds && s.mode !== 'dead') {
    if (s.mode === 'levelup') {
      if (onLevel) onLevel(s);
      else Core.applyUpgrade(s, 0);
    }
    Core.step(s, dt, input ? input(s) : null);
    t += dt;
  }
  return s;
}

// 1. базовое создание
{
  const s = Core.createSim({ rng: lcg(1) });
  ok(s.mode === 'play' && s.level === 1 && s.player.hp === 100, 'симуляция создана: mode=play, уровень 1, hp=100');
}

// 2. враги появляются, время идёт
{
  const s = Core.createSim({ rng: lcg(2) });
  run(s, 6, null);
  ok(s.enemies.length > 0 && s.time > 5.9, `за 6 c заспавнилось врагов: ${s.enemies.length}, время ${s.time.toFixed(1)}`);
}

// 3. автоатака убивает, с врага падает XP
{
  const s = Core.createSim({ rng: lcg(3) });
  s.spawnTimer = 999;                      // выключаем спавн
  const e = Core.spawnEnemy(s, 0, 0, 90);  // враг в 90 px от героя
  const hp0 = e.hp;
  run(s, 6, null);
  ok(s.kills >= 1 && s.enemies.length === 0, `треугольник (hp ${hp0.toFixed(0)}) убит автоатакой, убийств: ${s.kills}`);
  ok(s.xp > 0 || s.level > 1, `с врага упал опыт: xp=${s.xp.toFixed(0)}, уровень ${s.level}`);
}

// 4. больше углов → больше HP
{
  const s = Core.createSim({ rng: lcg(4) });
  const hps = [];
  for (let i = 0; i < 4; i++) hps.push(Core.spawnEnemy(s, i, 0, 300).maxHp);
  ok(hps[0] < hps[1] && hps[1] < hps[2] && hps[2] < hps[3], `HP растёт с числом углов: ${hps.map(Math.round).join(' < ')}`);
}

// 5. прокачка: уровень → 3 карточки → выбор меняет характеристики
{
  const s = Core.createSim({ rng: lcg(5) });
  s.xp = s.xpNext;                         // подкидываем опыт до порога
  Core.step(s, 1 / 60, null);
  ok(s.mode === 'levelup' && s.cards.length === 3, `при наборе XP — пауза и ${s.cards.length} карточки: ${s.cards.join(',')}`);
  const p = s.player;
  const before = { maxHp: p.maxHp, speed: p.speed, atk: p.atkInterval, dmg: p.dmg };
  const chosen = s.cards[0];
  Core.applyUpgrade(s, chosen);
  const changed = (chosen === 0 && p.maxHp > before.maxHp) ||
                  (chosen === 1 && p.speed > before.speed && p.atkInterval < before.atk) ||
                  (chosen === 2 && p.dmg > before.dmg);
  ok(changed && s.mode === 'play' && s.cards.length === 0, `выбор «${Core.UPGRADES[chosen].title}» применился и вернул игру`);
  ok(s.level === 2 && s.xpNext > 8, `уровень 2, следующий порог ${s.xpNext}`);
}

// 6. смерть: толпа врагов вокруг — hp кончается, mode=dead
{
  const s = Core.createSim({ rng: lcg(6) });
  s.spawnTimer = 999;
  for (let i = 0; i < 12; i++) {
    const e = Core.spawnEnemy(s, 3, (i / 12) * Math.PI * 2, 60);
    e.hp = 1e9;                            // чтобы не убили их
  }
  run(s, 40, null);
  ok(s.mode === 'dead' && s.player.hp <= 0, `смерть от контакта: mode=${s.mode}, время ${s.time.toFixed(1)} c`);
}

// 7. бот-кайт: убегает от ближайшего врага, качает уровни — проверка баланса
{
  const s = Core.createSim({ rng: lcg(7) });
  const input = function (sim) {
    const p = sim.player;
    let nx = 0, ny = 0;
    for (const e of sim.enemies) {
      const dx = p.x - e.x, dy = p.y - e.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < 160 * 160 && d2 > 1) {
        nx += dx / d2; ny += dy / d2;
      }
    }
    const l = Math.hypot(nx, ny);
    if (l < 1e-6) return { x: 0, y: 0 };
    // к центру арены, чтобы не прижали к стене
    nx -= p.x * 0.0004; ny -= p.y * 0.0004;
    const l2 = Math.hypot(nx, ny) || 1;
    return { x: nx / l2, y: ny / l2 };
  };
  let levels = 0;
  run(s, 90, input, function (sim) { levels++; Core.applyUpgrade(sim, sim.cards[0]); });
  ok(s.time > 20, `бот-кайт прожил ${s.time.toFixed(0)} c, уровень ${s.level}, убийств ${s.kills}, врагов на экране ${s.enemies.length}`);
  ok(s.level >= 2, `за 90 c бот взял ${s.level - 1} уровней (карточек: ${levels})`);
  ok(s.enemies.length <= 200, `врагов на экране не больше 200 (${s.enemies.length})`);
}

console.log('готово');
