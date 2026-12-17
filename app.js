'use strict';

const canvas = document.getElementById('view');
const video = document.getElementById('video');
const statusEl = document.getElementById('status');
const portal = new StrawPortal(canvas);

let source = null;          // текущий источник: картинка или видео
let stream = null;
let tiltX = 0, tiltY = 0, targetTiltX = 0, targetTiltY = 0;

const $ = (id) => document.getElementById(id);
const controls = {
  strawSize: $('strawSize'), portalSize: $('portalSize'),
  wall: $('wall'), dim: $('dim'),
  fullFrame: $('fullFrame'), tilt: $('tilt'), mirror: $('mirror'),
};

function options() {
  return {
    straw: +controls.strawSize.value,
    portal: +controls.portalSize.value / 100,
    wall: +controls.wall.value / 100,
    dim: +controls.dim.value / 100,
    fullFrame: controls.fullFrame.checked,
    tiltX: controls.tilt.checked ? tiltX : 0,
    tiltY: controls.tilt.checked ? tiltY : 0,
    mirror: source === video && controls.mirror.checked,
  };
}

function syncLabels() {
  $('strawSizeVal').textContent = controls.strawSize.value + ' px';
  $('portalSizeVal').textContent = controls.portalSize.value + '%';
  $('wallVal').textContent = controls.wall.value + '%';
  $('dimVal').textContent = controls.dim.value + '%';
}
Object.values(controls).forEach((el) => el.addEventListener('input', syncLabels));
syncLabels();

function setStatus(text) { statusEl.textContent = text; }

// Демо-сцена рисуется кодом: проекту не нужны бинарные картинки.
function loadDemo(label) {
  const c = document.createElement('canvas');
  c.width = 1280; c.height = 800;
  const g = c.getContext('2d');
  const sky = g.createLinearGradient(0, 0, 0, 800);
  sky.addColorStop(0, '#2b3a67'); sky.addColorStop(0.45, '#c65d3b');
  sky.addColorStop(0.72, '#f2a541'); sky.addColorStop(1, '#3a2a33');
  g.fillStyle = sky; g.fillRect(0, 0, 1280, 800);
  g.fillStyle = '#ffd98a';
  g.beginPath(); g.arc(640, 470, 120, 0, Math.PI * 2); g.fill();
  let seed = 42;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let x = -20; x < 1280;) {
    const w = 70 + rnd() * 110, h = 220 + rnd() * 330;
    g.fillStyle = ['#241d2e', '#2e2135', '#1d2733', '#33231f'][Math.floor(rnd() * 4)];
    g.fillRect(x, 800 - h, w, h);
    for (let wy = 800 - h + 18; wy < 770; wy += 26) {
      for (let wx = x + 10; wx < x + w - 12; wx += 22) {
        if (rnd() > 0.45) {
          g.fillStyle = rnd() > 0.3 ? '#ffca7a' : '#9fd8e8';
          g.fillRect(wx, wy, 10, 14);
        }
      }
    }
    x += w + 6;
  }
  g.fillStyle = '#17121c'; g.fillRect(0, 740, 1280, 60);
  source = c;
  setStatus(label || 'Демо-сцена. Включи камеру или загрузи своё фото.');
}


function loadImage(src, label) {
  const img = new Image();
  img.onload = () => { source = img; setStatus(label); };
  img.onerror = () => setStatus('Не удалось загрузить изображение.');
  img.src = src;
}

$('demoBtn').addEventListener('click', () => loadDemo());

$('fileInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (file) loadImage(URL.createObjectURL(file), 'Фото: ' + file.name);
});

canvas.addEventListener('dragover', (e) => e.preventDefault());
canvas.addEventListener('drop', (e) => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (file && file.type.startsWith('image/')) {
    loadImage(URL.createObjectURL(file), 'Фото: ' + file.name);
  }
});

$('cameraBtn').addEventListener('click', async () => {
  if (stream) { // выключить
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
    $('cameraBtn').textContent = '📷 Включить камеру';
    loadDemo('Камера выключена, снова демо-сцена.');
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 800 } },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    source = video;
    $('cameraBtn').textContent = '⏹ Выключить камеру';
    setStatus('Камера включена. Двигай мышь или наклоняй телефон.');
    requestOrientation();
  } catch (err) {
    setStatus('Камера недоступна: ' + err.message +
      ' (нужен https или localhost и разрешение браузера).');
  }
});

$('saveBtn').addEventListener('click', () => {
  const a = document.createElement('a');
  a.download = 'straw-portal.png';
  a.href = canvas.toDataURL('image/png');
  a.click();
});

// Наклон: мышь на десктопе, гироскоп на телефоне.
window.addEventListener('pointermove', (e) => {
  targetTiltX = (e.clientX / window.innerWidth) * 2 - 1;
  targetTiltY = (e.clientY / window.innerHeight) * 2 - 1;
});

function requestOrientation() {
  if (typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function') {
    DeviceOrientationEvent.requestPermission().catch(() => {});
  }
}
window.addEventListener('deviceorientation', (e) => {
  if (e.gamma == null || e.beta == null) return;
  targetTiltX = Math.max(-1, Math.min(1, e.gamma / 35));
  targetTiltY = Math.max(-1, Math.min(1, (e.beta - 45) / 35));
});

function frame() {
  // Плавное следование за наклоном.
  tiltX += (targetTiltX - tiltX) * 0.08;
  tiltY += (targetTiltY - tiltY) * 0.08;
  if (source) portal.render(source, options());
  requestAnimationFrame(frame);
}

loadDemo();
frame();
