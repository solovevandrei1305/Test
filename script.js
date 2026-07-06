const screens = {
  start: document.getElementById('step-start'),
  memorize: document.getElementById('step-memorize'),
  pick: document.getElementById('step-pick'),
  result: document.getElementById('step-result'),
};

const memorizeSwatch = document.getElementById('memorize-swatch');
const timerProgress = document.getElementById('timer-progress');
const timerText = document.getElementById('timer-text');
const canvas = document.getElementById('picker-canvas');
const ctx = canvas.getContext('2d');
const cursorPreview = document.getElementById('cursor-preview');
const resultOriginal = document.getElementById('result-original');
const resultPicked = document.getElementById('result-picked');
const accuracyValue = document.getElementById('accuracy-value');
const accuracyLabel = document.getElementById('accuracy-label');
const startBtn = document.getElementById('start-btn');
const retryBtn = document.getElementById('retry-btn');

const MEMORIZE_SECONDS = 10;
let targetColor = null; // {r,g,b}
let pickedColor = null; // {r,g,b}
let memorizeTimeout = null;
let tickInterval = null;

function showScreen(name) {
  Object.values(screens).forEach((s) => s.classList.remove('active'));
  screens[name].classList.add('active');
}

function sizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  drawPickerGradient();
}

function drawPickerGradient() {
  const w = canvas.width;
  const h = canvas.height;

  const hueGrad = ctx.createLinearGradient(0, 0, w, 0);
  const hueStops = 12;
  for (let i = 0; i <= hueStops; i++) {
    hueGrad.addColorStop(i / hueStops, `hsl(${(i * 360) / hueStops}, 100%, 50%)`);
  }
  ctx.fillStyle = hueGrad;
  ctx.fillRect(0, 0, w, h);

  const shadeGrad = ctx.createLinearGradient(0, 0, 0, h);
  shadeGrad.addColorStop(0, 'rgba(255,255,255,1)');
  shadeGrad.addColorStop(0.5, 'rgba(255,255,255,0)');
  shadeGrad.addColorStop(0.5, 'rgba(0,0,0,0)');
  shadeGrad.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = shadeGrad;
  ctx.fillRect(0, 0, w, h);
}

function getPixel(x, y) {
  const clampedX = Math.min(Math.max(Math.round(x), 0), canvas.width - 1);
  const clampedY = Math.min(Math.max(Math.round(y), 0), canvas.height - 1);
  const data = ctx.getImageData(clampedX, clampedY, 1, 1).data;
  return { r: data[0], g: data[1], b: data[2] };
}

function rgbToCss(c) {
  return `rgb(${c.r}, ${c.g}, ${c.b})`;
}

function pickRandomTargetColor() {
  const marginX = canvas.width * 0.05;
  const marginY = canvas.height * 0.08;
  const x = marginX + Math.random() * (canvas.width - marginX * 2);
  const y = marginY + Math.random() * (canvas.height - marginY * 2);
  return getPixel(x, y);
}

function startRound() {
  sizeCanvas();
  targetColor = pickRandomTargetColor();
  pickedColor = null;

  memorizeSwatch.style.background = rgbToCss(targetColor);
  showScreen('memorize');
  runMemorizeTimer();
}

function runMemorizeTimer() {
  let remaining = MEMORIZE_SECONDS;
  timerText.textContent = remaining;

  timerProgress.classList.remove('counting');
  timerProgress.style.strokeDashoffset = 0;
  // force reflow so the transition re-triggers on repeated rounds
  // eslint-disable-next-line no-unused-expressions
  timerProgress.getBoundingClientRect();
  timerProgress.classList.add('counting');
  timerProgress.style.strokeDashoffset = 282.74;

  clearInterval(tickInterval);
  tickInterval = setInterval(() => {
    remaining -= 1;
    timerText.textContent = Math.max(remaining, 0);
    if (remaining <= 0) {
      clearInterval(tickInterval);
    }
  }, 1000);

  clearTimeout(memorizeTimeout);
  memorizeTimeout = setTimeout(() => {
    clearInterval(tickInterval);
    beginPicking();
  }, MEMORIZE_SECONDS * 1000);
}

function beginPicking() {
  showScreen('pick');
}

// A single active pointer is tracked so extra touches during a drag
// (e.g. an accidental second finger) are ignored. Mouse events are
// always accepted since hover has no concept of "active" contact.
let activePointerId = null;

function updatePreview(e) {
  const isTouch = e.pointerType === 'touch' || e.pointerType === 'pen';
  const color = getPixel(e.clientX, e.clientY);

  // A finger covers the exact point it touches, so on touch input the
  // preview "loupe" is enlarged and lifted above the fingertip instead
  // of being centered under it, keeping the sampled color visible.
  const offsetY = isTouch ? -64 : 0;

  cursorPreview.classList.toggle('touch', isTouch);
  cursorPreview.style.background = rgbToCss(color);
  cursorPreview.style.left = `${e.clientX}px`;
  cursorPreview.style.top = `${Math.max(e.clientY + offsetY, 32)}px`;
  cursorPreview.classList.add('visible');
  return color;
}

function onPointerDown(e) {
  if (e.pointerType !== 'mouse') {
    if (activePointerId !== null) return;
    activePointerId = e.pointerId;
    canvas.setPointerCapture(e.pointerId);
  }
  updatePreview(e);
}

function onPointerMove(e) {
  if (e.pointerType !== 'mouse' && e.pointerId !== activePointerId) return;
  updatePreview(e);
}

function onPointerUp(e) {
  if (e.pointerType !== 'mouse' && e.pointerId !== activePointerId) return;
  pickedColor = updatePreview(e);
  cursorPreview.classList.remove('visible');
  activePointerId = null;
  showResult();
}

function onPointerCancel(e) {
  if (e.pointerId === activePointerId) {
    activePointerId = null;
    cursorPreview.classList.remove('visible');
  }
}

function colorDistance(a, b) {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function showResult() {
  const maxDistance = Math.sqrt(255 * 255 * 3);
  const distance = colorDistance(targetColor, pickedColor);
  const accuracy = Math.round(100 * (1 - distance / maxDistance));

  resultOriginal.style.background = rgbToCss(targetColor);
  resultPicked.style.background = rgbToCss(pickedColor);
  accuracyValue.textContent = `${accuracy}%`;
  accuracyLabel.textContent = accuracyMessage(accuracy);

  showScreen('result');
}

function accuracyMessage(accuracy) {
  if (accuracy >= 95) return 'Perfect match!';
  if (accuracy >= 85) return 'Great color memory';
  if (accuracy >= 70) return 'Pretty close guess';
  if (accuracy >= 50) return 'Fairly close';
  return 'Room to improve';
}

startBtn.addEventListener('click', startRound);
retryBtn.addEventListener('click', startRound);
canvas.addEventListener('pointerdown', onPointerDown);
canvas.addEventListener('pointermove', onPointerMove);
canvas.addEventListener('pointerup', onPointerUp);
canvas.addEventListener('pointercancel', onPointerCancel);
window.addEventListener('resize', sizeCanvas);

sizeCanvas();
