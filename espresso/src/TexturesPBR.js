import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function valueNoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x, y, oct = 4) {
  let val = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < oct; i++) {
    val += amp * valueNoise(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return val;
}

function finalizeTex(canvas, isColor = true, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function heightCanvasToNormal(heightData, size, strength = 2.4) {
  const nc = makeCanvas(size, size);
  const nctx = nc.getContext('2d');
  const img = nctx.createImageData(size, size);
  const d = img.data;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (heightData[y * size + xp] - heightData[y * size + xm]) * strength;
      const dy = (heightData[yp * size + x] - heightData[ym * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1);
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  nctx.putImageData(img, 0, 0);
  return nc;
}

export class TexturesPBR {
  constructor() {
    this.cache = new Map();
  }

  getWood(variant = 'walnut', repeatX = 2, repeatY = 1) {
    const key = `wood:${variant}:${repeatX}:${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const size = 512;
    const colC = makeCanvas(size, size);
    const roughC = makeCanvas(size, size);
    const colCtx = colC.getContext('2d');
    const roughCtx = roughC.getContext('2d');
    const colImg = colCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);
    const heights = new Float32Array(size * size);

    const pal = variant === 'oak'
      ? { base: [168, 122, 74], dark: [112, 74, 40], roughBase: 0.42 }
      : { base: [88, 52, 31], dark: [42, 23, 13], roughBase: 0.28 };

    for (let y = 0; y < size; y++) {
      const plankRow = Math.floor(y / 128);
      const plankSeam = (y % 128) < 2;
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const warp = fbm(u * 4 + plankRow * 3.1, v * 10, 3) * 1.4;
        const ring = Math.sin((v * 34 + warp * 5.5 + plankRow * 1.7) * Math.PI);
        const grain = 0.5 + 0.5 * ring;
        const pores = fbm(u * 90, v * 12, 2);
        const dampPatch = variant === 'walnut' ? Math.max(0, fbm(u * 3.2 + 2.0, v * 3.2, 3) - 0.56) * 2.2 : 0;

        let t = grain * 0.68 + pores * 0.32;
        if (plankSeam) t *= 0.25;

        const r = Math.min(255, Math.round(pal.dark[0] + (pal.base[0] - pal.dark[0]) * t));
        const g = Math.min(255, Math.round(pal.dark[1] + (pal.base[1] - pal.dark[1]) * t));
        const b = Math.min(255, Math.round(pal.dark[2] + (pal.base[2] - pal.dark[2]) * t));

        const idx = (y * size + x) * 4;
        colImg.data[idx] = r;
        colImg.data[idx + 1] = g;
        colImg.data[idx + 2] = b;
        colImg.data[idx + 3] = 255;

        const roughVal = Math.max(0.08, Math.min(0.85, pal.roughBase + (1 - t) * 0.22 - dampPatch * 0.18));
        const rByte = Math.round(roughVal * 255);
        roughImg.data[idx] = rByte;
        roughImg.data[idx + 1] = rByte;
        roughImg.data[idx + 2] = rByte;
        roughImg.data[idx + 3] = 255;

        heights[y * size + x] = plankSeam ? 0.1 : (t * 0.8 + pores * 0.2);
      }
    }

    colCtx.putImageData(colImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    const normC = heightCanvasToNormal(heights, size, 1.8);

    const maps = {
      map: finalizeTex(colC, true, repeatX, repeatY),
      roughnessMap: finalizeTex(roughC, false, repeatX, repeatY),
      normalMap: finalizeTex(normC, false, repeatX, repeatY),
    };
    this.cache.set(key, maps);
    return maps;
  }

  getHerringboneFloor(repeatX = 6, repeatY = 6) {
    const key = `herringbone:${repeatX}:${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const size = 512;
    const colC = makeCanvas(size, size);
    const roughC = makeCanvas(size, size);
    const colCtx = colC.getContext('2d');
    const roughCtx = roughC.getContext('2d');
    const colImg = colCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);
    const heights = new Float32Array(size * size);

    const pw = 64;
    const ph = 16;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        // Diagonal herringbone coordinates
        const rx = (x + y) % size;
        const ry = (x - y + size * 2) % size;
        const gx = Math.floor(rx / pw);
        const gy = Math.floor(ry / pw);
        const dir = (gx + gy) % 2;
        const lx = dir === 0 ? (rx % pw) : (ry % pw);
        const ly = dir === 0 ? (ry % ph) : (rx % ph);
        const tileId = dir === 0 ? (gx * 31 + Math.floor(ry / ph) * 17) : (gy * 29 + Math.floor(rx / ph) * 19);
        const seam = lx < 1.5 || ly < 1.5;
        const isTerracotta = (Math.abs(tileId) % 7) === 0;
        const n = fbm(lx * 0.14 + (tileId % 11), ly * 0.45, 3);
        const tint = (hash2(tileId, 3.7) - 0.5) * 24;

        let r, g, b, rough;
        if (seam) {
          r = 45; g = 34; b = 26; rough = 0.85;
        } else if (isTerracotta) {
          r = Math.min(255, Math.max(0, 168 + tint + (n - 0.5) * 22));
          g = Math.min(255, Math.max(0, 92 + tint * 0.5 + (n - 0.5) * 14));
          b = Math.min(255, Math.max(0, 62 + tint * 0.3 + (n - 0.5) * 12));
          rough = 0.58 + (1 - n) * 0.18;
        } else {
          r = Math.min(255, Math.max(0, 152 + tint + (n - 0.5) * 28));
          g = Math.min(255, Math.max(0, 108 + tint * 0.7 + (n - 0.5) * 22));
          b = Math.min(255, Math.max(0, 68 + tint * 0.4 + (n - 0.5) * 14));
          rough = 0.36 + (1 - n) * 0.18;
        }

        const idx = (y * size + x) * 4;
        colImg.data[idx] = r;
        colImg.data[idx + 1] = g;
        colImg.data[idx + 2] = b;
        colImg.data[idx + 3] = 255;

        const rb = Math.round(rough * 255);
        roughImg.data[idx] = rb;
        roughImg.data[idx + 1] = rb;
        roughImg.data[idx + 2] = rb;
        roughImg.data[idx + 3] = 255;
        heights[y * size + x] = seam ? 0.15 : (0.65 + n * 0.35);
      }
    }
    colCtx.putImageData(colImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    const normC = heightCanvasToNormal(heights, size, 2.0);
    const maps = {
      map: finalizeTex(colC, true, repeatX, repeatY),
      roughnessMap: finalizeTex(roughC, false, repeatX, repeatY),
      normalMap: finalizeTex(normC, false, repeatX, repeatY),
    };
    this.cache.set(key, maps);
    return maps;
  }

  getBrushedSteel(repeatX = 1, repeatY = 1) {
    const key = `steel:${repeatX}:${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const size = 512;
    const colC = makeCanvas(size, size);
    const roughC = makeCanvas(size, size);
    const colCtx = colC.getContext('2d');
    const roughCtx = roughC.getContext('2d');
    const colImg = colCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);
    const heights = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      const rowStreak = hash2(y, 13.7);
      for (let x = 0; x < size; x++) {
        const streak = fbm(x * 0.015, y * 1.35, 3) * 0.7 + rowStreak * 0.3;
        const v = Math.round(188 + (streak - 0.5) * 34);
        const idx = (y * size + x) * 4;
        colImg.data[idx] = v;
        colImg.data[idx + 1] = v + 2;
        colImg.data[idx + 2] = Math.min(255, v + 5);
        colImg.data[idx + 3] = 255;

        const rByte = Math.round((0.18 + (1 - streak) * 0.18) * 255);
        roughImg.data[idx] = rByte;
        roughImg.data[idx + 1] = rByte;
        roughImg.data[idx + 2] = rByte;
        roughImg.data[idx + 3] = 255;
        heights[y * size + x] = streak;
      }
    }

    colCtx.putImageData(colImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    const normC = heightCanvasToNormal(heights, size, 1.3);
    const maps = {
      map: finalizeTex(colC, true, repeatX, repeatY),
      roughnessMap: finalizeTex(roughC, false, repeatX, repeatY),
      normalMap: finalizeTex(normC, false, repeatX, repeatY),
    };
    this.cache.set(key, maps);
    return maps;
  }

  getPowderMetal(hexColor = '#1c1e22') {
    const key = `powder:${hexColor}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const size = 256;
    const colC = makeCanvas(size, size);
    const roughC = makeCanvas(size, size);
    const colCtx = colC.getContext('2d');
    const roughCtx = roughC.getContext('2d');
    const colImg = colCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);
    const heights = new Float32Array(size * size);
    const c = new THREE.Color(hexColor);
    const br = c.r * 255;
    const bg = c.g * 255;
    const bb = c.b * 255;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const pebble = fbm(x * 0.35, y * 0.35, 3);
        const idx = (y * size + x) * 4;
        const delta = (pebble - 0.5) * 18;
        colImg.data[idx] = Math.max(0, Math.min(255, br + delta));
        colImg.data[idx + 1] = Math.max(0, Math.min(255, bg + delta));
        colImg.data[idx + 2] = Math.max(0, Math.min(255, bb + delta));
        colImg.data[idx + 3] = 255;

        const rByte = Math.round((0.52 + (1 - pebble) * 0.22) * 255);
        roughImg.data[idx] = rByte;
        roughImg.data[idx + 1] = rByte;
        roughImg.data[idx + 2] = rByte;
        roughImg.data[idx + 3] = 255;
        heights[y * size + x] = pebble;
      }
    }
    colCtx.putImageData(colImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    const normC = heightCanvasToNormal(heights, size, 1.5);
    const maps = {
      map: finalizeTex(colC, true, 2, 2),
      roughnessMap: finalizeTex(roughC, false, 2, 2),
      normalMap: finalizeTex(normC, false, 2, 2),
    };
    this.cache.set(key, maps);
    return maps;
  }

  getBrick(repeatX = 4, repeatY = 2) {
    const key = `brick:${repeatX}:${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const size = 512;
    const colC = makeCanvas(size, size);
    const roughC = makeCanvas(size, size);
    const colCtx = colC.getContext('2d');
    const roughCtx = roughC.getContext('2d');
    const colImg = colCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);
    const heights = new Float32Array(size * size);

    const bw = 128;
    const bh = 48;
    for (let y = 0; y < size; y++) {
      const row = Math.floor(y / bh);
      const ly = y % bh;
      const offset = (row % 2) * (bw / 2);
      for (let x = 0; x < size; x++) {
        const bx = (x + offset) % size;
        const col = Math.floor(bx / bw);
        const lx = bx % bw;
        const mortar = lx < 6 || ly < 6;
        const grit = fbm(x * 0.12, y * 0.12, 4);
        const brickTint = (hash2(col + row * 13, 9.1) - 0.5) * 34;

        let r, g, b, rough, h;
        if (mortar) {
          r = 165 + (grit - 0.5) * 26;
          g = 154 + (grit - 0.5) * 24;
          b = 140 + (grit - 0.5) * 22;
          rough = 0.92;
          h = 0.22 + grit * 0.12;
        } else {
          r = Math.max(0, Math.min(255, 146 + brickTint + (grit - 0.5) * 32));
          g = Math.max(0, Math.min(255, 82 + brickTint * 0.5 + (grit - 0.5) * 20));
          b = Math.max(0, Math.min(255, 62 + brickTint * 0.35 + (grit - 0.5) * 16));
          rough = 0.78 + (1 - grit) * 0.15;
          h = 0.65 + grit * 0.35;
        }

        const idx = (y * size + x) * 4;
        colImg.data[idx] = r;
        colImg.data[idx + 1] = g;
        colImg.data[idx + 2] = b;
        colImg.data[idx + 3] = 255;

        const rb = Math.round(rough * 255);
        roughImg.data[idx] = rb;
        roughImg.data[idx + 1] = rb;
        roughImg.data[idx + 2] = rb;
        roughImg.data[idx + 3] = 255;
        heights[y * size + x] = h;
      }
    }
    colCtx.putImageData(colImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    const normC = heightCanvasToNormal(heights, size, 3.0);
    const maps = {
      map: finalizeTex(colC, true, repeatX, repeatY),
      roughnessMap: finalizeTex(roughC, false, repeatX, repeatY),
      normalMap: finalizeTex(normC, false, repeatX, repeatY),
    };
    this.cache.set(key, maps);
    return maps;
  }

  getPlaster(repeatX = 4, repeatY = 2) {
    const key = `plaster:${repeatX}:${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const size = 512;
    const colC = makeCanvas(size, size);
    const roughC = makeCanvas(size, size);
    const colCtx = colC.getContext('2d');
    const roughCtx = roughC.getContext('2d');
    const colImg = colCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);
    const heights = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const cloud = fbm(u * 4.5, v * 4.5, 4);
        const trowel = fbm(u * 14.0 + cloud * 1.4, v * 9.0, 3);
        const fine = hash2(x * 0.7, y * 0.7) * 0.06;
        const n = cloud * 0.62 + trowel * 0.32 + fine;

        // Warm creamy oat limewash plaster (cozy specialty coffee interior)
        const r = Math.max(0, Math.min(255, Math.round(224 + (n - 0.5) * 26)));
        const g = Math.max(0, Math.min(255, Math.round(212 + (n - 0.5) * 24)));
        const b = Math.max(0, Math.min(255, Math.round(194 + (n - 0.5) * 22)));
        const rough = 0.78 + (1 - n) * 0.14;

        const idx = (y * size + x) * 4;
        colImg.data[idx] = r;
        colImg.data[idx + 1] = g;
        colImg.data[idx + 2] = b;
        colImg.data[idx + 3] = 255;

        const rb = Math.round(rough * 255);
        roughImg.data[idx] = rb;
        roughImg.data[idx + 1] = rb;
        roughImg.data[idx + 2] = rb;
        roughImg.data[idx + 3] = 255;
        heights[y * size + x] = 0.5 + (trowel - 0.5) * 0.35;
      }
    }
    colCtx.putImageData(colImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    const normC = heightCanvasToNormal(heights, size, 1.15);
    const maps = {
      map: finalizeTex(colC, true, repeatX, repeatY),
      roughnessMap: finalizeTex(roughC, false, repeatX, repeatY),
      normalMap: finalizeTex(normC, false, repeatX, repeatY),
    };
    this.cache.set(key, maps);
    return maps;
  }

  getMarble(repeatX = 1, repeatY = 1) {
    const key = `marble:${repeatX}:${repeatY}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const size = 512;
    const colC = makeCanvas(size, size);
    const roughC = makeCanvas(size, size);
    const colCtx = colC.getContext('2d');
    const roughCtx = roughC.getContext('2d');
    const colImg = colCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = x / size;
        const v = y / size;
        const q = fbm(u * 3.5, v * 3.5, 4);
        const vein = Math.pow(1.0 - Math.abs(Math.sin((u * 3.2 + v * 2.1 + q * 3.8) * Math.PI)), 6.0);
        const r = Math.round(244 - vein * 72);
        const g = Math.round(241 - vein * 74);
        const b = Math.round(236 - vein * 68);
        const idx = (y * size + x) * 4;
        colImg.data[idx] = r;
        colImg.data[idx + 1] = g;
        colImg.data[idx + 2] = b;
        colImg.data[idx + 3] = 255;
        const rb = Math.round((0.12 + vein * 0.14) * 255);
        roughImg.data[idx] = rb;
        roughImg.data[idx + 1] = rb;
        roughImg.data[idx + 2] = rb;
        roughImg.data[idx + 3] = 255;
      }
    }
    colCtx.putImageData(colImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    const maps = {
      map: finalizeTex(colC, true, repeatX, repeatY),
      roughnessMap: finalizeTex(roughC, false, repeatX, repeatY),
    };
    this.cache.set(key, maps);
    return maps;
  }

  getCoffeeGrounds() {
    const key = 'grounds';
    if (this.cache.has(key)) return this.cache.get(key);

    const size = 256;
    const colC = makeCanvas(size, size);
    const roughC = makeCanvas(size, size);
    const colCtx = colC.getContext('2d');
    const roughCtx = roughC.getContext('2d');
    const colImg = colCtx.createImageData(size, size);
    const roughImg = roughCtx.createImageData(size, size);
    const heights = new Float32Array(size * size);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const g1 = hash2(x * 0.9, y * 0.9);
        const g2 = fbm(x * 0.25, y * 0.25, 3);
        const grain = g1 * 0.45 + g2 * 0.55;
        const idx = (y * size + x) * 4;
        colImg.data[idx] = Math.round(42 + grain * 44);
        colImg.data[idx + 1] = Math.round(25 + grain * 26);
        colImg.data[idx + 2] = Math.round(14 + grain * 16);
        colImg.data[idx + 3] = 255;

        const rb = Math.round((0.78 + (1 - grain) * 0.18) * 255);
        roughImg.data[idx] = rb;
        roughImg.data[idx + 1] = rb;
        roughImg.data[idx + 2] = rb;
        roughImg.data[idx + 3] = 255;
        heights[y * size + x] = grain;
      }
    }
    colCtx.putImageData(colImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    const normC = heightCanvasToNormal(heights, size, 2.8);
    const maps = {
      map: finalizeTex(colC, true, 1, 1),
      roughnessMap: finalizeTex(roughC, false, 1, 1),
      normalMap: finalizeTex(normC, false, 1, 1),
    };
    this.cache.set(key, maps);
    return maps;
  }

  getCoffeeBeanTexture() {
    const key = 'bean';
    if (this.cache.has(key)) return this.cache.get(key);
    const size = 128;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, '#4a2915');
    grad.addColorStop(0.5, '#341a0b');
    grad.addColorStop(1, '#261106');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    // Center roasted crease line
    ctx.strokeStyle = '#170902';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, 4);
    ctx.bezierCurveTo(size * 0.42, size * 0.35, size * 0.58, size * 0.65, size * 0.5, size - 4);
    ctx.stroke();
    const tex = finalizeTex(c, true, 1, 1);
    this.cache.set(key, tex);
    return tex;
  }

  getPastryTexture(kind = 'croissant') {
    const key = `pastry:${kind}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const size = 256;
    const c = makeCanvas(size, size);
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const flake = fbm(x * 0.08, y * 0.18, 4);
        const idx = (y * size + x) * 4;
        if (kind === 'ladyfinger') {
          img.data[idx] = Math.round(218 + (flake - 0.5) * 32);
          img.data[idx + 1] = Math.round(174 + (flake - 0.5) * 28);
          img.data[idx + 2] = Math.round(102 + (flake - 0.5) * 24);
        } else if (kind === 'biscoff') {
          img.data[idx] = Math.round(168 + (flake - 0.5) * 36);
          img.data[idx + 1] = Math.round(100 + (flake - 0.5) * 26);
          img.data[idx + 2] = Math.round(44 + (flake - 0.5) * 18);
        } else {
          img.data[idx] = Math.round(196 + (flake - 0.5) * 44);
          img.data[idx + 1] = Math.round(132 + (flake - 0.5) * 38);
          img.data[idx + 2] = Math.round(58 + (flake - 0.5) * 24);
        }
        img.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = finalizeTex(c, true, 1, 1);
    this.cache.set(key, tex);
    return tex;
  }

  getChalkboardMenu() {
    const key = 'chalkboard';
    if (this.cache.has(key)) return this.cache.get(key);

    const w = 1024;
    const h = 512;
    const c = makeCanvas(w, h);
    const ctx = c.getContext('2d');

    // Slate chalkboard background with chalk smudge noise
    ctx.fillStyle = '#1b201e';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i++) {
      const rx = hash2(i, 1.3) * w;
      const ry = hash2(i, 7.9) * h;
      const rad = 8 + hash2(i, 3.1) * 38;
      ctx.fillStyle = `rgba(235, 240, 234, ${0.008 + hash2(i, 5.2) * 0.012})`;
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chalk border
    ctx.strokeStyle = 'rgba(244, 232, 206, 0.72)';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, w - 48, h - 48);
    ctx.strokeStyle = 'rgba(218, 174, 108, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(34, 34, w - 68, h - 68);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f6eed9';
    ctx.font = 'bold 38px Georgia, serif';
    ctx.fillText('ROASTERY 2026 — SIGNATURE MENU', w / 2, 86);

    ctx.fillStyle = '#e7b96b';
    ctx.font = 'italic 20px Georgia, serif';
    ctx.fillText('Single Origin • Microfoam Craft • Cryo -86°C Extraction', w / 2, 118);

    const items = [
      ['01. -86°C DIRTY ESPRESSO', 'Sub-zero frosted milk + cascading double ristretto', '#9ee6ff'],
      ['02. SEA-SALT COLD FOAM AMERICANO', 'Aerocano extraction + whipped sea-salt cloud', '#f7f1e1'],
      ['03. 3D FOAM SCULPTURE CAPPUCCINO', 'Thick velvety foam + 3D bear & hand-etched art', '#ffd8a8'],
      ['04. DUBAI PISTACHIO & TIRAMISU LATTE', 'Emerald pistachio / mascarpone layers + cocoa stencil', '#8ce99a'],
      ['05. JIGGLY PUDDING MOCHA', 'Dark ganache net + whole caramel flan + Biscoff', '#ffbe76'],
    ];

    ctx.textAlign = 'left';
    let y = 178;
    for (const [title, desc, color] of items) {
      ctx.fillStyle = color;
      ctx.font = 'bold 24px "Trebuchet MS", sans-serif';
      ctx.fillText(title, 68, y);
      ctx.fillStyle = 'rgba(240, 236, 224, 0.78)';
      ctx.font = '18px Georgia, serif';
      ctx.fillText(desc, 96, y + 26);
      y += 64;
    }

    // Right-side chalk coffee badge
    ctx.strokeStyle = 'rgba(246, 238, 217, 0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(870, 290, 88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#e7b96b';
    ctx.font = 'bold 24px Georgia, serif';
    ctx.fillText('9.0 BAR', 870, 276);
    ctx.fillStyle = '#f6eed9';
    ctx.font = '19px monospace';
    ctx.fillText('93.5°C PID', 870, 306);
    ctx.fillText('18.5g : 37g', 870, 334);

    const tex = finalizeTex(c, true, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    this.cache.set(key, tex);
    return tex;
  }

  getLabelTexture(title, subtitle, accentHex = '#c89b54', bgHex = '#f4ede0') {
    const key = `label:${title}:${accentHex}:${bgHex}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const c = makeCanvas(512, 256);
    const ctx = c.getContext('2d');
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, 512, 34);
    ctx.fillRect(0, 222, 512, 34);
    ctx.strokeStyle = '#2b2119';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, 484, 228);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#201812';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText(title, 256, 118);
    ctx.fillStyle = '#5a4a3c';
    ctx.font = '20px monospace';
    ctx.fillText(subtitle, 256, 162);

    const tex = finalizeTex(c, true, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    this.cache.set(key, tex);
    return tex;
  }

  getRubberMat() {
    const key = 'rubber';
    if (this.cache.has(key)) return this.cache.get(key);
    const size = 256;
    const colC = makeCanvas(size, size);
    const ctx = colC.getContext('2d');
    const img = ctx.createImageData(size, size);
    const heights = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dot = (x % 16 < 10 && y % 16 < 10) ? 0.55 : 0.3;
        const grit = hash2(x, y) * 0.25;
        const v = Math.round(24 + (dot + grit) * 18);
        const idx = (y * size + x) * 4;
        img.data[idx] = v;
        img.data[idx + 1] = v + 1;
        img.data[idx + 2] = v + 3;
        img.data[idx + 3] = 255;
        heights[y * size + x] = dot + grit;
      }
    }
    ctx.putImageData(img, 0, 0);
    const normC = heightCanvasToNormal(heights, size, 1.8);
    const maps = {
      map: finalizeTex(colC, true, 4, 2),
      normalMap: finalizeTex(normC, false, 4, 2),
    };
    this.cache.set(key, maps);
    return maps;
  }
}
