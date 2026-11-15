import * as THREE from 'three';

export class AdaptiveMaterialRegistry {
  constructor() {
    this.glassMaterials = [];
    this.iceMaterials = [];
    this.isLowPassMode = false;
  }

  createGlassMaterial(opts = {}) {
    const mat = new THREE.MeshPhysicalMaterial({
      color: opts.color ?? 0xf4fbff,
      roughness: opts.roughness ?? 0.04,
      metalness: 0.0,
      transmission: 0.94,
      ior: 1.5,
      thickness: opts.thickness ?? 0.035,
      reflectivity: 0.95,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 1.45,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      side: opts.side ?? THREE.FrontSide,
    });
    mat.userData.desktopTransmission = 0.94;
    mat.userData.xrOpacity = opts.xrOpacity ?? 0.24;
    this.glassMaterials.push(mat);
    if (this.isLowPassMode) this._applyMode(mat, true);
    return mat;
  }

  createIceMaterial() {
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xeaf7ff,
      roughness: 0.06,
      metalness: 0.0,
      transmission: 0.96,
      ior: 1.31,
      thickness: 0.038,
      reflectivity: 0.9,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      envMapIntensity: 1.6,
      transparent: true,
      opacity: 1.0,
    });
    mat.userData.desktopTransmission = 0.96;
    mat.userData.xrOpacity = 0.42;
    this.iceMaterials.push(mat);
    if (this.isLowPassMode) this._applyMode(mat, true);
    return mat;
  }

  _applyMode(mat, lowPass) {
    if (lowPass) {
      mat.transmission = 0.0;
      mat.transparent = true;
      mat.opacity = mat.userData.xrOpacity ?? 0.26;
      mat.roughness = 0.05;
      mat.envMapIntensity = 1.9;
    } else {
      mat.transmission = mat.userData.desktopTransmission ?? 0.94;
      mat.transparent = true;
      mat.opacity = 1.0;
    }
    mat.needsUpdate = true;
  }

  setLowPassMode(enabled) {
    if (this.isLowPassMode === enabled) return;
    this.isLowPassMode = enabled;
    for (const m of this.glassMaterials) this._applyMode(m, enabled);
    for (const m of this.iceMaterials) this._applyMode(m, enabled);
  }
}

export function createLiquidVolumeMaterial() {
  return new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uFill: { value: 0.0 },
      uMeshH: { value: 0.11 },
      uL0Color: { value: new THREE.Color(0x1f7a3e) }, // base paste
      uL1Color: { value: new THREE.Color(0xf6f2e9) }, // milk / tonic / water
      uL2Color: { value: new THREE.Color(0x3a1c0c) }, // espresso / mocha
      uL3Color: { value: new THREE.Color(0xfbf8f2) }, // foam cap
      uL0H: { value: 0.0 },
      uL1H: { value: 0.0 },
      uL2H: { value: 0.0 },
      uL3H: { value: 0.0 },
      uAlphaMain: { value: 0.96 },
      uCascade: { value: 0.0 },
      uCarbonation: { value: 0.0 },
      uGanacheNet: { value: 0.0 },
      uBandSharpness: { value: 28.0 },
      uTilt: { value: new THREE.Vector2(0, 0) },
      uVortex: { value: 0.0 },
      uFrost: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec2 vUv;
      varying float vNormH;
      uniform float uTime;
      uniform float uFill;
      uniform float uMeshH;
      uniform vec2 uTilt;
      uniform float uVortex;

      void main() {
        vUv = uv;
        vec3 pos = position;
        // Geometry is created with unit height 1.0 (-0.5..+0.5) and scaled by uMeshH
        float hNorm = clamp(pos.y + 0.5, 0.0, 1.0);
        vNormH = hNorm;
        float filled = hNorm * max(0.001, uFill);
        float slosh = (pos.x * uTilt.x + pos.z * uTilt.y) * hNorm * 0.24;
        float ripple = sin(pos.x * 28.0 + uTime * 5.0) * cos(pos.z * 28.0 - uTime * 4.2) * 0.003 * uVortex * hNorm;
        pos.y = (filled - 0.5) * uMeshH + slosh + ripple;

        vLocalPos = pos;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying vec2 vUv;
      varying float vNormH;

      uniform float uTime;
      uniform float uFill;
      uniform vec3 uL0Color;
      uniform vec3 uL1Color;
      uniform vec3 uL2Color;
      uniform vec3 uL3Color;
      uniform float uL0H;
      uniform float uL1H;
      uniform float uL2H;
      uniform float uL3H;
      uniform float uAlphaMain;
      uniform float uCascade;
      uniform float uCarbonation;
      uniform float uGanacheNet;
      uniform float uBandSharpness;
      uniform float uVortex;
      uniform float uFrost;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        if (uFill <= 0.005) discard;
        float y = clamp(vNormH, 0.0, 1.0);
        float total = max(0.001, uL0H + uL1H + uL2H + uL3H);
        float b0 = uL0H / total;
        float b1 = (uL0H + uL1H) / total;
        float b2 = (uL0H + uL1H + uL2H) / total;

        float angle = atan(vLocalPos.z, vLocalPos.x);
        float s = uBandSharpness;

        // Organic marbled boundary for dense base sauces (Pistachio, Ube, Ganache, Vanilla)
        float hasLiquidAbove = step(0.01, uL1H + uL2H + uL3H);
        float baseWave = (sin(angle * 3.0 + y * 8.0) * 0.035 + cos(angle * 5.0 - y * 5.0) * 0.02) * step(0.005, uL0H) * hasLiquidAbove;
        float b0W = clamp(b0 + baseWave, 0.0, 1.0);

        // Layer blending with controlled sharpness
        float w1 = smoothstep(b0W - 1.0/s, b0W + 1.0/s, y);
        float w2 = smoothstep(b1 - 1.0/s, b1 + 1.0/s, y);
        float w3 = smoothstep(b2 - 1.0/s, b2 + 1.0/s, y);

        float baseGrain = noise2(vec2(angle * 4.5 + y * 3.0, y * 11.0));
        vec3 baseCol = mix(uL0Color * 0.80, uL0Color * 1.18 + vec3(0.05), baseGrain);

        vec3 col = mix(baseCol, uL1Color, w1);
        col = mix(col, uL2Color, w2);
        col = mix(col, uL3Color, w3);

        // -86C Dirty Espresso cascading tendrils descending into cold milk
        if (uCascade > 0.01) {
          float tendrilNoise = noise2(vec2(angle * 3.8 + sin(y * 7.0 - uTime * 0.45) * 0.8, y * 6.5 + uTime * 0.25));
          float tendril2 = noise2(vec2(angle * 8.0 - uTime * 0.2, y * 11.0));
          float dripReach = smoothstep(0.15, 0.92, y + (tendrilNoise * 0.55 + tendril2 * 0.25) * uCascade);
          vec3 espressoTendril = mix(vec3(0.42, 0.21, 0.08), vec3(0.14, 0.06, 0.02), tendrilNoise);
          col = mix(col, espressoTendril, dripReach * uCascade * (1.0 - w3) * 0.88);
        }

        // Steam / Frother vortex swirl
        if (uVortex > 0.01) {
          float swirl = sin(angle * 4.0 + length(vLocalPos.xz) * 18.0 - uTime * 9.0 * uVortex);
          col += vec3(0.05) * swirl * uVortex * y;
        }

        // Sparkling tonic rising micro-bubbles
        float alpha = uAlphaMain;
        if (uCarbonation > 0.01 && y < b2) {
          vec2 cell = vec2(angle * 16.0, y * 34.0 - uTime * 2.4);
          vec2 id = floor(cell);
          vec2 f = fract(cell) - 0.5;
          float rnd = hash21(id);
          float rad = length(f - vec2((rnd - 0.5) * 0.4, 0.0));
          float bubble = smoothstep(0.24, 0.08, rad) * step(0.55, rnd);
          col += vec3(0.32, 0.35, 0.36) * bubble * uCarbonation;
          alpha = mix(0.68, 0.94, w2 + bubble * 0.5);
        }

        // Interior dark chocolate ganache cross-hatch drizzle net
        if (uGanacheNet > 0.01) {
          float d1 = abs(sin((angle * 4.5 + y * 9.0) * 3.14159));
          float d2 = abs(sin((angle * 4.5 - y * 9.0) * 3.14159));
          float net = smoothstep(0.16, 0.04, min(d1, d2)) * smoothstep(0.05, 0.2, y) * smoothstep(0.95, 0.72, y);
          col = mix(col, vec3(0.11, 0.05, 0.03), net * uGanacheNet * 0.92);
          alpha = max(alpha, net * 0.96);
        }

        // Subtle rim fresnel & warm cafe specular highlight
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(0.0, abs(dot(viewDir, normalize(vNormalW)))), 2.5);
        col += vec3(0.22, 0.18, 0.14) * fresnel * (0.45 + 0.35 * uFrost);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function createWallDrizzleMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0x239649) },
      uAmount: { value: 0.0 },
      uMode: { value: 0.0 }, // 0 = sauce swirl/drip, 1 = ganache cross-hatch net
      uFill: { value: 0.0 },
      uMeshH: { value: 0.11 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vNormH;
      uniform float uMeshH;

      void main() {
        vNormH = clamp(position.y + 0.5, 0.0, 1.0);
        vec3 pos = position;
        pos.y *= uMeshH;
        vLocalPos = pos;
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      varying float vNormH;

      uniform float uTime;
      uniform vec3 uColor;
      uniform float uAmount;
      uniform float uMode;
      uniform float uFill;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        if (uAmount <= 0.01) discard;
        float y = clamp(vNormH, 0.0, 1.0);
        float angle = atan(vLocalPos.z, vLocalPos.x);
        float topFade = smoothstep(0.86, 0.68, y);

        float pattern = 0.0;
        if (uMode > 0.5) {
          float d1 = abs(sin((angle * 4.5 + y * 9.0) * 3.14159));
          float d2 = abs(sin((angle * 4.5 - y * 9.0) * 3.14159));
          pattern = smoothstep(0.20, 0.05, min(d1, d2)) * smoothstep(0.03, 0.14, y) * topFade;
        } else {
          float n = noise2(vec2(angle * 4.0, y * 5.0));
          float w1 = abs(sin(angle * 2.0 + y * 10.5 + sin(angle * 3.0) * 0.45));
          float w2 = abs(sin(angle * 3.0 - y * 7.2 + 1.15 + n * 0.35));
          float swirl = smoothstep(0.22, 0.05, min(w1, w2 * 1.12)) * topFade;
          float streak = smoothstep(0.62, 0.78, sin(angle * 6.0 + n * 1.8)) * smoothstep(0.76, 0.25, y) * 0.68;
          float collar = smoothstep(0.16, 0.0, y) * 0.48;
          pattern = clamp(max(max(swirl, streak), collar), 0.0, 1.0);
        }

        float intensity = pattern * clamp(uAmount, 0.0, 1.0);
        if (intensity < 0.03) discard;

        // Glossy viscous sauce highlight + gentle blend behind poured drinks
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(0.0, abs(dot(viewDir, normalize(vNormalW)))), 2.2);
        vec3 col = mix(uColor * 0.85, uColor * 1.15 + vec3(0.10), pattern);
        col += vec3(0.20, 0.18, 0.14) * fresnel;

        float submerged = smoothstep(0.0, 0.06, uFill - y);
        float alpha = intensity * mix(0.92, 0.68, submerged);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export class FoamCanvas {
  constructor(size = 512) {
    this.size = size;
    this.canvas = document.createElement('canvas');
    this.canvas.width = size;
    this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
    this.lastUV = null;
    this.clear();
  }

  clear() {
    this.ctx.clearRect(0, 0, this.size, this.size);
    this.lastUV = null;
    this.texture.needsUpdate = true;
  }

  renderBase(style = 'crema') {
    const s = this.size;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, s, s);
    const cx = s / 2;
    const cy = s / 2;

    if (style === 'espresso' || style === 'crema') {
      const g = ctx.createRadialGradient(cx, cy, s * 0.05, cx, cy, s * 0.5);
      g.addColorStop(0, '#c8833e');
      g.addColorStop(0.55, '#9f5b25');
      g.addColorStop(1, '#663412');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      // Tiger-stripe crema speckles
      for (let i = 0; i < 420; i++) {
        const a = i * 2.3999;
        const r = Math.sqrt(i / 420) * s * 0.46;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(65,28,8,0.28)' : 'rgba(235,180,115,0.22)';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2 + (i % 5), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (style === 'microfoam' || style === 'coldfoam' || style === 'mascarpone') {
      const g = ctx.createRadialGradient(cx, cy, s * 0.06, cx, cy, s * 0.5);
      if (style === 'mascarpone') {
        g.addColorStop(0, '#fcf6e4');
        g.addColorStop(0.85, '#f2e6c8');
        g.addColorStop(1, '#dfd0ab');
      } else {
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.75, '#f5efe4');
        g.addColorStop(1, '#e6dac8');
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
      // Subtle microfoam gloss sheen
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.ellipse(cx - s * 0.14, cy - s * 0.14, s * 0.16, s * 0.08, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (style === 'pandan') {
      const g = ctx.createRadialGradient(cx, cy, s * 0.06, cx, cy, s * 0.5);
      g.addColorStop(0, '#d8f5c8');
      g.addColorStop(0.85, '#b6e69e');
      g.addColorStop(1, '#92cb7c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    } else if (style === 'latte_heart') {
      this.renderBase('crema');
      ctx.fillStyle = '#faf5ec';
      ctx.beginPath();
      ctx.moveTo(cx, cy + 120);
      ctx.bezierCurveTo(cx - 170, cy + 20, cx - 140, cy - 135, cx, cy - 45);
      ctx.bezierCurveTo(cx + 140, cy - 135, cx + 170, cy + 20, cx, cy + 120);
      ctx.fill();
    }
    this.texture.needsUpdate = true;
  }

  bloomPourArt(u, v, flow = 0.04, tone = '#faf5ec') {
    const s = this.size;
    const x = Math.max(24, Math.min(s - 24, u * s));
    const y = Math.max(24, Math.min(s - 24, (1 - v) * s));
    const r = s * (0.045 + Math.min(0.14, flow * 1.6));
    const ctx = this.ctx;
    ctx.save();
    const g = ctx.createRadialGradient(x, y, r * 0.12, x, y, r);
    g.addColorStop(0, tone);
    g.addColorStop(0.68, 'rgba(248, 241, 229, 0.72)');
    g.addColorStop(1, 'rgba(248, 241, 229, 0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    // Soft crema halo ring pushed outward by milk stream
    ctx.strokeStyle = 'rgba(92, 46, 18, 0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    this.texture.needsUpdate = true;
  }

  addMilkBloom(amount = 0.5) {
    const s = this.size;
    const cx = s / 2;
    const cy = s / 2;
    const r = s * (0.18 + amount * 0.25);
    const g = this.ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    g.addColorStop(0, 'rgba(252,248,240,0.95)');
    g.addColorStop(0.72, 'rgba(247,240,228,0.75)');
    g.addColorStop(1, 'rgba(247,240,228,0.0)');
    this.ctx.fillStyle = g;
    this.ctx.beginPath();
    this.ctx.arc(cx, cy, r, 0, Math.PI * 2);
    this.ctx.fill();
    this.texture.needsUpdate = true;
  }

  applyStencil(pattern = 'cat') {
    const s = this.size;
    const ctx = this.ctx;
    const cx = s / 2;
    const cy = s / 2;
    ctx.save();
    ctx.fillStyle = 'rgba(58, 28, 13, 0.88)';
    if (pattern === 'heart') {
      ctx.beginPath();
      ctx.moveTo(cx, cy + 95);
      ctx.bezierCurveTo(cx - 145, cy + 10, cx - 115, cy - 115, cx, cy - 35);
      ctx.bezierCurveTo(cx + 115, cy - 115, cx + 145, cy + 10, cx, cy + 95);
      ctx.fill();
    } else if (pattern === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 110);
      ctx.lineTo(cx + 95, cy);
      ctx.lineTo(cx, cy + 110);
      ctx.lineTo(cx - 95, cy);
      ctx.closePath();
      ctx.fill();
    } else if (pattern === 'rosette') {
      for (let i = 0; i < 8; i++) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((i * Math.PI) / 4);
        ctx.beginPath();
        ctx.ellipse(0, -64, 24, 52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      // Cat Face stencil
      ctx.beginPath();
      ctx.arc(cx, cy + 18, 78, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 72, cy - 12);
      ctx.lineTo(cx - 88, cy - 95);
      ctx.lineTo(cx - 18, cy - 48);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + 72, cy - 12);
      ctx.lineTo(cx + 88, cy - 95);
      ctx.lineTo(cx + 18, cy - 48);
      ctx.fill();
    }
    // Fine cocoa powder dust halo
    for (let i = 0; i < 350; i++) {
      const a = (i * 1.73) % (Math.PI * 2);
      const r = 40 + ((i * 29) % 165);
      ctx.fillStyle = 'rgba(65, 32, 16, 0.24)';
      ctx.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3, 3);
    }
    ctx.restore();
    this.texture.needsUpdate = true;
  }

  sprinkleTopping(kind = 'salt') {
    const s = this.size;
    const ctx = this.ctx;
    const cx = s / 2;
    const cy = s / 2;
    for (let i = 0; i < 110; i++) {
      const a = i * 2.39996;
      const r = Math.sqrt(i / 110) * s * 0.38;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (kind === 'salt') {
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#dcecf5';
        ctx.fillRect(x, y, 4 + (i % 4), 3 + (i % 3));
      } else if (kind === 'pistachio') {
        ctx.fillStyle = i % 3 === 0 ? '#74b84b' : (i % 2 === 0 ? '#4e9132' : '#c6d687');
        ctx.beginPath();
        ctx.ellipse(x, y, 5 + (i % 4), 3 + (i % 3), a, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'biscoff') {
        ctx.fillStyle = i % 2 === 0 ? '#a85f27' : '#d28640';
        ctx.beginPath();
        ctx.arc(x, y, 3 + (i % 5), 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'cocoa') {
        ctx.fillStyle = 'rgba(54, 24, 11, 0.45)';
        ctx.beginPath();
        ctx.arc(x, y, 2 + (i % 4), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    this.texture.needsUpdate = true;
  }

  etchAtUV(u, v, color = '#3c1b0a', radius = 9, mode = 'pull') {
    const x = u * this.size;
    const y = (1 - v) * this.size;
    const ctx = this.ctx;
    ctx.save();
    const strokeCol = mode === 'cream' ? '#fffaf0' : color;
    ctx.strokeStyle = strokeCol;
    ctx.fillStyle = strokeCol;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = mode === 'espresso' ? radius * 1.3 : radius * 1.75;

    if (this.lastUV) {
      const lx = this.lastUV.u * this.size;
      const ly = (1 - this.lastUV.v) * this.size;
      const dist = Math.hypot(x - lx, y - ly);
      if (dist < this.size * 0.25) {
        if (mode === 'pull' && dist > 1.5) {
          // Pull-through barista stick drags twin ivory + dark crema ribbons along the normal
          const nx = -(y - ly) / dist;
          const ny = (x - lx) / dist;
          ctx.lineWidth = radius * 1.1;
          ctx.strokeStyle = 'rgba(255, 250, 240, 0.85)';
          ctx.beginPath();
          ctx.moveTo(lx + nx * radius * 0.75, ly + ny * radius * 0.75);
          ctx.lineTo(x + nx * radius * 0.75, y + ny * radius * 0.75);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(64, 30, 12, 0.88)';
          ctx.beginPath();
          ctx.moveTo(lx - nx * radius * 0.55, ly - ny * radius * 0.55);
          ctx.lineTo(x - nx * radius * 0.55, y - ny * radius * 0.55);
          ctx.stroke();
        }
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = radius * 1.25;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(x, y);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    this.lastUV = { u, v };
    this.texture.needsUpdate = true;
  }

  endEtchStroke() {
    this.lastUV = null;
  }
}

export class PuddingWobbleSystem {
  constructor() {
    this.tracked = [];
  }

  createPuddingMesh(radius = 0.028, height = 0.036) {
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(radius, 0.0),
      new THREE.Vector2(radius * 0.92, height * 0.35),
      new THREE.Vector2(radius * 0.78, height * 0.85),
      new THREE.Vector2(radius * 0.65, height),
      new THREE.Vector2(0.0, height),
    ];
    const geo = new THREE.LatheGeometry(pts, 28);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        uTime: { value: 0 },
        uWobble: { value: new THREE.Vector3(0, 0, 0) }, // x tilt, z tilt, vertical squash
        uHeight: { value: height },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying float vH;
        uniform vec3 uWobble;
        uniform float uHeight;

        void main() {
          float h = clamp(position.y / max(0.001, uHeight), 0.0, 1.0);
          vH = h;
          float flex = h * h;
          vec3 pos = position;
          pos.x += uWobble.x * flex * 0.016;
          pos.z += uWobble.y * flex * 0.016;
          pos.y *= (1.0 + uWobble.z * flex * 0.14);
          // Volume conservation radial bulge
          float bulge = 1.0 - uWobble.z * flex * 0.08;
          pos.xz *= bulge;

          vec4 wp = modelMatrix * vec4(pos, 1.0);
          vWorldPos = wp.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying float vH;

        void main() {
          vec3 n = normalize(vNormalW);
          vec3 v = normalize(cameraPosition - vWorldPos);
          vec3 l = normalize(vec3(-0.6, 0.85, 0.35));
          float ndl = max(0.0, dot(n, l));
          vec3 h = normalize(l + v);
          float spec = pow(max(0.0, dot(n, h)), 56.0);
          float fresnel = pow(1.0 - max(0.0, dot(n, v)), 3.0);

          // Custard amber body + dark burnt-caramel glaze on top
          vec3 custard = mix(vec3(0.95, 0.72, 0.28), vec3(0.99, 0.84, 0.44), 0.3 + 0.7 * ndl);
          vec3 caramel = vec3(0.24, 0.07, 0.015);
          float glaze = smoothstep(0.72, 0.88, vH);
          vec3 col = mix(custard, caramel, glaze);
          // Subsurface glow
          col += vec3(0.26, 0.14, 0.02) * (1.0 - glaze) * (0.4 + 0.6 * fresnel);
          col += vec3(1.0, 0.95, 0.85) * spec * 0.9;
          gl_FragColor = vec4(col, mix(0.88, 0.97, glaze));
        }
      `,
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    const state = {
      mesh,
      mat,
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      lastWorldPos: new THREE.Vector3(),
      initialized: false,
      wx: 0,
      wz: 0,
      wy: 0,
      vwx: 0,
      vwz: 0,
      vwy: 0,
    };
    this.tracked.push(state);
    mesh.userData.puddingState = state;
    return mesh;
  }

  impulse(mesh, ix = 0.8, iz = 0.5, iy = -1.2) {
    const st = mesh?.userData?.puddingState;
    if (!st) return;
    st.vwx += ix;
    st.vwz += iz;
    st.vwy += iy;
  }

  update(dt, time) {
    const step = Math.min(dt, 0.033);
    const k = 115.0; // spring stiffness
    const d = 5.2;   // under-damped jelly wobble
    for (const st of this.tracked) {
      if (!st.mesh.visible) continue;
      st.mesh.getWorldPosition(st.pos);
      if (st.initialized && step > 0.0005) {
        const vx = (st.pos.x - st.lastWorldPos.x) / step;
        const vy = (st.pos.y - st.lastWorldPos.y) / step;
        const vz = (st.pos.z - st.lastWorldPos.z) / step;
        const ax = (vx - st.vel.x) / step;
        const ay = (vy - st.vel.y) / step;
        const az = (vz - st.vel.z) / step;
        st.vel.set(vx, vy, vz);
        st.vwx += Math.max(-18, Math.min(18, -ax * 0.25)) * step;
        st.vwz += Math.max(-18, Math.min(18, -az * 0.25)) * step;
        st.vwy += Math.max(-18, Math.min(18, -ay * 0.3)) * step;
      }
      st.lastWorldPos.copy(st.pos);
      st.initialized = true;

      // Damped harmonic integration
      st.vwx += (-k * st.wx - d * st.vwx) * step;
      st.vwz += (-k * st.wz - d * st.vwz) * step;
      st.vwy += (-k * 1.4 * st.wy - d * st.vwy) * step;

      st.wx = Math.max(-1.4, Math.min(1.4, st.wx + st.vwx * step));
      st.wz = Math.max(-1.4, Math.min(1.4, st.wz + st.vwz * step));
      st.wy = Math.max(-1.2, Math.min(1.2, st.wy + st.vwy * step));

      st.mat.uniforms.uTime.value = time;
      st.mat.uniforms.uWobble.value.set(st.wx, st.wz, st.wy);
    }
  }
}
