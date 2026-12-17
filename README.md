# 🥤 Straw Portal

A "disc of thousands of drinking straws" filter for your camera and photos — in the browser, in vanilla JavaScript, with no dependencies.

**Live demo:** https://t0rn.github.io/straw-portal-filter/

## What is it?

A real Straw Portal is a dense cylinder of drinking straws squeezed together with rubber bands. Each straw acts as a collimator: it only passes light travelling almost exactly along its axis. So the image is not focused by a lens — it is transferred onto the near face of the disc pixel by pixel, one straw per pixel, much like light travelling through the fibres of a fibre-optic bundle.

This project simulates that principle honestly: the source is sampled on a hexagonal lattice, and every straw is drawn as a dark wall, a coloured opening and a rim highlight.

## Features

- 📷 Live camera (`getUserMedia`) with optional mirroring
- 🖼 Photo upload by button or drag-and-drop
- 📐 **Original proportions preserved** — the canvas resizes to the photo or video aspect ratio, and the saved PNG matches it (very large sources are scaled down proportionally, never cropped or stretched)
- 🧊 **Pseudo-3D depth when you tilt** (mouse or phone gyroscope):
  - the scene parallaxes against the disc, like light through real tubes
  - each straw opening slides inside its wall and squashes into an ellipse
  - inner-wall shadow crescents and rim highlights swing with the tilt
  - the disc shows its thickness — an extruded side wall and a moving shadow
  - a specular sheen sweeps across the face, and the image dims at steep angles
  - straw ends are not perfectly flush, so brightness varies slightly per straw
- 🎛 Controls: straw size, disc size, wall thickness, background dimming, 3D depth strength
- ⬛ Full-frame mode: straws across the whole picture, no disc
- ⬇ Save the result as PNG

## Run it

The camera requires `https` or `localhost`. Locally:

```sh
npx serve .
# or
python3 -m http.server 8000
```

Then open `http://localhost:8000`. On GitHub Pages it works out of the box: Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

## Use it as a library

`straw-portal.js` is a standalone renderer with no dependencies:

```html
<canvas id="view" width="1280" height="800"></canvas>
<script src="straw-portal.js"></script>
<script>
  const portal = new StrawPortal(document.getElementById('view'));
  // source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement
  portal.render(source, {
    straw: 18,         // straw diameter, px
    portal: 0.88,      // disc diameter relative to the shorter side
    wall: 0.24,        // wall thickness, fraction of the radius
    dim: 0.55,         // background dimming outside the disc
    depth: 1,          // pseudo-3D strength, 0..2
    fullFrame: false,  // straws across the whole frame
    tiltX: 0, tiltY: 0, // tilt, -1..1
    mirror: false,
  });
</script>
```

Size the canvas to your source's aspect ratio to keep the original proportions.

## Project layout

- `index.html` — page and control panel
- `style.css` — styling
- `straw-portal.js` — the effect renderer
- `app.js` — camera, photo loading, tilt input, saving
- The demo scene is drawn in code in `app.js`, so the project has no binary assets

## Licence

MIT
