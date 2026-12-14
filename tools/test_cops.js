// tools/test_cops.js — тесты логики «Прокурор Бажен»: node tools/test_cops.js
const Core = require('../cops_core.js');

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

function run(s, seconds, input) {
  const dt = 1 / 60;
  let t = 0;
  while (t < seconds && s.mode === 'play') {
    Core.step(s, dt, input ? input(s) : null);
    t += dt;
  }
  return s;
}

// 1. создание
{
  const s = Core.createSim({ rng: lcg(1) });
  ok(s.mode === 'play' && s.timeLeft === 60 && s.score === 0 && s.cops.length === 0, 'старт: play, 60 c, 0 очков, ментов нет');
}

// 2. менты спавнятся, герой бегает
{
  const s = Core.createSim({ rng: lcg(2) });
  const x0 = s.player.x;
  run(s, 4, function () { return { x: 1, y: 0 }; });
  ok(s.cops.length >= 2, `за 4 c заспавнилось ментов: ${s.cops.length}`);
  ok(s.player.x > x0 + 100, `герой убежал вправо: ${x0.toFixed(0)} → ${s.player.x.toFixed(0)}`);
}

// 3. менты убегают от героя
{
  const s = Core.createSim({ rng: lcg(3) });
  s.spawnTimer = 999;
  Core.spawnCop(s);
  const c = s.cops[0];
  c.x = s.player.x + 120; c.lane = s.player.lane; c.dir = -1; c.pause = 0; c.speed = 200;
  const d0 = Math.abs(c.x - s.player.x);
  run(s, 1.5, null);
  const d1 = Math.abs(c.x - s.player.x);
  ok(d1 > d0 + 100, `мент убежал от героя: ${d0.toFixed(0)} → ${d1.toFixed(0)} px`);
}

// 4. поимка даёт очки и серию
{
  const s = Core.createSim({ rng: lcg(4) });
  s.spawnTimer = 999;
  Core.spawnCop(s);
  const c = s.cops[0];
  c.x = s.player.x + 20; c.lane = s.player.lane; c.pause = 1; c.speed = 100;
  run(s, 0.5, null);
  ok(s.cops.length === 0 && s.score >= 1 && s.combo === 1, `мент пойман: очки ${s.score}, серия ${s.combo}`);
  ok(s.events.some(function (e) { return e.type === 'catch'; }), 'событие поимки записано');
}

// 5. серия растёт за быстрые поимки и сгорает по таймеру
{
  const s = Core.createSim({ rng: lcg(5) });
  s.spawnTimer = 999;
  for (let i = 0; i < 3; i++) {
    Core.spawnCop(s);
    const c = s.cops[s.cops.length - 1];
    c.x = s.player.x + 10; c.lane = s.player.lane; c.pause = 5; c.speed = 50;
    run(s, 0.2, null);
  }
  ok(s.combo === 3, `три поимки подряд → серия ${s.combo}`);
  const scoreAfter = s.score;
  run(s, 3.2, null);                        // ждём, пока серия сгорит
  ok(s.combo === 0, 'серия сгорела через 2.5 c');
  Core.spawnCop(s);
  const c = s.cops[s.cops.length - 1];
  c.x = s.player.x + 10; c.lane = s.player.lane; c.pause = 5; c.speed = 50;
  run(s, 0.2, null);
  ok(s.score === scoreAfter + 1, `после сброса серии поимка снова даёт +1 (итог ${s.score})`);
}

// 6. раунд заканчивается ровно через 60 c
{
  const s = Core.createSim({ rng: lcg(6) });
  run(s, 65, Core.botInput);
  ok(s.mode === 'over' && s.timeLeft === 0 && Math.abs(s.time - 60) < 0.05, `раунд окончен на ${s.time.toFixed(2)} c`);
}

// 7. бот-преследователь: проверка баланса
{
  const res = [];
  for (const seed of [1, 2, 3, 4]) {
    const s = Core.createSim({ rng: lcg(seed) });
    run(s, 60, Core.botInput);
    res.push({ score: s.score, combo: s.maxCombo });
  }
  const avg = res.reduce(function (a, r) { return a + r.score; }, 0) / res.length;
  ok(avg >= 25 && avg <= 160, `бот за 60 c набирает в среднем ${avg.toFixed(0)} очков (по сидам: ${res.map(function (r) { return r.score; }).join(', ')})`);
  ok(res.every(function (r) { return r.score > 0 && r.combo >= 3; }), 'серии набираются во всех прогонах');
}

console.log('готово');
