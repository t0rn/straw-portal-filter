/**
 * StrawPortal — рендер «диска из трубочек» на canvas.
 *
 * Каждая трубочка — коллиматор: пропускает только свет вдоль своей оси,
 * поэтому изображение переносится на поверхность диска попиксельно,
 * где пиксель = одна трубочка. Здесь это симулируется честно:
 * источник сэмплируется в узлах гексагональной решётки, и каждая
 * трубочка рисуется как тёмная стенка + цветное отверстие + блик.
 *
 * Использование:
 *   const portal = new StrawPortal(canvas);
 *   portal.render(source, { straw: 18, portal: 0.88, wall: 0.24,
 *                           dim: 0.55, fullFrame: false,
 *                           tiltX: 0, tiltY: 0, mirror: false });
 * source — HTMLVideoElement | HTMLImageElement | HTMLCanvasElement.
 */
(function (global) {
  'use strict';

  class StrawPortal {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.sample = document.createElement('canvas');
      this.sampleCtx = this.sample.getContext('2d', { willReadFrequently: true });
    }

    render(source, opts = {}) {
      const {
        straw = 18,        // диаметр трубочки, px
        portal = 0.88,     // диаметр диска относительно меньшей стороны
        wall = 0.24,       // толщина стенки, доля радиуса
        dim = 0.55,        // затемнение фона вне диска 0..1
        fullFrame = false, // трубочки на весь кадр
        tiltX = 0,         // наклон -1..1: сдвигает сэмплируемую сцену
        tiltY = 0,
        mirror = false,
      } = opts;

      const W = this.canvas.width, H = this.canvas.height;
      const ctx = this.ctx;
      const sw = source.videoWidth || source.naturalWidth || source.width;
      const sh = source.videoHeight || source.naturalHeight || source.height;
      if (!sw || !sh) return;

      // Фон: исходник «cover», размытый и затемнённый.
      ctx.save();
      ctx.filter = 'blur(14px) brightness(' + (1 - dim) + ') saturate(1.1)';
      this._drawCover(ctx, source, sw, sh, W, H, mirror, 1.06);
      ctx.restore();

      const cx = W / 2, cy = H / 2;
      const R = fullFrame ? Math.hypot(W, H) / 2 : (Math.min(W, H) / 2) * portal;

      // Сэмплируем сцену в маленькую сетку: один пиксель = одна трубочка.
      const cols = Math.ceil((2 * R) / straw) + 2;
      const rows = Math.ceil((2 * R) / (straw * 0.866)) + 2;
      if (this.sample.width !== cols || this.sample.height !== rows) {
        this.sample.width = cols; this.sample.height = rows;
      }
      const sctx = this.sampleCtx;
      sctx.save();
      // Сцена внутри диска: та же геометрия, что и фон, плюс сдвиг от наклона.
      const scale = Math.max(W / sw, H / sh) * 1.0;
      const dw = sw * scale, dh = sh * scale;
      const ox = (W - dw) / 2 - (cx - R) + tiltX * straw * 2.2;
      const oy = (H - dh) / 2 - (cy - R) + tiltY * straw * 2.2;
      if (mirror) { sctx.translate(cols, 0); sctx.scale(-1, 1); }
      sctx.drawImage(source, ox / straw, oy / (straw * 0.866),
                     dw / straw, dh / (straw * 0.866));
      sctx.restore();
      const data = sctx.getImageData(0, 0, cols, rows).data;

      // Тень диска.
      if (!fullFrame) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx + 14, cy + 22, R, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.filter = 'blur(18px)';
        ctx.fill();
        ctx.restore();
      }

      const r = straw / 2;
      const inner = r * (1 - wall);
      const tiltFade = 1 - Math.min(0.45, Math.hypot(tiltX, tiltY) * 0.35);

      for (let row = 0; row < rows; row++) {
        const y = cy - R + row * straw * 0.866 + r;
        const offset = row % 2 ? r : 0;
        for (let col = 0; col < cols; col++) {
          const x = cx - R + col * straw + offset + r;
          if (!fullFrame && Math.hypot(x - cx, y - cy) > R - r * 0.4) continue;
          if (fullFrame && (x < -r || x > W + r || y < -r || y > H + r)) continue;

          const i = (row * cols + col) * 4;
          const cr = data[i] * tiltFade, cg = data[i + 1] * tiltFade, cb = data[i + 2] * tiltFade;

          // Стенка трубочки.
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fillStyle = `rgb(${cr * 0.42 | 0},${cg * 0.42 | 0},${cb * 0.42 | 0})`;
          ctx.fill();
          // Отверстие с цветом сцены.
          ctx.beginPath();
          ctx.arc(x, y, inner, 0, Math.PI * 2);
          ctx.fillStyle = `rgb(${cr | 0},${cg | 0},${cb | 0})`;
          ctx.fill();
          // Блик на стенке.
          ctx.beginPath();
          ctx.arc(x, y, inner * 0.72, Math.PI * 1.05, Math.PI * 1.65);
          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = Math.max(1, r * 0.14);
          ctx.stroke();
        }
      }

      // Резинки по ободу диска.
      if (!fullFrame) {
        for (const [rr, w] of [[R, 9], [R - 7, 5], [R - 12, 3]]) {
          ctx.beginPath();
          ctx.arc(cx, cy, rr, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(32,26,22,0.95)';
          ctx.lineWidth = w;
          ctx.stroke();
        }
      }
    }

    _drawCover(ctx, source, sw, sh, W, H, mirror, zoom = 1) {
      const scale = Math.max(W / sw, H / sh) * zoom;
      const dw = sw * scale, dh = sh * scale;
      ctx.save();
      if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
      ctx.drawImage(source, (W - dw) / 2, (H - dh) / 2, dw, dh);
      ctx.restore();
    }
  }

  global.StrawPortal = StrawPortal;
})(typeof window !== 'undefined' ? window : globalThis);
