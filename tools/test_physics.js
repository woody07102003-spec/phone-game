// tools/test_physics.js — проверка физики без браузера: node tools/test_physics.js
// API: Phys.launchVelocity({x: dx, y: dy}) — свайп задаёт направление и силу броска (ось Y вниз).

const Phys = require('../physics.js');
const C = Phys.C;

function ok(cond, msg) {
  console.log((cond ? 'PASS ' : 'FAIL ') + msg);
  if (!cond) process.exitCode = 1;
}

function freshBall(world) {
  return { x: Math.round(world.w * 0.24), y: world.groundY - C.R, vx: 0, vy: 0, r: C.R };
}

function sim(ball, v, world, hoop, maxT = 5) {
  ball.vx = v.vx; ball.vy = v.vy;
  const ev = { rim: false, board: false, floor: false, scored: false };
  let t = 0;
  const dt = 1 / 60;
  while (t < maxT) {
    Phys.step(ball, dt, world, hoop, ev);
    t += dt;
    if (ev.scored) return { scored: true, t, ev };
  }
  return { scored: false, t, ev };
}

const W = 390, H = 844;
const world = Phys.makeWorld(W, H);

ok(world.groundY === H - 84, `пол на y=${world.groundY}, кольцо ${world.rimW}px`);

// 1. свайп → скорость
const up = Phys.launchVelocity({ x: 40, y: -100 });
ok(up && up.vx > 0 && up.vy < 0, `свайп вверх-вправо → бросок вверх-вправо (${up.vx.toFixed(0)}, ${up.vy.toFixed(0)})`);
ok(Phys.launchVelocity({ x: 10, y: -5 }) === null, 'короткий свайп (<30px) → null');
const big = Phys.launchVelocity({ x: 0, y: -1000 });
const cap = Math.min(C.MAX_DRAG * C.K, C.MAX_SPEED);
ok(Math.abs(big.vy) === cap, `длинный свайп обрезан до предела скорости (|v|=${Math.abs(big.vy).toFixed(0)})`);

// 2. играбельность: насколько легко попасть при «человеческом» свайпе
//    считаем долю попаданий по сетке: длина 120..300 (шаг 30), угол 40..85 (шаг 5),
//    кольцо в трёх положениях по X и двух по Y.
let wins = 0, tot = 0;
const byLen = {};
for (let len = 120; len <= 300; len += 30) {
  for (const hx of [0.58, 0.67, 0.76]) {
    for (const hf of [0.40, 0.48]) {
      const hoop = { x: Math.round(W * hx), y: Math.round(H * hf) };
      for (let deg = 40; deg <= 85; deg += 5) {
        const a = (deg * Math.PI) / 180;
        const v = Phys.launchVelocity({ x: Math.cos(a) * len, y: -Math.sin(a) * len });
        tot++;
        const b = freshBall(world);
        const r = sim(b, v, world, hoop, 3);
        if (r.scored) { wins++; byLen[len] = (byLen[len] || 0) + 1; }
      }
    }
  }
}
const pct = (100 * wins / tot).toFixed(0);
ok(wins / tot > 0.2, `сетка «человеческих» свайпов: ${wins}/${tot} попаданий (${pct}%) по длинам: ${JSON.stringify(byLen)}`);

// 3. прицельный бросок из-под кольца засчитывается
{
  const hoop = { x: Math.round(W * 0.67), y: Math.round(H * 0.44) };
  let found = null;
  for (let len = 120; len <= 300 && !found; len += 10) {
    for (let deg = 40; deg <= 85; deg += 1) {
      const a = (deg * Math.PI) / 180;
      const v = Phys.launchVelocity({ x: Math.cos(a) * len, y: -Math.sin(a) * len });
      const b = freshBall(world);
      const r = sim(b, v, world, hoop, 3);
      if (r.scored) { found = { len, deg, t: r.t, rim: r.ev.rim, board: r.ev.board }; break; }
    }
  }
  ok(found !== null, found ? `найден рабочий бросок: длина ${found.len}px, угол ${found.deg}°, гол за ${found.t.toFixed(2)} c (дужка=${found.rim}, щит=${found.board})` : 'рабочий бросок не найден');
}

// 4. бросок в сторону от кольца — не гол
{
  const hoop = { x: Math.round(W * 0.67), y: Math.round(H * 0.44) };
  const b = freshBall(world);
  const v = Phys.launchVelocity({ x: -100, y: -150 });
  const r = sim(b, v, world, hoop, 3);
  ok(!r.scored, 'бросок влево — мимо');
}

// 5. мяч останавливается
{
  const hoop = { x: Math.round(W * 0.67), y: Math.round(H * 0.44) };
  const b = freshBall(world);
  b.vx = 600; b.vy = -900;                      // явно назначенный полёт
  let t = 0, stopped = false;
  const dt = 1 / 60;
  const ev = { rim: false, board: false, floor: false, scored: false };
  while (t < 6) {
    Phys.step(b, dt, world, hoop, ev);
    t += dt;
    if (Math.hypot(b.vx, b.vy) < 40 && b.y + b.r >= world.groundY - 0.5) { stopped = true; break; }
  }
  ok(stopped, `мяч остановился за ${t.toFixed(1)} c`);
}

console.log('готово');
