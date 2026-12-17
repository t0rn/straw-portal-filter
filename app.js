'use strict';

const canvas = document.getElementById('view');
const video = document.getElementById('video');
const statusEl = document.getElementById('status');
const portal = new StrawPortal(canvas);

let source = null;          // current source: image, canvas or video
let stream = null;
let tiltX = 0, tiltY = 0, targetTiltX = 0, targetTiltY = 0;

const $ = (id) => document.getElementById(id);
const controls = {
  strawSize: $('strawSize'), portalSize: $('portalSize'),
  wall: $('wall'), dim: $('dim'), depth: $('depth'),
  fullFrame: $('fullFrame'), tilt: $('tilt'), mirror: $('mirror'),
};

function options() {
  return {
    straw: +controls.strawSize.value,
    portal: +controls.portalSize.value / 100,
    wall: +controls.wall.value / 100,
    dim: +controls.dim.value / 100,
    depth: +controls.depth.value / 100,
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
  $('depthVal').textContent = controls.depth.value + '%';
}
Object.values(controls).forEach((el) => el.addEventListener('input', syncLabels));
syncLabels();

function setStatus(text) { statusEl.textContent = text; }

/**
 * Size the canvas to the source's own proportions, so photos and video
 * are never cropped or stretched. Large sources are scaled down
 * proportionally (aspect kept) to stay fast and keep downloads sane.
 */
function fitCanvasToSource(sw, sh) {
  const MAX = 1600;
  const scale = Math.min(1, MAX / Math.max(sw, sh));
  canvas.width = Math.max(2, Math.round(sw * scale));
  canvas.height = Math.max(2, Math.round(sh * scale));
}

function setSource(src, label) {
  const sw = src.videoWidth || src.naturalWidth || src.width;
  const sh = src.videoHeight || src.naturalHeight || src.height;
  if (sw && sh) fitCanvasToSource(sw, sh);
  source = src;
  if (label) setStatus(label + ' (' + canvas.width + '×' + canvas.height + ')');
}

// The demo scene is drawn in code, so the project needs no image assets.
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
  setSource(c, label || 'Demo scene. Turn on the camera or load your own photo.');
}

function loadImage(src, label) {
  const img = new Image();
  img.onload = () => setSource(img, label);
  img.onerror = () => setStatus('Could not load that image.');
  img.src = src;
}

$('demoBtn').addEventListener('click', () => loadDemo());

$('fileInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (file) loadImage(URL.createObjectURL(file), 'Photo: ' + file.name);
});

canvas.addEventListener('dragover', (e) => e.preventDefault());
canvas.addEventListener('drop', (e) => {
  e.preventDefault();
  const file = e.dataTransfer.files[0];
  if (file && file.type.startsWith('image/')) {
    loadImage(URL.createObjectURL(file), 'Photo: ' + file.name);
  }
});

$('cameraBtn').addEventListener('click', async () => {
  if (stream) { // turn off
    stream.getTracks().forEach((t) => t.stop());
    stream = null;
    $('cameraBtn').textContent = '📷 Turn camera on';
    loadDemo('Camera off, back to the demo scene.');
    return;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    setSource(video, 'Camera on. Move the mouse or tilt your phone.');
    $('cameraBtn').textContent = '⏹ Turn camera off';
    requestOrientation();
  } catch (err) {
    setStatus('Camera unavailable: ' + err.message +
      ' (needs https or localhost, plus browser permission).');
  }
});

$('saveBtn').addEventListener('click', () => {
  const a = document.createElement('a');
  a.download = 'straw-portal.png';
  a.href = canvas.toDataURL('image/png');
  a.click();
});

// Tilt: mouse on desktop, gyroscope on phones.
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
  // Ease toward the target tilt so the disc feels like it has weight.
  tiltX += (targetTiltX - tiltX) * 0.08;
  tiltY += (targetTiltY - tiltY) * 0.08;
  if (source) portal.render(source, options());
  requestAnimationFrame(frame);
}

loadDemo();
frame();
