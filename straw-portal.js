/**
 * StrawPortal — renders a "disc of drinking straws" filter on a canvas.
 *
 * A real straw portal is a dense cylinder of straws held by rubber bands.
 * Each straw acts as a collimator: it only passes light travelling almost
 * exactly along its axis, so the image is transferred onto the near face
 * of the disc pixel by pixel, one straw per pixel — much like light
 * travelling through the fibres of a fibre-optic bundle.
 *
 * This renderer simulates that honestly, plus the pseudo-3D cues you get
 * when you tilt the real thing:
 *   - the sampled scene shifts against the disc (parallax),
 *   - each straw opening slides inside its wall and squashes into an
 *     ellipse, the way a tube mouth does at an angle,
 *   - wall shading and highlights swing with the tilt direction,
 *   - straw ends are not perfectly flush, so brightness varies slightly,
 *   - the disc gains visible thickness: an extruded side wall and a
 *     shadow that move with the tilt,
 *   - a specular sheen sweeps across the face as you turn it.
 *
 * Usage:
 *   const portal = new StrawPortal(canvas);
 *   portal.render(source, { straw: 18, portal: 0.88, wall: 0.24,
 *                           dim: 0.55, depth: 1, fullFrame: false,
 *                           tiltX: 0, tiltY: 0, mirror: false });
 * source is an HTMLVideoElement, HTMLImageElement or HTMLCanvasElement.
 * The canvas keeps whatever size/aspect you give it; size it to the
 * source to preserve the original proportions.
 */
(function (global) {
  'use strict';

  // Deterministic per-straw hash: stable "not perfectly flush" variation.
  function hash(col, row) {
    let n = (col * 374761393 + row * 668265263) | 0;
    n = (n ^ (n >> 13)) | 0;
    n = Math.imul(n, 1274126177);
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  }

  class StrawPortal {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.sample = document.createElement('canvas');
      this.sampleCtx = this.sample.getContext('2d', { willReadFrequently: true });
    }

    render(source, opts = {}) {
      const {
        straw = 18,        // straw diameter, px
        portal = 0.88,     // disc diameter relative to the shorter side
        wall = 0.24,       // wall thickness, fraction of the radius
        dim = 0.55,        // background dimming outside the disc, 0..1
        depth = 1,         // pseudo-3D strength, 0..2
        fullFrame = false, // straws across the whole frame, no disc
        tiltX = 0,         // tilt -1..1: shifts scene, shading, thickness
        tiltY = 0,
        mirror = false,
      } = opts;

      const W = this.canvas.width, H = this.canvas.height;
      const ctx = this.ctx;
      const sw = source.videoWidth || source.naturalWidth || source.width;
      const sh = source.videoHeight || source.naturalHeight || source.height;
      if (!sw || !sh) return;

      const tx = Math.max(-1, Math.min(1, tiltX)) * depth;
      const ty = Math.max(-1, Math.min(1, tiltY)) * depth;
      const tiltMag = Math.min(1.4, Math.hypot(tx, ty));

      // Background: the source, cover-fit, blurred and dimmed.
      ctx.save();
      ctx.filter = 'blur(14px) brightness(' + (1 - dim) + ') saturate(1.1)';
      this._drawCover(ctx, source, sw, sh, W, H, mirror, 1.06);
      ctx.restore();

      const cx = W / 2, cy = H / 2;
      const R = fullFrame ? Math.hypot(W, H) / 2 : (Math.min(W, H) / 2) * portal;

      // Sample the scene into a small grid: one pixel per straw.
      // The sample window shifts with tilt, so the image parallaxes
      // against the disc exactly like light through real tubes.
      const cols = Math.ceil((2 * R) / straw) + 2;
      const rows = Math.ceil((2 * R) / (straw * 0.866)) + 2;
      if (this.sample.width !== cols || this.sample.height !== rows) {
        this.sample.width = cols; this.sample.height = rows;
      }
      const sctx = this.sampleCtx;
      sctx.save();
      const scale = Math.max(W / sw, H / sh);
      const dw = sw * scale, dh = sh * scale;
      const ox = (W - dw) / 2 - (cx - R) + tx * straw * 3.2;
      const oy = (H - dh) / 2 - (cy - R) + ty * straw * 3.2;
      if (mirror) { sctx.translate(cols, 0); sctx.scale(-1, 1); }
      sctx.drawImage(source, ox / straw, oy / (straw * 0.866),
                     dw / straw, dh / (straw * 0.866));
      sctx.restore();
      const data = sctx.getImageData(0, 0, cols, rows).data;

      if (!fullFrame) {
        // Cast shadow, thrown opposite the tilt.
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx - tx * R * 0.09 + 10, cy - ty * R * 0.09 + 20, R, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.filter = 'blur(20px)';
        ctx.fill();
        ctx.restore();

        // Disc thickness: stacked offset rims form the cylinder side
        // that appears on the side you tilt away from.
        const thick = R * 0.055 * tiltMag;
        if (thick > 1) {
          const steps = Math.max(2, Math.round(thick / 3));
          for (let i = steps; i >= 1; i--) {
            const f = i / steps;
            ctx.beginPath();
            ctx.arc(cx + tx * thick * f, cy + ty * thick * f, R, 0, Math.PI * 2);
            const shade = 26 + Math.round(30 * (1 - f));
            ctx.fillStyle = `rgb(${shade + 8},${shade},${shade - 4})`;
            ctx.fill();
          }
          // Lit edge where the side wall meets the back rim.
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx + tx * thick, cy + ty * thick, R, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255,220,190,0.35)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }
      }

      const r = straw / 2;
      const inner = r * (1 - wall);
      // At an angle you see less light down each tube.
      const tiltFade = 1 - Math.min(0.5, tiltMag * 0.34);
      // The opening slides inside the wall and squashes to an ellipse.
      const slideX = -tx * r * 0.42, slideY = -ty * r * 0.42;
      const squashX = 1 - Math.min(0.38, Math.abs(tx) * 0.3);
      const squashY = 1 - Math.min(0.38, Math.abs(ty) * 0.3);
      const lightAngle = Math.atan2(-ty, -tx); // highlight faces the light

      for (let row = 0; row < rows; row++) {
        const y = cy - R + row * straw * 0.866 + r;
        const offset = row % 2 ? r : 0;
        for (let col = 0; col < cols; col++) {
          const x = cx - R + col * straw + offset + r;
          if (!fullFrame && Math.hypot(x - cx, y - cy) > R - r * 0.4) continue;
          if (fullFrame && (x < -r || x > W + r || y < -r || y > H + r)) continue;

          const i = (row * cols + col) * 4;
          // Flush-ness jitter + a soft light falloff across the face.
          const jitter = 0.9 + hash(col, row) * 0.18;
          const faceLight = fullFrame ? 1
            : 1 + ((x - cx) / R) * -tx * 0.16 + ((y - cy) / R) * -ty * 0.16;
          const gain = tiltFade * jitter * faceLight;
          const cr = Math.min(255, data[i] * gain);
          const cg = Math.min(255, data[i + 1] * gain);
          const cb = Math.min(255, data[i + 2] * gain);

          // Straw wall, shaded toward the tilt.
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fillStyle = `rgb(${cr * 0.4 | 0},${cg * 0.4 | 0},${cb * 0.4 | 0})`;
          ctx.fill();

          // Inner shadow crescent on the side away from the light:
          // the inside of the tube wall you start to see when tilted.
          if (tiltMag > 0.04) {
            ctx.beginPath();
            ctx.ellipse(x + slideX * 0.4, y + slideY * 0.4,
                        inner * 1.02, inner * 1.02, 0, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(0,0,0,' + Math.min(0.55, tiltMag * 0.45) + ')';
            ctx.fill();
          }

          // The opening itself, carrying the scene colour.
          ctx.beginPath();
          ctx.ellipse(x + slideX, y + slideY,
                      inner * squashX, inner * squashY, 0, 0, Math.PI * 2);
          ctx.fillStyle = `rgb(${cr | 0},${cg | 0},${cb | 0})`;
          ctx.fill();

          // Rim highlight, swinging with the tilt direction.
          ctx.beginPath();
          ctx.arc(x, y, inner * 0.78, lightAngle - 0.7, lightAngle + 0.7);
          ctx.strokeStyle = 'rgba(255,255,255,' + (0.16 + tiltMag * 0.22) + ')';
          ctx.lineWidth = Math.max(1, r * 0.15);
          ctx.stroke();
        }
      }

      if (!fullFrame) {
        // Specular sheen sweeping across the face as it turns.
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.clip();
        const gx = cx - tx * R * 0.75, gy = cy - ty * R * 0.75;
        const sheen = ctx.createRadialGradient(gx, gy, 0, gx, gy, R * 1.15);
        sheen.addColorStop(0, 'rgba(255,255,255,' + (0.05 + tiltMag * 0.13) + ')');
        sheen.addColorStop(0.55, 'rgba(255,255,255,0)');
        sheen.addColorStop(1, 'rgba(0,0,0,' + (0.08 + tiltMag * 0.16) + ')');
        ctx.fillStyle = sheen;
        ctx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
        ctx.restore();

        // Rubber bands around the rim.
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
