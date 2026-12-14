// physics.js — чистая физика мяча, без DOM. Используется и в браузере, и в node-тестах.
// Все координаты в CSS-пикселях, ось Y вниз, гравитация положительная.

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Phys = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const C = {
    G: 1400,             // гравитация, px/с²
    R: 14,               // радиус мяча
    K: 10.0,             // скорость = длина свайпа × K
    MAX_DRAG: 300,       // максимальная длина свайпа, px
    MIN_DRAG: 30,        // меньше — выстрела нет
    MAX_SPEED: 2100,     // потолок скорости
    E_RIM: 0.70,         // упругость дужки
    E_BOARD: 0.72,       // упругость щита
    E_FLOOR: 0.50,       // упругость пола
    FLOOR_FRICTION: 0.90,
    WALL_E: 0.60,
    SUBSTEPS: 4,
    PEBBLE_WAIT: 0.9,    // пауза после остановки мяча, сек
    MAX_FLIGHT: 5.0,     // предохранитель от вечного полёта, сек
  };

  function makeWorld(w, h) {
    return {
      w: w,
      h: h,
      groundY: h - 84,
      rimW: 132,         // расстояние между центрами дужек
      rimR: 4,
      boardW: 8,
      boardH: 96,
      ballR: C.R,
    };
  }

  // Вектор выстрела из свайпа: свайп задаёт направление и силу броска.
  // vec = {x: dx, y: dy} — куда провёл палец (ось Y вниз, вверх = отрицательный y).
  function launchVelocity(vec) {
    const len = Math.hypot(vec.x, vec.y);
    if (len < C.MIN_DRAG) return null;
    const l = Math.min(len, C.MAX_DRAG);
    let speed = l * C.K;
    if (speed > C.MAX_SPEED) speed = C.MAX_SPEED;
    const ux = vec.x / len, uy = vec.y / len;
    return { vx: ux * speed, vy: uy * speed };
  }

  // Предпросмотр траектории (без столкновений) — точки для прицела.
  function previewPoints(ball, v, steps, dt) {
    steps = steps || 14;
    dt = dt || 0.06;
    const pts = [];
    let x = ball.x, y = ball.y, vx = v.vx, vy = v.vy;
    for (let i = 0; i < steps; i++) {
      for (let k = 0; k < 4; k++) {
        vy += C.G * (dt / 4);
        x += vx * (dt / 4);
        y += vy * (dt / 4);
      }
      pts.push({ x: x, y: y });
    }
    return pts;
  }

  function boardRect(world, hoop) {
    return {
      x: hoop.x + world.rimW / 2 + 10,
      y: hoop.y - world.boardH,
      w: world.boardW,
      h: world.boardH + 14,
    };
  }

  // Один шаг физики. ball мутируется; ev получает флаги (rim/board/floor/scored).
  function step(ball, dt, world, hoop, ev) {
    const n = C.SUBSTEPS;
    const h = dt / n;
    const b = boardRect(world, hoop);

    for (let i = 0; i < n; i++) {
      const prevY = ball.y;

      ball.vy += C.G * h;
      ball.x += ball.vx * h;
      ball.y += ball.vy * h;

      // Щит (справа от кольца)
      if (ball.x + ball.r > b.x && ball.x - ball.r < b.x + b.w &&
          ball.y + ball.r > b.y && ball.y - ball.r < b.y + b.h) {
        if (ball.vx > 0) { ball.x = b.x - ball.r; ball.vx = -ball.vx * C.E_BOARD; }
        else { ball.x = b.x + b.w + ball.r; ball.vx = -ball.vx * C.E_BOARD; }
        if (ev) ev.board = true;
      }

      // Дужки кольца (два кружка)
      for (let s = -1; s <= 1; s += 2) {
        const px = hoop.x + s * world.rimW / 2;
        const py = hoop.y;
        const dx = ball.x - px, dy = ball.y - py;
        const d = Math.hypot(dx, dy) || 1;
        const minD = ball.r + world.rimR;
        if (d < minD) {
          const nx = dx / d, ny = dy / d;
          ball.x = px + nx * minD;
          ball.y = py + ny * minD;
          const vn = ball.vx * nx + ball.vy * ny;
          if (vn < 0) {
            ball.vx -= (1 + C.E_RIM) * vn * nx;
            ball.vy -= (1 + C.E_RIM) * vn * ny;
          }
          if (ev) ev.rim = true;
        }
      }

      // Пол
      if (ball.y + ball.r > world.groundY) {
        ball.y = world.groundY - ball.r;
        if (ball.vy > 0) ball.vy = -ball.vy * C.E_FLOOR;
        ball.vx *= C.FLOOR_FRICTION;
        if (ev) ev.floor = true;
      }

      // Стены
      if (ball.x - ball.r < 0) { ball.x = ball.r; ball.vx = -ball.vx * C.WALL_E; }
      if (ball.x + ball.r > world.w) { ball.x = world.w - ball.r; ball.vx = -ball.vx * C.WALL_E; }

      // Гол: центр мяча пересёк плоскость кольца сверху вниз внутри проёма
      if (ev && !ev.scored && prevY <= hoop.y && ball.y > hoop.y && ball.vy > 0 &&
          Math.abs(ball.x - hoop.x) < world.rimW / 2 - 2) {
        ev.scored = true;
      }
    }
  }

  return {
    C: C,
    makeWorld: makeWorld,
    launchVelocity: launchVelocity,
    previewPoints: previewPoints,
    boardRect: boardRect,
    step: step,
  };
});
