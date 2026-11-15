import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLiquidVolumeMaterial } from './FluidAndFoamShaders.js';

export class EquipmentManager {
  constructor(world, textures, matRegistry) {
    this.world = world;
    this.scene = world.scene;
    this.tex = textures;
    this.mats = matRegistry;

    this.tools = new Map();
    this.portafilters = [];
    this.pitchers = [];
    this.machine = {};
    this.grinder = {};
    this.scale = {};
    this.activeBeanId = 'house';
    this.activeBeanName = 'House Espresso Blend';
    this.activeStencil = 'cat';

    this._buildEspressoMachine();
    this._buildGrinders();
    this._buildTampingMatAndTools();
    this._buildPortafilters();
    this._buildDigitalScale();
    this._buildMilkPitchers();
    this._buildSpecialtyTools();
  }

  _registerTool(id, mesh, homePos, homeRot, meta = {}) {
    mesh.position.copy(homePos);
    mesh.rotation.copy(homeRot);
    this.scene.add(mesh);
    const tool = {
      id,
      mesh,
      homePos: homePos.clone(),
      homeRot: homeRot.clone(),
      isTool: true,
      ...meta,
    };
    this.tools.set(id, tool);
    this.world.registerInteractive(mesh, {
      kind: 'grab_tool',
      toolId: id,
      tool,
      label: meta.grabLabel ?? `TAP: GRAB ${id.toUpperCase()}`,
    });
    return tool;
  }

  _buildEspressoMachine() {
    const steelMat = new THREE.MeshStandardMaterial({ ...this.tex.getBrushedSteel(1.5, 1), metalness: 0.9, roughness: 0.22 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, metalness: 0.98, roughness: 0.08 });
    const blackMat = new THREE.MeshStandardMaterial({ ...this.tex.getPowderMetal('#17191c'), metalness: 0.5, roughness: 0.45 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a24e, metalness: 0.9, roughness: 0.22 });
    const walnutMat = new THREE.MeshStandardMaterial({ ...this.tex.getWood('walnut', 1, 1), roughness: 0.32 });

    const mGrp = new THREE.Group();
    mGrp.position.set(-0.55, 0.922, -0.08);

    // Main commercial body + side panels + cup warmer deck
    const chassis = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.42, 0.46, 3, 0.02), steelMat);
    chassis.position.set(0, 0.24, -0.02);
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    mGrp.add(chassis);

    for (const sx of [-0.385, 0.385]) {
      const cheek = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.41, 0.44, 3, 0.015), blackMat);
      cheek.position.set(sx, 0.235, -0.02);
      mGrp.add(cheek);
    }

    // Cup warmer rail + stacked pre-warmed white & matte-black cups
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.025, 0.012), chromeMat);
    rail.position.set(0, 0.47, -0.22);
    mGrp.add(rail);
    const porcMat = new THREE.MeshStandardMaterial({ color: 0xf8f4ec, roughness: 0.16 });
    const darkCupMat = new THREE.MeshStandardMaterial({ color: 0x262422, roughness: 0.34 });
    for (let i = 0; i < 6; i++) {
      const mat = i < 3 ? porcMat : darkCupMat;
      const wCup = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.025, 0.055, 18), mat);
      wCup.position.set(-0.28 + i * 0.11, 0.478, -0.10);
      mGrp.add(wCup);
      if (i % 2 === 0) {
        const wCupTop = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.025, 0.055, 18), mat);
        wCupTop.position.set(-0.28 + i * 0.11, 0.518, -0.10);
        mGrp.add(wCupTop);
      }
    }

    // Slotted brushed-stainless drip tray grate (authentic La Specialista / Breville bars)
    const dripTray = new THREE.Mesh(new RoundedBoxGeometry(0.74, 0.045, 0.22, 2, 0.008), steelMat);
    dripTray.position.set(0, 0.025, 0.24);
    dripTray.receiveShadow = true;
    mGrp.add(dripTray);
    const grillCanvas = document.createElement('canvas');
    grillCanvas.width = 256;
    grillCanvas.height = 128;
    const gctx = grillCanvas.getContext('2d');
    gctx.fillStyle = '#c8ced6';
    gctx.fillRect(0, 0, 256, 128);
    gctx.fillStyle = '#181b1f';
    for (let sx = 10; sx < 246; sx += 14) {
      gctx.fillRect(sx, 14, 7, 100);
    }
    const grillTex = new THREE.CanvasTexture(grillCanvas);
    grillTex.colorSpace = THREE.SRGBColorSpace;
    const grill = new THREE.Mesh(
      new THREE.BoxGeometry(0.70, 0.006, 0.19),
      new THREE.MeshStandardMaterial({ map: grillTex, metalness: 0.88, roughness: 0.26 })
    );
    grill.position.set(0, 0.049, 0.24);
    mGrp.add(grill);

    // Chrome top fascia brow molding + flanking rotary selector dials
    const fasciaTrim = new THREE.Mesh(new RoundedBoxGeometry(0.745, 0.016, 0.025, 2, 0.004), chromeMat);
    fasciaTrim.position.set(0, 0.445, 0.205);
    mGrp.add(fasciaTrim);
    for (const dx of [-0.31, -0.085, 0.085]) {
      const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.022, 22), chromeMat);
      dial.rotation.x = Math.PI / 2;
      dial.position.set(dx, 0.355, 0.212);
      const pointer = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.014, 0.005), blackMat);
      pointer.position.set(dx, 0.361, 0.223);
      mGrp.add(dial, pointer);
    }

    // Dual Saturated Chrome Group Heads + Brew Buttons + Work Sockets
    const groupX = [-0.18, 0.18];
    const groups = [];
    for (let i = 0; i < 2; i++) {
      const gx = groupX[i];
      const overhang = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.08, 0.16, 2, 0.012), steelMat);
      overhang.position.set(gx, 0.35, 0.22);
      mGrp.add(overhang);

      const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.048, 0.055, 24), chromeMat);
      bell.position.set(gx, 0.295, 0.275);
      mGrp.add(bell);

      // Warm LED group work light
      const ledRing = new THREE.Mesh(
        new THREE.RingGeometry(0.044, 0.051, 24),
        new THREE.MeshBasicMaterial({ color: 0xffe4b3, side: THREE.DoubleSide })
      );
      ledRing.rotation.x = Math.PI / 2;
      ledRing.position.set(gx, 0.267, 0.275);
      mGrp.add(ledRing);

      // Brew toggle button with LED ring + generous invisible hit collider
      const brewBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 20), brassMat);
      brewBtn.rotation.x = Math.PI / 2;
      brewBtn.position.set(gx, 0.365, 0.302);
      const brewHit = new THREE.Mesh(
        new THREE.SphereGeometry(0.044, 12, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      brewBtn.add(brewHit);
      mGrp.add(brewBtn);
      const brewGlow = new THREE.Mesh(
        new THREE.RingGeometry(0.022, 0.027, 22),
        new THREE.MeshBasicMaterial({ color: 0x3b3f45, side: THREE.DoubleSide })
      );
      brewGlow.position.set(gx, 0.365, 0.311);
      mGrp.add(brewGlow);

      // Group head portafilter Work Socket (clear of front chassis wall)
      const groupWorldPos = new THREE.Vector3(-0.55 + gx, 0.922 + 0.26, -0.08 + 0.275);
      const groupSocket = this.world.registerWorkSocket({
        id: `group_${i}`,
        label: `TAP: LOCK PORTAFILTER IN GROUP ${i + 1}`,
        accepts: ['portafilter'],
        groupIndex: i,
        pos: groupWorldPos,
        ringRadius: 0.036,
        hitRadius: 0.068,
        hitHeight: 0.09,
      });

      // Drip tray Work Socket underneath (clear of front chassis wall)
      const dripWorldPos = new THREE.Vector3(-0.55 + gx, 0.922 + (i === 0 ? 0.072 : 0.052), -0.08 + 0.275);
      const dripSocket = this.world.registerWorkSocket({
        id: `drip_${i}`,
        label: i === 0 ? 'TAP: PLACE CUP ON SCALE (GROUP 1)' : 'TAP: PLACE CUP UNDER GROUP 2',
        accepts: ['vessel'],
        groupIndex: i,
        hasScale: i === 0,
        pos: dripWorldPos,
        ringRadius: 0.04,
        hitRadius: 0.07,
        hitHeight: 0.11,
      });

      this.world.registerInteractive(brewBtn, {
        kind: 'toggle_brew',
        groupIndex: i,
        label: `TAP: START/STOP BREW GROUP ${i + 1}`,
      });

      groups.push({
        index: i,
        brewing: false,
        brewTime: 0,
        yieldGrams: 0,
        brewBtn,
        brewGlow,
        groupSocket,
        dripSocket,
        spoutPos: new THREE.Vector3(-0.55 + gx, 0.922 + 0.215, -0.08 + 0.275),
      });
    }

    // Live Dual-Needle Analog Pressure Gauge (0..12 bar)
    const gaugeCanvas = document.createElement('canvas');
    gaugeCanvas.width = 256;
    gaugeCanvas.height = 256;
    const gaugeTex = new THREE.CanvasTexture(gaugeCanvas);
    gaugeTex.colorSpace = THREE.SRGBColorSpace;
    const gaugeBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.018, 24), chromeMat);
    gaugeBezel.rotation.x = Math.PI / 2;
    gaugeBezel.position.set(0, 0.345, 0.21);
    const gaugeFace = new THREE.Mesh(
      new THREE.CircleGeometry(0.041, 24),
      new THREE.MeshBasicMaterial({ map: gaugeTex })
    );
    gaugeFace.position.set(0, 0.345, 0.22);
    mGrp.add(gaugeBezel, gaugeFace);

    // Digital PID Brew Temp + Shot Timer OLED (93.5°C / 00.0s)
    const pidCanvas = document.createElement('canvas');
    pidCanvas.width = 256;
    pidCanvas.height = 96;
    const pidTex = new THREE.CanvasTexture(pidCanvas);
    pidTex.colorSpace = THREE.SRGBColorSpace;
    const pidMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.11, 0.042),
      new THREE.MeshBasicMaterial({ map: pidTex })
    );
    pidMesh.position.set(0, 0.415, 0.212);
    mGrp.add(pidMesh);

    // Articulated Cool-Touch Chrome Steam Wand (right side of machine)
    const steamPivot = new THREE.Group();
    steamPivot.position.set(0.32, 0.32, 0.18);
    const wandCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.02, -0.08, 0.05),
      new THREE.Vector3(0.03, -0.17, 0.08),
    ]);
    const wandMesh = new THREE.Mesh(new THREE.TubeGeometry(wandCurve, 14, 0.0055, 10, false), chromeMat);
    const rubberSleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0082, 0.0082, 0.048, 12),
      new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.85 })
    );
    rubberSleeve.rotation.set(0.45, 0, -0.18);
    rubberSleeve.position.set(0.014, -0.055, 0.032);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.004, 0.015, 10), chromeMat);
    tip.position.set(0.03, -0.175, 0.08);
    steamPivot.add(wandMesh, rubberSleeve, tip);
    mGrp.add(steamPivot);

    const steamKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.026, 16), walnutMat);
    steamKnob.rotation.x = Math.PI / 2;
    steamKnob.position.set(0.32, 0.37, 0.225);
    steamKnob.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.044, 12, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      )
    );
    mGrp.add(steamKnob);
    this.world.registerInteractive(steamKnob, {
      kind: 'steam_valve',
      holdAction: 'steam',
      label: 'HOLD: STEAM MILK (NEEDS PITCHER)',
    });

    // Steam Pitcher Work Socket beneath the wand
    const steamSocket = this.world.registerWorkSocket({
      id: 'steam_pad',
      label: 'TAP: PLACE PITCHER UNDER STEAM WAND',
      accepts: ['pitcher'],
      pos: new THREE.Vector3(-0.55 + 0.35, 0.922 + 0.052, -0.08 + 0.26),
      ringRadius: 0.045,
      hitRadius: 0.075,
      hitHeight: 0.12,
    });

    // Central Hot-Water Tap
    const hwTap = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.005, 0.06, 10), chromeMat);
    hwTap.position.set(0, 0.26, 0.21);
    mGrp.add(hwTap);

    this.scene.add(mGrp);

    this.machine = {
      root: mGrp,
      groups,
      gaugeCanvas,
      gaugeTex,
      pidCanvas,
      pidTex,
      pressureBar: 0.0,
      steamTemp: 93.5,
      steamDirty: false,
      steamSocket,
      steamTipWorld: new THREE.Vector3(-0.55 + 0.35, 0.922 + 0.145, -0.08 + 0.26),
    };
    this._drawGauge(0);
    this._drawPID(93.5, 0);

    // Damp White Microfiber Towel near steam wand + Group-Head Brush
    const towelMesh = new THREE.Mesh(
      new RoundedBoxGeometry(0.14, 0.018, 0.16, 2, 0.008),
      new THREE.MeshStandardMaterial({ color: 0xf2efe9, roughness: 0.92 })
    );
    this._registerTool('towel_white', towelMesh, new THREE.Vector3(-0.08, 0.932, 0.28), new THREE.Euler(0, 0.2, 0), {
      grabLabel: 'TAP: GRAB STEAM WAND TOWEL',
      useAction: 'wipe_steam',
    });

    const brushGrp = new THREE.Group();
    const brushHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.15, 10), blackMat);
    brushHandle.rotation.z = Math.PI / 2;
    const bristles = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.025, 12), new THREE.MeshStandardMaterial({ color: 0xded7c8, roughness: 0.9 }));
    bristles.position.set(0.065, -0.012, 0);
    brushGrp.add(brushHandle, bristles);
    this._registerTool('group_brush', brushGrp, new THREE.Vector3(-1.02, 0.935, 0.22), new THREE.Euler(0, -0.4, 0), {
      grabLabel: 'TAP: GRAB GROUP CLEANING BRUSH',
      useAction: 'brush_group',
    });
  }

  _drawGauge(bar) {
    const ctx = this.machine.gaugeCanvas.getContext('2d');
    const s = 256;
    const cx = s / 2;
    const cy = s / 2;
    ctx.fillStyle = '#f8f5ec';
    ctx.beginPath();
    ctx.arc(cx, cy, 122, 0, Math.PI * 2);
    ctx.fill();

    // Optimal 9-bar green extraction zone
    ctx.strokeStyle = '#3c9c56';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, 90, Math.PI * 1.15, Math.PI * 1.48);
    ctx.stroke();

    ctx.strokeStyle = '#222';
    ctx.lineWidth = 4;
    for (let i = 0; i <= 12; i += 2) {
      const a = Math.PI * 0.75 + (i / 12) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 82, cy + Math.sin(a) * 82);
      ctx.lineTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102);
      ctx.stroke();
    }
    ctx.fillStyle = '#222';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('BAR', cx, cy + 56);
    ctx.fillText(`${bar.toFixed(1)}`, cx, cy - 32);

    // Needle
    const ang = Math.PI * 0.75 + (Math.min(12, Math.max(0, bar)) / 12) * Math.PI * 1.5;
    ctx.strokeStyle = '#c83428';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * 88, cy + Math.sin(ang) * 88);
    ctx.stroke();

    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    this.machine.gaugeTex.needsUpdate = true;
  }

  _drawPID(temp, timer) {
    const ctx = this.machine.pidCanvas.getContext('2d');
    ctx.fillStyle = '#0c0f12';
    ctx.fillRect(0, 0, 256, 96);
    ctx.fillStyle = '#ff9838';
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${temp.toFixed(1)}°C`, 12, 42);
    ctx.fillStyle = '#6cf0ff';
    ctx.font = 'bold 30px monospace';
    ctx.fillText(`${timer.toFixed(1)}s`, 12, 82);
    this.machine.pidTex.needsUpdate = true;
  }

  _buildGrinders() {
    const steelMat = new THREE.MeshStandardMaterial({ ...this.tex.getBrushedSteel(1, 1), metalness: 0.9, roughness: 0.22 });
    const blackMat = new THREE.MeshStandardMaterial({ ...this.tex.getPowderMetal('#181a1d'), metalness: 0.45, roughness: 0.42 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf2f4f7, metalness: 0.96, roughness: 0.1 });
    const glassMat = this.mats.createGlassMaterial({ color: 0xf7fbff, xrOpacity: 0.25 });
    const beanMat = new THREE.MeshStandardMaterial({ map: this.tex.getCoffeeBeanTexture(), roughness: 0.34 });

    // 1. Breville-style Brushed Steel Hopper Burr Grinder with Backlit Blue LCD (x = -2.35, z = 0.02)
    const gGrp = new THREE.Group();
    gGrp.position.set(-2.35, 0.922, 0.02);
    const base = new THREE.Mesh(new RoundedBoxGeometry(0.19, 0.032, 0.26, 2, 0.01), steelMat);
    base.position.y = 0.016;
    const baseRubber = new THREE.Mesh(new RoundedBoxGeometry(0.165, 0.006, 0.14, 2, 0.004), new THREE.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.88 }));
    baseRubber.position.set(0, 0.034, 0.052);
    const tower = new THREE.Mesh(new RoundedBoxGeometry(0.148, 0.275, 0.165, 3, 0.018), steelMat);
    tower.position.set(0, 0.17, -0.042);
    tower.castShadow = true;
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.032, 24), chromeMat);
    collar.position.set(0, 0.315, -0.042);
    // Side coarseness selector dial + grind setting wheel
    const sideDial = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.018, 20), chromeMat);
    sideDial.rotation.z = Math.PI / 2;
    sideDial.position.set(0.078, 0.215, -0.035);
    // Visible precision steel burr wheel spinning inside throat during grind
    const burrWheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.006, 16),
      new THREE.MeshStandardMaterial({ color: 0xc2c8d0, metalness: 0.94, roughness: 0.28 })
    );
    burrWheel.position.set(0, 0.332, -0.042);
    for (let t = 0; t < 8; t++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.004, 0.003), new THREE.MeshStandardMaterial({ color: 0x808792, metalness: 0.9, roughness: 0.35 }));
      tooth.rotation.y = (t * Math.PI) / 8;
      burrWheel.add(tooth);
    }
    const chute = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.015, 0.075, 16), chromeMat);
    chute.rotation.x = 0.42;
    chute.position.set(0, 0.23, 0.056);

    // Clear smoked acrylic hopper + lid + chrome wire pull ring
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.104, 0.054, 0.195, 24), glassMat);
    hopper.position.set(0, 0.42, -0.042);
    const hopperLid = new THREE.Mesh(new THREE.CylinderGeometry(0.107, 0.107, 0.016, 24), blackMat);
    hopperLid.position.set(0, 0.522, -0.042);
    const lidWireRing = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0028, 8, 16), chromeMat);
    lidWireRing.position.set(0.095, 0.542, -0.042);

    const beanGeo = new THREE.SphereGeometry(0.0065, 8, 6);
    beanGeo.scale(1.4, 0.72, 0.95);
    const hopperBeans = new THREE.InstancedMesh(beanGeo, beanMat, 80);
    const bd = new THREE.Object3D();
    const beanBasePos = [];
    for (let i = 0; i < 80; i++) {
      const a = i * 2.399;
      const r = ((i % 8) / 8) * 0.075;
      const p = new THREE.Vector3(Math.cos(a) * r, 0.34 + Math.floor(i / 10) * 0.018, -0.042 + Math.sin(a) * r);
      beanBasePos.push(p);
      bd.position.copy(p);
      bd.rotation.set(i * 0.5, i * 1.3, 0);
      bd.updateMatrix();
      hopperBeans.setMatrixAt(i, bd.matrix);
    }

    // Backlit Blue LCD Dose Screen
    const lcdBezel = new THREE.Mesh(new RoundedBoxGeometry(0.098, 0.054, 0.012, 2, 0.004), blackMat);
    lcdBezel.position.set(0, 0.298, 0.042);
    lcdBezel.rotation.x = -0.18;
    const doseCanvas = document.createElement('canvas');
    doseCanvas.width = 256;
    doseCanvas.height = 128;
    const doseTex = new THREE.CanvasTexture(doseCanvas);
    doseTex.colorSpace = THREE.SRGBColorSpace;
    const doseScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.086, 0.044),
      new THREE.MeshBasicMaterial({ map: doseTex })
    );
    doseScreen.position.set(0, 0.299, 0.049);
    doseScreen.rotation.x = -0.18;

    // Grind Start Hold Button (clearly above portafilter fork) + generous hit collider + Portafilter Cradle Arms
    const grindBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.021, 0.016, 20), chromeMat);
    grindBtn.rotation.x = Math.PI / 2;
    grindBtn.position.set(0, 0.242, 0.056);
    grindBtn.add(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.042, 12, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      )
    );
    for (const fx of [-0.032, 0.032]) {
      const forkArm = new THREE.Mesh(new RoundedBoxGeometry(0.01, 0.008, 0.068, 2, 0.002), chromeMat);
      forkArm.position.set(fx, 0.115, 0.068);
      gGrp.add(forkArm);
    }

    gGrp.add(base, baseRubber, tower, collar, sideDial, burrWheel, chute, hopper, hopperLid, lidWireRing, hopperBeans, lcdBezel, doseScreen, grindBtn);
    this.scene.add(gGrp);

    // Single-Dose Bellows Grinder beside it (x = -1.96, z = 0.02)
    const sdGrp = new THREE.Group();
    sdGrp.position.set(-1.96, 0.922, 0.02);
    const sdBase = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.03, 0.22, 2, 0.008), blackMat);
    sdBase.position.y = 0.015;
    const sdBody = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.23, 20), blackMat);
    sdBody.rotation.x = 0.28;
    sdBody.position.set(0, 0.145, -0.01);
    const sdBellow = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.065, 20), new THREE.MeshStandardMaterial({ color: 0x222, roughness: 0.85 }));
    sdBellow.position.set(0, 0.275, -0.04);
    sdGrp.add(sdBase, sdBody, sdBellow);
    this.scene.add(sdGrp);

    const forkSocket = this.world.registerWorkSocket({
      id: 'grinder_fork',
      label: 'TAP: PLACE PORTAFILTER ON GRINDER FORK',
      accepts: ['portafilter'],
      pos: new THREE.Vector3(-2.35, 0.922 + 0.115, 0.14),
      ringRadius: 0.036,
      hitRadius: 0.065,
      hitHeight: 0.09,
    });

    this.world.registerInteractive(grindBtn, {
      kind: 'grinder_hold',
      holdAction: 'grind',
      label: 'HOLD: GRIND FRESH BEANS (TARGET 18.5g)',
    });

    this.grinder = {
      root: gGrp,
      baseX: -2.35,
      hopperBeans,
      beanBasePos,
      burrWheel,
      doseCanvas,
      doseTex,
      forkSocket,
      chutePos: new THREE.Vector3(-2.35, 0.922 + 0.20, 0.12),
    };
    this.drawGrinderDisplay(0.0, this.activeBeanName);
  }

  drawGrinderDisplay(grams, beanName) {
    const ctx = this.grinder.doseCanvas.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#0f5fa8');
    grad.addColorStop(1, '#093d73');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 128);
    ctx.strokeStyle = '#4aa8f8';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, 248, 120);
    ctx.fillStyle = grams >= 17.5 && grams <= 19.5 ? '#8affbe' : '#f2f8ff';
    ctx.font = 'bold 46px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${grams.toFixed(1)}g`, 128, 64);
    ctx.fillStyle = '#c8e6ff';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(beanName.slice(0, 20), 128, 102);
    this.grinder.doseTex.needsUpdate = true;
  }

  _buildTampingMatAndTools() {
    const rubberMaps = this.tex.getRubberMat();
    const rubberMat = new THREE.MeshStandardMaterial({ ...rubberMaps, roughness: 0.88 });
    const walnutMat = new THREE.MeshStandardMaterial({ ...this.tex.getWood('walnut', 1, 1), roughness: 0.34 });
    const steelMat = new THREE.MeshStandardMaterial({ ...this.tex.getBrushedSteel(1, 1), metalness: 0.92, roughness: 0.18 });
    const anoBlackMat = new THREE.MeshStandardMaterial({ color: 0x202328, metalness: 0.8, roughness: 0.32 });

    // Black Rubber Tamping Mat (x = -1.52, z = 0.20)
    const mat = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.012, 0.28, 2, 0.005), rubberMat);
    mat.position.set(-1.52, 0.926, 0.20);
    mat.receiveShadow = true;
    this.scene.add(mat);

    this.world.registerWorkSocket({
      id: 'tamp_mat',
      label: 'TAP: PLACE PORTAFILTER ON TAMPING MAT',
      accepts: ['portafilter'],
      pos: new THREE.Vector3(-1.56, 0.934, 0.20),
      ringRadius: 0.04,
      hitRadius: 0.07,
      hitHeight: 0.09,
    });

    // Magnetic Dosing Funnel (+ invisible solid cylinder collider so hollow ring center is clickable)
    const funnelGrp = new THREE.Group();
    const funnel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.031, 0.022, 24, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x262930, metalness: 0.85, roughness: 0.25, side: THREE.DoubleSide })
    );
    const funnelHit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.042, 0.036, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    funnelHit.position.y = 0.008;
    funnelGrp.add(funnel, funnelHit);
    this._registerTool('funnel', funnelGrp, new THREE.Vector3(-1.42, 0.944, 0.14), new THREE.Euler(), {
      grabLabel: 'TAP: GRAB DOSING FUNNEL',
      useAction: 'funnel',
    });

    // WDT Needle Distribution Tool (handle + 6 ultra-fine needles + invisible collider)
    const wdtGrp = new THREE.Group();
    const wdtHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.065, 16), anoBlackMat);
    wdtHandle.position.y = 0.052;
    wdtGrp.add(wdtHandle);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const needle = new THREE.Mesh(new THREE.CylinderGeometry(0.0007, 0.0004, 0.042, 6), steelMat);
      needle.position.set(Math.cos(a) * 0.008, 0.015, Math.sin(a) * 0.008);
      needle.rotation.z = Math.cos(a) * 0.08;
      wdtGrp.add(needle);
    }
    const wdtHit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.095, 12),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    wdtHit.position.y = 0.046;
    wdtGrp.add(wdtHit);
    this._registerTool('wdt', wdtGrp, new THREE.Vector3(-1.37, 0.935, 0.25), new THREE.Euler(), {
      grabLabel: 'TAP: GRAB WDT NEEDLE TOOL',
      useAction: 'wdt',
    });

    // Calibrated Spring-Loaded Tamper (stainless base + walnut handle)
    const tamperGrp = new THREE.Group();
    const tampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.0295, 0.0295, 0.016, 24), steelMat);
    tampBase.position.y = 0.008;
    const tampCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.026, 0.016, 20), steelMat);
    tampCollar.position.y = 0.024;
    const tampHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.013, 0.055, 20), walnutMat);
    tampHandle.position.y = 0.058;
    tamperGrp.add(tampBase, tampCollar, tampHandle);
    this._registerTool('tamper', tamperGrp, new THREE.Vector3(-1.46, 0.934, 0.26), new THREE.Euler(), {
      grabLabel: 'TAP: GRAB CALIBRATED TAMPER',
      useAction: 'tamp',
    });

    // Spinning Gravity Distributor / Leveler
    const levGrp = new THREE.Group();
    const levBase = new THREE.Mesh(new THREE.CylinderGeometry(0.0295, 0.0295, 0.014, 24), steelMat);
    levBase.position.y = 0.007;
    const levCap = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.031, 0.018, 24), anoBlackMat);
    levCap.position.y = 0.023;
    levGrp.add(levBase, levCap);
    this._registerTool('leveler', levGrp, new THREE.Vector3(-1.66, 0.934, 0.26), new THREE.Euler(), {
      grabLabel: 'TAP: GRAB GRAVITY LEVELER',
      useAction: 'level',
    });

    // Dark Grey Microfiber Portafilter Cloth
    const darkCloth = new THREE.Mesh(
      new RoundedBoxGeometry(0.13, 0.014, 0.13, 2, 0.006),
      new THREE.MeshStandardMaterial({ color: 0x3b3e45, roughness: 0.94 })
    );
    this._registerTool('cloth_dark', darkCloth, new THREE.Vector3(-1.82, 0.932, 0.24), new THREE.Euler(0, 0.15, 0), {
      grabLabel: 'TAP: GRAB DARK BASKET CLOTH',
      useAction: 'wipe_basket',
    });
  }

  _buildPortafilters() {
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f9, metalness: 0.98, roughness: 0.08 });
    const walnutMat = new THREE.MeshStandardMaterial({ ...this.tex.getWood('walnut', 1, 1), roughness: 0.32 });
    const groundsMaps = this.tex.getCoffeeGrounds();
    const groundsMat = new THREE.MeshStandardMaterial({ ...groundsMaps, roughness: 0.88 });

    const defs = [
      { id: 'pf_bottomless', label: '58mm Bottomless Portafilter', bottomless: true, pos: new THREE.Vector3(-1.56, 0.938, 0.20), socketId: 'tamp_mat' },
      { id: 'pf_spouted', label: '58mm Spouted Portafilter', bottomless: false, pos: new THREE.Vector3(-1.72, 0.938, 0.14), socketId: null },
    ];

    const chromeBasketMat = new THREE.MeshStandardMaterial({ color: 0xf0f3f7, metalness: 0.96, roughness: 0.14, side: THREE.DoubleSide });
    for (const def of defs) {
      const pfGrp = new THREE.Group();
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.029, 0.028, 24, 1, true), chromeBasketMat);
      basket.position.y = 0.014;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.003, 10, 24), chromeMat);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.028;
      pfGrp.add(basket, rim);

      const filterDisc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.003, 24),
        new THREE.MeshStandardMaterial({ color: 0x9aa2ad, metalness: 0.92, roughness: 0.30 })
      );
      filterDisc.position.y = 0.003;
      pfGrp.add(filterDisc);

      if (!def.bottomless) {
        // Dual spouts beneath recessed floor
        const cupFloor = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.014, 0.006, 20), chromeMat);
        cupFloor.position.y = -0.002;
        pfGrp.add(cupFloor);
        for (const sx of [-0.014, 0.014]) {
          const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.004, 0.018, 10), chromeMat);
          spout.position.set(sx, -0.008, 0);
          spout.rotation.z = sx > 0 ? -0.35 : 0.35;
          pfGrp.add(spout);
        }
      }

      // Ergonomic walnut handle extending toward +Z (barista hand)
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.045, 12), chromeMat);
      neck.rotation.x = Math.PI / 2;
      neck.position.set(0, 0.02, 0.048);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.011, 0.115, 16), walnutMat);
      handle.rotation.x = Math.PI / 2;
      handle.position.set(0, 0.022, 0.12);
      pfGrp.add(neck, handle);

      // Live sandy grounds -> aerated -> compacted espresso puck visuals
      const bedCanvas = document.createElement('canvas');
      bedCanvas.width = 256;
      bedCanvas.height = 256;
      const bedTex = new THREE.CanvasTexture(bedCanvas);
      bedTex.colorSpace = THREE.SRGBColorSpace;
      const bedMat = new THREE.MeshStandardMaterial({
        map: bedTex,
        bumpMap: groundsMat.bumpMap,
        bumpScale: 0.008,
        roughness: 0.92,
      });
      const bedMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0285, 0.028, 0.014, 24), bedMat);
      bedMesh.position.y = 0.012;
      bedMesh.visible = false;

      // Sandy conical mound heaped by grinder before WDT/tamp flattens it
      const moundMesh = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.015, 24, 3), bedMat);
      moundMesh.position.y = 0.024;
      moundMesh.visible = false;
      pfGrp.add(bedMesh, moundMesh);

      // Attachable magnetic funnel visual
      const funnelVisual = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.031, 0.022, 24, 1, true),
        new THREE.MeshStandardMaterial({ color: 0x262930, metalness: 0.85, roughness: 0.25, side: THREE.DoubleSide })
      );
      funnelVisual.position.y = 0.038;
      funnelVisual.visible = false;
      pfGrp.add(funnelVisual);

      pfGrp.position.copy(def.pos);
      this.scene.add(pfGrp);

      const pfState = {
        id: def.id,
        kind: 'portafilter',
        label: def.label,
        bottomless: def.bottomless,
        mesh: pfGrp,
        bedMesh,
        moundMesh,
        bedCanvas,
        bedTex,
        bedMat,
        lastBedSig: '',
        funnelVisual,
        hasFunnel: false,
        doseGrams: 0,
        wdtQuality: 0,
        levelQuality: 0,
        tampProgress: 0, // 0..1
        spent: false,
        dirtyBasket: false,
        beanId: 'house',
        currentSocket: null,
        homePos: def.pos.clone(),
      };

      if (def.socketId) {
        const sock = this.world.workSockets.find((s) => s.id === def.socketId);
        if (sock) {
          sock.occupant = pfState;
          pfState.currentSocket = sock;
        }
      }

      this.portafilters.push(pfState);
      this.world.registerInteractive(pfGrp, {
        kind: 'portafilter',
        entity: pfState,
        label: `TAP: GRAB ${def.label.toUpperCase()}`,
      });
    }
  }

  updatePortafilterBed(pf) {
    if (!pf) return;
    const doseFrac = Math.min(1, pf.doseGrams / 18.5);
    if (pf.doseGrams <= 0.1) {
      pf.bedMesh.visible = false;
      pf.moundMesh.visible = false;
      pf.lastBedSig = '';
      return;
    }

    pf.bedMesh.visible = true;
    const flatFactor = Math.max(pf.wdtQuality * 0.72, pf.tampProgress);
    const moundHeight = doseFrac * (1 - flatFactor);
    pf.moundMesh.visible = !pf.spent && moundHeight > 0.06;
    pf.moundMesh.scale.set(0.65 + doseFrac * 0.35, Math.max(0.05, moundHeight * 1.15), 0.65 + doseFrac * 0.35);
    pf.moundMesh.position.y = 0.017 + moundHeight * 0.005;

    pf.bedMesh.scale.set(1, 0.65 + doseFrac * 0.72 - pf.tampProgress * 0.48, 1);
    pf.bedMesh.position.y = 0.011 + doseFrac * 0.006 - pf.tampProgress * 0.0045;
    pf.bedMat.bumpScale = 0.011 * (1 - pf.tampProgress * 0.78);
    pf.bedMat.roughness = pf.spent ? 0.42 : (0.94 - pf.tampProgress * 0.34);

    // Bucketed canvas redraw so sandy -> WDT -> tamped puck grain texture updates smoothly
    const qDose = Math.round(doseFrac * 10);
    const qWdt = Math.round(pf.wdtQuality * 6);
    const qTamp = Math.round(pf.tampProgress * 6);
    const sig = `${qDose}|${qWdt}|${qTamp}|${pf.spent ? 1 : 0}`;
    if (sig === pf.lastBedSig) return;
    pf.lastBedSig = sig;

    const ctx = pf.bedCanvas.getContext('2d');
    const s = 256;
    const cx = s / 2;
    const cy = s / 2;

    // Base sand color deepens as espresso compresses & saturates
    const bgHex = pf.spent ? '#241108' : pf.tampProgress > 0.75 ? '#351b0e' : '#4a2915';
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, s, s);

    // Individual sandy coffee particles (coarser clumps early, ultra-fine smooth packed grains later)
    const count = 140 + Math.round(doseFrac * 420);
    const grainR = pf.tampProgress > 0.7 ? 1.4 : (pf.wdtQuality > 0.5 ? 2.1 : 3.2);
    for (let i = 0; i < count; i++) {
      const a = i * 2.39996;
      const spread = pf.wdtQuality > 0.4 || pf.tampProgress > 0.3 ? 1.0 : 0.78;
      const r = Math.sqrt((i % 280) / 280) * (s * 0.46 * spread);
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i % 5 === 0) ctx.fillStyle = pf.spent ? '#1b0c05' : '#6b3e22';
      else if (i % 3 === 0) ctx.fillStyle = pf.spent ? '#2c160a' : '#57311a';
      else ctx.fillStyle = pf.spent ? '#200f07' : '#3a1e0e';
      ctx.beginPath();
      ctx.arc(x, y, grainR + ((i % 3) * 0.6) * (1 - pf.tampProgress * 0.65), 0, Math.PI * 2);
      ctx.fill();
    }

    // Concentric WDT needle paths while fluffing
    if (pf.wdtQuality > 0.15 && pf.tampProgress < 0.75) {
      ctx.strokeStyle = 'rgba(110, 66, 36, 0.35)';
      ctx.lineWidth = 2;
      for (let r = 24; r < 110; r += 20) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Crisp stainless tamper rim bevel seal when compressed
    if (pf.tampProgress > 0.75) {
      ctx.strokeStyle = 'rgba(20, 10, 5, 0.65)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, cy, 114, 0, Math.PI * 2);
      ctx.stroke();
    }
    pf.bedTex.needsUpdate = true;
  }

  _buildDigitalScale() {
    const blackMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.42, metalness: 0.25 });
    const scaleGrp = new THREE.Group();
    // Placed right on Group 1 drip tray aligned with drip_0
    scaleGrp.position.set(-0.55 - 0.18, 0.922 + 0.056, -0.08 + 0.275);

    const body = new THREE.Mesh(new RoundedBoxGeometry(0.125, 0.018, 0.14, 2, 0.004), blackMat);
    const pad = new THREE.Mesh(
      new RoundedBoxGeometry(0.11, 0.005, 0.10, 2, 0.003),
      new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.85 })
    );
    pad.position.set(0, 0.011, -0.01);

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const led = new THREE.Mesh(new THREE.PlaneGeometry(0.105, 0.026), new THREE.MeshBasicMaterial({ map: tex }));
    led.rotation.x = -Math.PI / 2;
    led.position.set(0, 0.010, 0.053);

    scaleGrp.add(body, pad, led);
    this.scene.add(scaleGrp);
    this.scale = { canvas, tex, grams: 0, tareOffset: 0 };
    this.drawScale(0.0);
    this.world.registerInteractive(led, { kind: 'tare_scale', label: 'TAP: TARE DIGITAL SCALE' });
  }

  drawScale(grams) {
    this.scale.grams = grams;
    const ctx = this.scale.canvas.getContext('2d');
    ctx.fillStyle = '#070a0d';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#55f3ff';
    ctx.font = 'bold 40px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.max(0, grams).toFixed(1)} g`, 240, 46);
    this.scale.tex.needsUpdate = true;
  }

  _buildMilkPitchers() {
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, metalness: 0.98, roughness: 0.07 });
    const configs = [
      { id: 'pitcher_600', label: '600ml Milk Pitcher', scale: 1.0, pos: new THREE.Vector3(-0.20, 0.974, 0.24), socketId: 'steam_pad' },
      { id: 'pitcher_350', label: '350ml Latte Art Pitcher', scale: 0.84, pos: new THREE.Vector3(0.04, 0.922, 0.24), socketId: null },
    ];

    // Also register resting socket on counter for pitcher 350
    const restSock = this.world.registerWorkSocket({
      id: 'pitcher_rest',
      label: 'TAP: PLACE PITCHER ON COUNTER',
      accepts: ['pitcher'],
      pos: new THREE.Vector3(0.04, 0.924, 0.24),
      ringRadius: 0.04,
      hitRadius: 0.065,
      hitHeight: 0.11,
    });

    for (const cfg of configs) {
      const pGrp = new THREE.Group();
      const s = cfg.scale;
      const pts = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.044 * s, 0.0),
        new THREE.Vector2(0.046 * s, 0.02),
        new THREE.Vector2(0.038 * s, 0.105 * s),
        new THREE.Vector2(0.041 * s, 0.112 * s),
        new THREE.Vector2(0.039 * s, 0.112 * s),
        new THREE.Vector2(0.036 * s, 0.102 * s),
        new THREE.Vector2(0.042 * s, 0.01),
        new THREE.Vector2(0.0, 0.01),
      ];
      const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), chromeMat);
      body.castShadow = true;

      // Pinched pouring beak + flat welded strap handle (Motta/Fellow silhouette)
      const spout = new THREE.Mesh(
        new THREE.CylinderGeometry(0.011 * s, 0.004 * s, 0.026 * s, 12, 1, true, -0.9, 1.8),
        chromeMat
      );
      spout.rotation.set(-0.75, Math.PI, 0);
      spout.position.set(0, 0.105 * s, -0.039 * s);
      const handleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.092 * s, 0.036 * s),
        new THREE.Vector3(0, 0.090 * s, 0.068 * s),
        new THREE.Vector3(0, 0.056 * s, 0.068 * s),
        new THREE.Vector3(0, 0.026 * s, 0.043 * s),
      ]);
      const handle = new THREE.Mesh(new THREE.TubeGeometry(handleCurve, 16, 0.0042 * s, 8, false), chromeMat);
      pGrp.add(body, spout, handle);

      // Dynamic internal milk + vortex foam shader volume (unit height 1.0 scaled via uMeshH)
      const pLiqH = 0.095 * s;
      const liqMat = createLiquidVolumeMaterial();
      liqMat.uniforms.uMeshH.value = pLiqH;
      liqMat.uniforms.uL1Color.value.setHex(0xf8f4ec);
      liqMat.uniforms.uL3Color.value.setHex(0xffffff);
      liqMat.uniforms.uL1H.value = 0.8;
      liqMat.uniforms.uL3H.value = 0.2;
      const liqMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * s, 0.040 * s, 1.0, 24), liqMat);
      liqMesh.position.y = 0.006 + pLiqH * 0.5;
      liqMesh.visible = false;
      pGrp.add(liqMesh);

      const sock = cfg.socketId ? this.world.workSockets.find((w) => w.id === cfg.socketId) : restSock;
      pGrp.position.copy(sock.pos);
      this.scene.add(pGrp);

      const pState = {
        id: cfg.id,
        kind: 'pitcher',
        label: cfg.label,
        mesh: pGrp,
        liqMesh,
        liqMat,
        fill: 0.0, // 0..1
        milkType: null, // 'whole' | 'oat' | 'seasalt' | 'pandan'
        tempC: 6.0,
        foamAmount: 0.0, // 0..1 (steamed microfoam or frothed cold foam)
        dirty: false,
        currentSocket: sock,
      };
      sock.occupant = pState;
      this.pitchers.push(pState);
      this.world.registerInteractive(pGrp, {
        kind: 'pitcher',
        entity: pState,
        label: `TAP: GRAB ${cfg.label.toUpperCase()}`,
      });
    }
  }

  _buildSpecialtyTools() {
    const blackMat = new THREE.MeshStandardMaterial({ ...this.tex.getPowderMetal('#1a1c20'), metalness: 0.65, roughness: 0.35 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fa, metalness: 0.96, roughness: 0.09 });
    const walnutMat = new THREE.MeshStandardMaterial({ ...this.tex.getWood('walnut', 1, 1), roughness: 0.35 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a24e, metalness: 0.9, roughness: 0.22 });

    // Electric Gooseneck Pour-Over Kettle Base (Fellow Stagg EKG silhouette, x = 0.84, z = -0.04 — clear of tall glasses)
    const kBase = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.022, 0.18, 2, 0.008), blackMat);
    kBase.position.set(0.84, 0.932, -0.04);
    const kBaseDial = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.012, 18), blackMat);
    kBaseDial.position.set(0.895, 0.945, 0.025);
    const kBaseRing = new THREE.Mesh(new THREE.RingGeometry(0.015, 0.017, 18), brassMat);
    kBaseRing.rotation.x = -Math.PI / 2;
    kBaseRing.position.set(0.895, 0.946, 0.025);
    this.scene.add(kBase, kBaseDial, kBaseRing);
    const kSocket = this.world.registerWorkSocket({
      id: 'kettle_base',
      label: 'TAP: RETURN GOOSENECK KETTLE TO BASE',
      accepts: ['kettle'],
      pos: new THREE.Vector3(0.84, 0.944, -0.04),
      ringRadius: 0.05,
      hitRadius: 0.08,
      hitHeight: 0.10,
    });

    const kettleGrp = new THREE.Group();
    const kProfile = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.064, 0.0),
      new THREE.Vector2(0.065, 0.025),
      new THREE.Vector2(0.056, 0.095),
      new THREE.Vector2(0.046, 0.132),
      new THREE.Vector2(0.043, 0.132),
      new THREE.Vector2(0.043, 0.125),
    ];
    const kBody = new THREE.Mesh(new THREE.LatheGeometry(kProfile, 28), blackMat);
    kBody.castShadow = true;
    const kLid = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, 0.008, 24), blackMat);
    kLid.position.y = 0.130;
    const kKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.014, 14), walnutMat);
    kKnob.position.y = 0.141;
    const gooseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.022, -0.062),
      new THREE.Vector3(0, 0.055, -0.094),
      new THREE.Vector3(0, 0.108, -0.108),
      new THREE.Vector3(0, 0.138, -0.132),
      new THREE.Vector3(0, 0.143, -0.144),
    ]);
    const kSpout = new THREE.Mesh(new THREE.TubeGeometry(gooseCurve, 20, 0.0052, 10, false), blackMat);
    const kHandleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.115, 0.048),
      new THREE.Vector3(0, 0.122, 0.094),
      new THREE.Vector3(0, 0.046, 0.104),
      new THREE.Vector3(0, 0.028, 0.088),
    ]);
    const kHandle = new THREE.Mesh(new THREE.TubeGeometry(kHandleCurve, 18, 0.0075, 10, false), blackMat);
    kettleGrp.add(kBody, kLid, kKnob, kSpout, kHandle);
    this._registerTool('kettle', kettleGrp, kSocket.pos, new THREE.Euler(), {
      grabLabel: 'TAP: GRAB GOOSENECK KETTLE (93°C)',
      useAction: 'pour_water',
    });

    // High-RPM Handheld Cold-Foam Frother Wand (x = 1.24, z = 0.16)
    const frotherGrp = new THREE.Group();
    const fStand = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.014, 18), blackMat);
    fStand.position.set(1.24, 0.928, 0.16);
    this.scene.add(fStand);

    const fHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.10, 16), blackMat);
    fHandle.position.y = 0.14;
    const fShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.095, 8), chromeMat);
    fShaft.position.y = 0.055;
    const fWhisk = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0022, 8, 18), chromeMat);
    fWhisk.rotation.x = Math.PI / 2;
    fWhisk.position.y = 0.008;
    const whiskSpinGrp = new THREE.Group();
    whiskSpinGrp.add(fShaft, fWhisk);
    frotherGrp.add(fHandle, whiskSpinGrp);
    this._registerTool('frother', frotherGrp, new THREE.Vector3(1.24, 0.936, 0.16), new THREE.Euler(), {
      grabLabel: 'TAP: GRAB COLD-FOAM FROTHER WAND',
      useAction: 'froth',
      whiskSpinGrp,
    });

    // Wooden Latte Art Etching Pen (x = 1.54, z = 0.27 — clear sightline from Serving Pass) + 3-Ink Etch Palette
    const penGrp = new THREE.Group();
    const penBody = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0055, 0.145, 12), walnutMat);
    penBody.rotation.x = Math.PI / 2;
    const penTip = new THREE.Mesh(new THREE.ConeGeometry(0.004, 0.026, 10), chromeMat);
    penTip.rotation.x = -Math.PI / 2;
    penTip.position.z = -0.084;
    const penHit = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.045, 0.065),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    penGrp.add(penBody, penTip, penHit);
    this._registerTool('etch_pen', penGrp, new THREE.Vector3(1.54, 0.936, 0.27), new THREE.Euler(0, 0.25, 0), {
      grabLabel: 'TAP: GRAB WOODEN ETCHING PEN',
      useAction: 'etch',
    });

    const paletteGrp = new THREE.Group();
    paletteGrp.position.set(1.54, 0.925, 0.18);
    const palMat = new THREE.MeshStandardMaterial({ color: 0xf8f4ec, roughness: 0.16 });
    const palBase = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.006, 20), palMat);
    paletteGrp.add(palBase);
    const inkColors = [0xc98a4a, 0x3b1a0a, 0xfaf5eb];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const well = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0085, 0.0075, 0.003, 14),
        new THREE.MeshStandardMaterial({ color: inkColors[i], roughness: 0.35 })
      );
      well.position.set(Math.cos(a) * 0.015, 0.004, Math.sin(a) * 0.015);
      paletteGrp.add(well);
    }
    this.scene.add(paletteGrp);
    this.world.registerInteractive(paletteGrp, {
      kind: 'cycle_etch_mode',
      label: 'TAP: GANTI TINTA ETCH PEN (PULL / ESPRESSO / CREAM)',
    });

    // Brass Cocoa Stencil Selector (cycles Cat -> Heart -> Diamond -> Rosette) + Stainless Cocoa Shaker
    const stencilDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.003, 24), brassMat);
    stencilDisc.position.set(1.70, 0.926, 0.12);
    this.scene.add(stencilDisc);
    this.world.registerInteractive(stencilDisc, {
      kind: 'cycle_stencil',
      label: 'TAP: CYCLE STENCIL (CAT / HEART / DIAMOND / ROSETTE)',
    });

    const shakerGrp = new THREE.Group();
    const sBody = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.085, 20), chromeMat);
    sBody.position.y = 0.042;
    const sCap = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.018, 20), chromeMat);
    sCap.position.y = 0.09;
    shakerGrp.add(sBody, sCap);
    this._registerTool('cocoa_shaker', shakerGrp, new THREE.Vector3(1.70, 0.926, 0.24), new THREE.Euler(), {
      grabLabel: 'TAP: GRAB COCOA POWDER SHAKER',
      useAction: 'cocoa_stencil',
    });
  }

  update(dt, time, state) {
    // Grinder vibration, helical vortex bean feed, & burr rotation when active
    if (state.isGrinding) {
      this.grinder.root.position.x = this.grinder.baseX + Math.sin(time * 72) * 0.0024;
      if (this.grinder.burrWheel) {
        this.grinder.burrWheel.rotation.y += dt * 26.0;
      }
      const bd = new THREE.Object3D();
      for (let i = 0; i < this.grinder.beanBasePos.length; i++) {
        const bp = this.grinder.beanBasePos[i];
        const swirlA = time * 3.4 + i * 0.4;
        const funnelPull = ((time * 0.08 + i * 0.01) % 0.042);
        const radScale = Math.max(0.28, 1.0 - funnelPull * 9.0);
        bd.position.set(
          bp.x * radScale + Math.cos(swirlA) * 0.004,
          bp.y - funnelPull,
          (bp.z + 0.04) * radScale - 0.04 + Math.sin(swirlA) * 0.004
        );
        bd.rotation.set(time * 5.2 + i, swirlA, time * 3.1);
        bd.updateMatrix();
        this.grinder.hopperBeans.setMatrixAt(i, bd.matrix);
      }
      this.grinder.hopperBeans.instanceMatrix.needsUpdate = true;
    } else {
      this.grinder.root.position.x = this.grinder.baseX;
    }

    // Machine 9.0 bar pressure gauge & shot timer
    const g0 = this.machine.groups[0];
    const g1 = this.machine.groups[1];
    const anyBrew = g0.brewing || g1.brewing;
    const targetBar = anyBrew ? 9.0 : 0.2;
    this.machine.pressureBar += (targetBar - this.machine.pressureBar) * Math.min(1, dt * 4.5);
    this._drawGauge(this.machine.pressureBar + (anyBrew ? Math.sin(time * 18) * 0.06 : 0));

    const activeG = g0.brewing ? g0 : g1;
    this._drawPID(this.machine.steamTemp, activeG.brewTime);

    for (const g of this.machine.groups) {
      g.brewGlow.material.color.setHex(g.brewing ? 0x5eff9a : 0x3b3f45);
    }

    // Frother high-RPM spin
    const frother = this.tools.get('frother');
    if (frother && state.isFrothing) {
      frother.whiskSpinGrp.rotation.y += dt * 48.0;
    }

    // Update milk pitcher shaders
    for (const p of this.pitchers) {
      p.liqMesh.visible = p.fill > 0.01;
      if (p.liqMesh.visible) {
        const expand = 1.0 + p.foamAmount * 0.34;
        p.liqMat.uniforms.uTime.value = time;
        p.liqMat.uniforms.uFill.value = Math.min(0.98, p.fill * expand);
        p.liqMat.uniforms.uVortex.value = state.activePitcher === p && (state.isSteaming || state.isFrothing) ? 1.0 : 0.0;
        p.liqMat.uniforms.uL1H.value = Math.max(0.1, 1.0 - p.foamAmount * 0.55);
        p.liqMat.uniforms.uL3H.value = p.foamAmount * 0.55;
        if (p.milkType === 'pandan') {
          p.liqMat.uniforms.uL1Color.value.setHex(0xb8eba0);
          p.liqMat.uniforms.uL3Color.value.setHex(0xd6f7c6);
        } else if (p.milkType === 'oat') {
          p.liqMat.uniforms.uL1Color.value.setHex(0xede2cf);
          p.liqMat.uniforms.uL3Color.value.setHex(0xf9f3e7);
        } else {
          p.liqMat.uniforms.uL1Color.value.setHex(0xf8f4ec);
          p.liqMat.uniforms.uL3Color.value.setHex(0xffffff);
        }
      }
    }
  }
}
