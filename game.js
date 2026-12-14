// phone-game — каркас: canvas во весь экран, DPR, цикл кадров, касания.
// Игровая логика добавляется сюда же (см. README: два варианта — арена и баскетбол).

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const hint = document.getElementById('hint');

const state = {
  w: 0, h: 0,        // размер в CSS-пикселях
  dpr: 1,
  pointer: null,     // {x, y} в CSS-пикселях или null
  trail: [],         // последние точки касания
  time: 0,
};

function resize() {
  state.dpr = Math.min(window.devicePixelRatio || 1, 3);
  state.w = window.innerWidth;
  state.h = window.innerHeight;
  canvas.width = Math.round(state.w * state.dpr);
  canvas.height = Math.round(state.h * state.dpr);
  ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
}

function onDown(e) {
  e.preventDefault();
  state.pointer = { x: e.clientX, y: e.clientY };
  state.trail.push({ x: e.clientX, y: e.clientY, t: state.time });
  hint.classList.add('off');
}

function onMove(e) {
  if (!state.pointer) return;
  e.preventDefault();
  state.pointer = { x: e.clientX, y: e.clientY };
  state.trail.push({ x: e.clientX, y: e.clientY, t: state.time });
}

function onUp(e) {
  e.preventDefault();
  state.pointer = null;
}

canvas.addEventListener('pointerdown', onDown, { passive: false });
canvas.addEventListener('pointermove', onMove, { passive: false });
canvas.addEventListener('pointerup', onUp, { passive: false });
canvas.addEventListener('pointercancel', onUp, { passive: false });
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);

function drawBackground() {
  const step = 44;
  ctx.fillStyle = '#0d0f14';
  ctx.fillRect(0, 0, state.w, state.h);
  ctx.strokeStyle = 'rgba(120, 140, 180, 0.09)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = (state.w % step) / 2; x < state.w; x += step) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, state.h);
  }
  for (let y = (state.h % step) / 2; y < state.h; y += step) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(state.w, y + 0.5);
  }
  ctx.stroke();
}

function drawTrail() {
  const life = 0.6;
  state.trail = state.trail.filter((p) => state.time - p.t < life);
  for (const p of state.trail) {
    const k = 1 - (state.time - p.t) / life;
    ctx.beginPath();
    ctx.fillStyle = `rgba(88, 166, 255, ${0.35 * k})`;
    ctx.arc(p.x, p.y, 14 * k + 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPointer() {
  if (!state.pointer) return;
  const { x, y } = state.pointer;
  ctx.beginPath();
  ctx.fillStyle = 'rgba(88, 166, 255, 0.18)';
  ctx.arc(x, y, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.fillStyle = '#58a6ff';
  ctx.arc(x, y, 18, 0, Math.PI * 2);
  ctx.fill();
}

function drawHud() {
  ctx.fillStyle = 'rgba(201, 209, 217, 0.55)';
  ctx.font = '600 12px -apple-system, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(`${Math.round(state.w)}×${Math.round(state.h)} · dpr ${state.dpr.toFixed(1)}`, state.w / 2, 14);
}

let last = 0;
function frame(now) {
  const dt = last ? Math.min((now - last) / 1000, 0.05) : 0;
  last = now;
  state.time += dt;

  drawBackground();
  drawTrail();
  drawPointer();
  drawHud();

  requestAnimationFrame(frame);
}

resize();
requestAnimationFrame(frame);
