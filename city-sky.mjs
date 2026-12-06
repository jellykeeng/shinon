// A painted, low-resolution cloud panorama shared by the city and the outpost.
// All fields repeat around longitude, including their derivatives at the seam.
export const SKY_FOG = 0xaebac7;

const textureCache = new WeakMap();
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, n) => {
  const t = clamp((n - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function field(columns, rows, seed) {
  const values = new Float32Array(columns * (rows + 1));
  let state = seed >>> 0;
  for (let i = 0; i < values.length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    values[i] = state / 4294967296;
  }
  return (u, v) => {
    const x = ((u % 1) + 1) % 1 * columns;
    const y = clamp(v) * (rows - .000001);
    const ix = Math.floor(x), iy = Math.floor(y);
    const fx = x - ix, fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const next = (ix + 1) % columns;
    return mix(
      mix(values[iy * columns + ix], values[iy * columns + next], sx),
      mix(values[(iy + 1) * columns + ix], values[(iy + 1) * columns + next], sx),
      sy
    );
  };
}

export function buildCloudPixels() {
  const width = 1536, height = 768;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const bank = field(5, 9, 91273);
  const broad = field(11, 21, 32719);
  const middle = field(37, 59, 67709);
  const fine = field(109, 157, 15287);
  const grain = field(307, 389, 71023);
  const warp = field(9, 17, 43913);
  const tau = Math.PI * 2;

  // The longitudinal profile breaks the cloud deck in broad, directional gaps.
  const profiles = Array.from({length: width}, (_, x) => {
    const u = x / (width - 1);
    return {
      u,
      bend: Math.sin(tau * (u - .17)) * .019 + Math.sin(tau * (u * 3 + .1)) * .009,
      light: Math.pow(.5 + .5 * Math.cos(tau * (u - .68)), 3),
      opening: Math.pow(.5 + .5 * Math.cos(tau * (u - .22)), 5)
    };
  });

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const poleFade = smooth(.015, .095, v);
    const cloudDistance = 1 - smooth(.405, .515, v);
    const horizon = Math.exp(-Math.pow((v - .487) / .068, 2));
    const lowerFade = smooth(.505, .575, v);
    const vertical = smooth(.02, .51, v);

    for (let x = 0; x < width; x++) {
      const p = profiles[x], u = p.u;
      let r = mix(130, 170, vertical) + horizon * 27;
      let g = mix(151, 184, vertical) + horizon * 24;
      let b = mix(171, 197, vertical) + horizon * 15;
      r += p.light * 8 * poleFade;
      g += p.light * 5 * poleFade;
      b += p.light * 1.5 * poleFade;

      if (v < .535) {
        const shift = (warp(u, v) - .5) * .023;
        const vv = clamp(v + p.bend + shift);
        const wind = u + v * .17;
        const coarse = broad(wind, vv), mid = middle(wind, vv);
        const small = fine(wind + .018, vv), grit = grain(wind, vv);
        // Three overlapping, corrugated shelves retain horizontal stratus shape.
        const shelfA = Math.exp(-Math.pow((vv - .175) / .083, 2));
        const shelfB = Math.exp(-Math.pow((vv - .318) / .061, 2));
        const shelfC = Math.exp(-Math.pow((vv - .417) / .045, 2));
        const shelves = Math.max(shelfA * .075, shelfB * .13, shelfC * .11);
        const density = coarse * .43 + mid * .31 + small * .18 + grit * .08
          + (bank(u, v) - .5) * .18 + shelves - p.opening * .085;
        let opacity = smooth(.425, .645, density) * poleFade * cloudDistance;
        opacity *= .88 + .12 * smooth(.46, .64, density);

        // Sample the same cloud field above/below and along the light direction.
        // This paints warm scalloped tops and a cooler, darker lower lip instead
        // of using unlit white noise as a cloud texture.
        const top = middle(wind, clamp(vv - .004));
        const bottom = middle(wind, clamp(vv + .004));
        const left = middle(wind - .003, vv);
        const right = middle(wind + .003, vv);
        const contour = (bottom - top) * 1.85 + (right - left) * .72;
        const highlight = clamp(.57 + contour + (small - .5) * .60 + (grit - .5) * .13 + p.light * .10);
        const underside = smooth(.58, .74, density) * (1 - highlight) * .24;
        const cr = mix(111, 225, highlight) - underside * 19;
        const cg = mix(130, 222, highlight) - underside * 11;
        const cb = mix(150, 211, highlight) - underside * 2;
        r = mix(r, cr, opacity);
        g = mix(g, cg, opacity);
        b = mix(b, cb, opacity);
      }

      // Below the distant horizon the sphere meets the scene's existing fog.
      const i = (y * width + x) * 4;
      pixels[i] = Math.round(mix(r, 174, lowerFade));
      pixels[i + 1] = Math.round(mix(g, 186, lowerFade));
      pixels[i + 2] = Math.round(mix(b, 199, lowerFade));
      pixels[i + 3] = 255;
    }
  }

  return {width, height, pixels};
}

function createCloudTexture(THREE, clouds) {
  const cached = textureCache.get(THREE.CanvasTexture);
  if (cached) return cached;

  const {width, height, pixels} = clouds || buildCloudPixels();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').putImageData(new ImageData(pixels, width, height), 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.name = 'SHINON / painted stratocumulus panorama';
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 1;
  texture.userData = {procedural: true, seed: 91273, width, height, style: 'PS1 layered stratocumulus'};
  textureCache.set(THREE.CanvasTexture, texture);
  return texture;
}

export function addOvercastSky(THREE, scene, radius = 1200, clouds) {
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 40, 20),
    new THREE.MeshBasicMaterial({
      map: createCloudTexture(THREE, clouds), side: THREE.BackSide,
      depthWrite: false, fog: false, toneMapped: false
    })
  );
  sky.name = 'SHINON / layered overcast sky';
  sky.renderOrder = -1000;
  sky.frustumCulled = false;
  scene.add(sky);
  scene.background = new THREE.Color(SKY_FOG);
  return sky;
}
