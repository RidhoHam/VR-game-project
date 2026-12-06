import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createLiquidVolumeMaterial, createWallDrizzleMaterial, FoamCanvas } from './FluidAndFoamShaders.js';

export class IngredientsSystem {
  constructor(world, equip, textures, matRegistry, puddingSys) {
    this.world = world;
    this.scene = world.scene;
    this.equip = equip;
    this.tex = textures;
    this.mats = matRegistry;
    this.puddingSys = puddingSys;

    this.vessels = [];
    this.prepSockets = [];
    this.streamMesh = null;
    this.steamParticles = null;
    this.grindParticles = null;

    this._buildPrepSockets();
    this._buildVessels();
    this._buildFridgeContents();
    this._buildSyrupAndGarnishBar();
    this._buildFxMeshes();
  }

  _buildPrepSockets() {
    const defs = [
      { id: 'prep_cold', label: 'TAP: PLACE GLASS AT COLD-BAR', pos: new THREE.Vector3(1.06, 0.924, 0.22) },
      { id: 'prep_garnish', label: 'TAP: PLACE CUP AT ETCHING & GARNISH PAD', pos: new THREE.Vector3(1.56, 0.924, 0.06) },
      { id: 'prep_frost', label: 'TAP: PLACE GLASS ON ESPRESSO PREP MAT', pos: new THREE.Vector3(0.38, 0.924, 0.04) },
    ];
    for (const d of defs) {
      this.prepSockets.push(
        this.world.registerWorkSocket({
          id: d.id,
          label: d.label,
          accepts: ['vessel'],
          pos: d.pos,
          ringRadius: 0.042,
          hitRadius: 0.075,
          hitHeight: 0.13,
        })
      );
    }
  }

  _createVessel(cfg) {
    const grp = new THREE.Group();
    const glassMat = this.mats.createGlassMaterial({ color: cfg.frosted ? 0xe5f4ff : 0xf7fbff, roughness: cfg.frosted ? 0.24 : 0.04 });
    const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.16, metalness: 0.04 });

    let outerMesh;
    let rTop = cfg.rTop;
    let rBot = cfg.rBot;
    let h = cfg.height;

    if (cfg.style === 'ceramic') {
      const pts = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(rBot, 0),
        new THREE.Vector2(rTop, h),
        new THREE.Vector2(rTop - 0.004, h),
        new THREE.Vector2(rBot - 0.004, 0.008),
        new THREE.Vector2(0, 0.008),
      ];
      outerMesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), ceramicMat);
      outerMesh.castShadow = true;
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 10, 18, Math.PI * 1.15), ceramicMat);
      handle.rotation.z = -Math.PI / 2;
      handle.position.set(rTop + 0.004, h * 0.56, 0);
      grp.add(outerMesh, handle);
    } else {
      const pts = [
        new THREE.Vector2(0, 0),
        new THREE.Vector2(rBot, 0),
        new THREE.Vector2(rTop, h),
        new THREE.Vector2(rTop - 0.0025, h),
        new THREE.Vector2(rBot - 0.003, 0.009),
        new THREE.Vector2(0, 0.009),
      ];
      outerMesh = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), glassMat);
      outerMesh.castShadow = true;
      outerMesh.renderOrder = 6;
      grp.add(outerMesh);

      if (cfg.frosted) {
        // Ice crystal frost rim + crisp frosted lip ring & easy-grab collider on -86°C borosilicate glass
        const frostRim = new THREE.Mesh(
          new THREE.CylinderGeometry(rTop + 0.001, rBot + 0.001, h * 0.85, 24, 1, true),
          new THREE.MeshStandardMaterial({
            color: 0xecf8ff,
            emissive: 0x1e4e68,
            emissiveIntensity: 0.28,
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
            roughness: 0.72,
            side: THREE.DoubleSide,
          })
        );
        frostRim.position.y = h * 0.44;
        frostRim.renderOrder = 5;
        grp.add(frostRim);

        const topFrostRing = new THREE.Mesh(
          new THREE.TorusGeometry(rTop, 0.0022, 8, 24),
          new THREE.MeshStandardMaterial({ color: 0xf4fbff, emissive: 0x4bc5e8, emissiveIntensity: 0.35, roughness: 0.45 })
        );
        topFrostRing.rotation.x = Math.PI / 2;
        topFrostRing.position.y = h;
        grp.add(topFrostRing);

        // Generous invisible collider so grabbing frosted glass inside the open cryo tray is effortless
        const grabHit = new THREE.Mesh(
          new THREE.CylinderGeometry(rTop + 0.012, rBot + 0.012, h + 0.025, 16),
          new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
        );
        grabHit.position.y = h * 0.52;
        grp.add(grabHit);
      }
    }

    // Dynamic Layered Liquid Volume (unit height 1.0 scaled inside shader via uMeshH)
    const liqH = h * 0.86;
    const liqMat = createLiquidVolumeMaterial();
    liqMat.uniforms.uMeshH.value = liqH;
    const liqGeo = new THREE.CylinderGeometry(rTop * 0.89, rBot * 0.87, 1.0, 28, 12);
    const liqMesh = new THREE.Mesh(liqGeo, liqMat);
    liqMesh.position.y = 0.011 + liqH * 0.5;
    liqMesh.renderOrder = 1;
    liqMesh.visible = false;
    grp.add(liqMesh);

    // Interior Cup-Wall Sauce Swirl & Drizzle Overlay (Pistachio, Ube, Ganache, Vanilla)
    const wallDrizzleMat = createWallDrizzleMaterial();
    wallDrizzleMat.uniforms.uMeshH.value = liqH;
    const wallDrizzleMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop * 0.905, rBot * 0.885, 1.0, 24, 1, true),
      wallDrizzleMat
    );
    wallDrizzleMesh.position.y = 0.011 + liqH * 0.5;
    wallDrizzleMesh.renderOrder = 2;
    wallDrizzleMesh.visible = false;
    grp.add(wallDrizzleMesh);

    // Top Dynamic Foam Canvas Cap (for crema, microfoam, stencils, and freehand etching)
    const foamCanvas = new FoamCanvas(512);
    const foamGeo = new THREE.CircleGeometry(rTop * 0.89, 28);
    const foamMat = new THREE.MeshStandardMaterial({
      map: foamCanvas.texture,
      roughness: 0.55,
      metalness: 0.02,
      transparent: false,
    });
    const foamCap = new THREE.Mesh(foamGeo, foamMat);
    foamCap.rotation.x = -Math.PI / 2;
    foamCap.position.y = h * 0.82;
    foamCap.renderOrder = 2;
    foamCap.visible = false;
    grp.add(foamCap);

    // Optional attachments mounted on top/inside of drink
    const iceGroup = new THREE.Group();
    const cubeMat = this.mats.createIceMaterial();
    const cubeGeo = new RoundedBoxGeometry(0.024, 0.024, 0.024, 2, 0.003);
    for (let i = 0; i < 4; i++) {
      const c = new THREE.Mesh(cubeGeo, cubeMat);
      c.position.set(((i % 2) - 0.5) * 0.022, 0.025 + Math.floor(i / 2) * 0.026, ((i % 3) - 1) * 0.012);
      c.rotation.set(i * 0.4, i * 0.7, i * 0.2);
      c.visible = false;
      iceGroup.add(c);
    }
    grp.add(iceGroup);

    // 3D Bear/Cat Foam Sculpture attachment
    const bearGrp = new THREE.Group();
    const bearMat = new THREE.MeshStandardMaterial({ color: 0xfbf7ef, roughness: 0.65 });
    const bHead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 18, 14), bearMat);
    const bEarL = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 10), bearMat);
    bEarL.position.set(-0.015, 0.018, 0);
    const bEarR = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 10), bearMat);
    bEarR.position.set(0.015, 0.018, 0);
    const bSnout = new THREE.Mesh(new THREE.SphereGeometry(0.009, 12, 10), bearMat);
    bSnout.scale.set(1.1, 0.85, 0.85);
    bSnout.position.set(0, -0.003, 0.018);
    bearGrp.add(bHead, bEarL, bEarR, bSnout);
    bearGrp.position.set(0, h * 0.90, 0);
    bearGrp.visible = false;
    grp.add(bearGrp);

    // Whole Wobbling Caramel Flan Pudding attachment
    const puddingMesh = this.puddingSys.createPuddingMesh(rTop * 0.68, 0.036);
    puddingMesh.position.set(0, h * 0.83, 0);
    puddingMesh.visible = false;
    grp.add(puddingMesh);

    // Ladyfinger Biscuit attachment
    const ladyMat = new THREE.MeshStandardMaterial({ map: this.tex.getPastryTexture('ladyfinger'), roughness: 0.78 });
    const ladyfinger = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.085, 0.012, 2, 0.005), ladyMat);
    ladyfinger.position.set(rTop * 0.45, h * 0.96, 0);
    ladyfinger.rotation.z = -0.35;
    ladyfinger.visible = false;
    grp.add(ladyfinger);

    // Citrus Orange/Lime Slice attachment
    const citrus = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.005, 18),
      new THREE.MeshStandardMaterial({ color: 0xff8c1a, roughness: 0.28, transparent: true, opacity: 0.92 })
    );
    citrus.rotation.z = 0.65;
    citrus.position.set(-rTop * 0.52, h * 0.88, 0);
    citrus.visible = false;
    grp.add(citrus);

    // Biscoff Whole Cookie attachment
    const biscoff = new THREE.Mesh(
      new RoundedBoxGeometry(0.038, 0.052, 0.007, 2, 0.002),
      new THREE.MeshStandardMaterial({ map: this.tex.getPastryTexture('biscoff'), roughness: 0.75 })
    );
    biscoff.position.set(rTop * 0.5, h * 0.92, -0.01);
    biscoff.rotation.z = -0.28;
    biscoff.visible = false;
    grp.add(biscoff);

    const state = {
      id: cfg.id,
      kind: 'vessel',
      style: cfg.style,
      frosted: !!cfg.frosted,
      label: cfg.label,
      mesh: grp,
      height: h,
      rTop,
      liqMesh,
      liqMat,
      wallDrizzleMesh,
      wallDrizzleMat,
      foamCap,
      foamCanvas,
      iceGroup,
      bearGrp,
      puddingMesh,
      ladyfinger,
      citrus,
      biscoff,
      currentSocket: null,
      phys: { sloshX: 0, sloshZ: 0, velX: 0, velZ: 0, vortex: 0, stirPhase: 0 },
      contents: {
        baseSauce: null, // 'pistachio' | 'ganache' | 'ube' | 'mascarpone' | 'vanilla'
        baseAmount: 0,
        milkType: null, // 'cryo86' | 'whole' | 'oat' | 'tonic' | 'water'
        milkAmount: 0,
        espressoGrams: 0,
        foamAmount: 0,
        foamType: null, // 'microfoam' | 'stiff' | 'seasalt' | 'pandan' | 'mascarpone'
        hasIce: false,
        hasGanacheNet: false,
        hasBear: false,
        hasEtching: false,
        hasStencil: null,
        hasPudding: false,
        hasLadyfinger: false,
        hasCitrus: false,
        hasBiscoff: false,
        toppings: new Set(), // 'salt', 'pistachio', 'biscoff', 'cocoa'
        beanId: null,
      },
    };

    if (cfg.frosted) {
      // -86°C frosted glass comes pre-chilled with cryo -86°C milk
      state.contents.milkType = 'cryo86';
      state.contents.milkAmount = 0.58;
    }

    this.vessels.push(state);
    this.world.registerInteractive(grp, {
      kind: 'vessel',
      entity: state,
      label: `TAP: GRAB ${cfg.label.toUpperCase()}`,
    });
    // Also register foamCap explicitly so etching pen hits UV coordinates directly!
    this.world.registerInteractive(foamCap, {
      kind: 'foam_surface',
      vessel: state,
      label: 'HOLD + MOVE: ETCH LATTE ART ON FOAM',
    });

    return state;
  }

  _buildVessels() {
    // 2 Tall Clear Borosilicate Glasses on Cold-Bar / Prep sockets
    const g1 = this._createVessel({
      id: 'glass_tall_1',
      label: 'Tall Borosilicate Glass',
      style: 'glass',
      rTop: 0.039,
      rBot: 0.031,
      height: 0.138,
    });
    const coldSock = this.prepSockets[0];
    g1.mesh.position.copy(coldSock.pos);
    g1.currentSocket = coldSock;
    coldSock.occupant = g1;
    this.scene.add(g1.mesh);

    const g2 = this._createVessel({
      id: 'glass_tall_2',
      label: 'Tall Borosilicate Glass',
      style: 'glass',
      rTop: 0.039,
      rBot: 0.031,
      height: 0.138,
    });
    const frostSock = this.prepSockets[2];
    g2.mesh.position.copy(frostSock.pos);
    g2.currentSocket = frostSock;
    frostSock.occupant = g2;
    this.scene.add(g2.mesh);

    // 2 Ceramic Cappuccino Cups near Garnish Pass
    const c1 = this._createVessel({
      id: 'cup_cap_1',
      label: 'Ceramic Cappuccino Cup',
      style: 'ceramic',
      rTop: 0.046,
      rBot: 0.030,
      height: 0.078,
    });
    const garnSock = this.prepSockets[1];
    c1.mesh.position.copy(garnSock.pos);
    c1.currentSocket = garnSock;
    garnSock.occupant = c1;
    this.scene.add(c1.mesh);

    // 2x Sub-Zero -86°C Frosted Glasses inside the Cryo Drawer!
    const cryoDrawer = this.world.animatedParts.cryoDrawer.mesh;
    for (let i = 0; i < 2; i++) {
      const fg = this._createVessel({
        id: `glass_cryo_${i}`,
        label: '-86°C Frosted Milk Glass',
        style: 'glass',
        frosted: true,
        rTop: 0.036,
        rBot: 0.029,
        height: 0.108,
      });
      fg.mesh.position.set(-0.11 + i * 0.22, -0.048, 0.02);
      fg.inCryoDrawer = true;
      cryoDrawer.add(fg.mesh);
    }
  }

  _buildFridgeContents() {
    const tonicGlassMat = this.mats.createGlassMaterial({ color: 0xc2f0e8, xrOpacity: 0.42 });
    const whiteCapMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.35 });

    const shelfY = 0.416;
    const items = [
      { id: 'jug_whole', shape: 'jug', label: 'Whole Milk (-4°C)', title: 'WHOLE MILK', sub: '-4°C Fresh 3.8%', accent: '#c93a3a', bg: '#f7f9fc', bodyHex: 0xf6f3ea, capHex: 0xc93a3a, x: -1.24, type: 'whole', kind: 'bottle_milk' },
      { id: 'carton_oat', shape: 'carton', label: 'Barista Oat Milk', title: 'OAT MILK', sub: 'Barista Edition', accent: '#6d9b4c', bg: '#f5ebd6', bodyHex: 0xf2e7cf, capHex: 0x6d9b4c, x: -1.06, type: 'oat', kind: 'bottle_milk' },
      { id: 'carton_seasalt', shape: 'carton', label: 'Sea-Salt Cream Base', title: 'SEA SALT', sub: 'Cream Base', accent: '#4f9dc8', bg: '#edf6fb', bodyHex: 0xebf4fa, capHex: 0x4f9dc8, x: -0.84, type: 'seasalt', kind: 'bottle_milk' },
      { id: 'bottle_tonic', shape: 'tonic', label: 'Sparkling Tonic Water', title: 'TONIC', sub: 'Sparkling Water', accent: '#26b39b', bg: '#eefaf7', bodyHex: 0xc2f0e8, capHex: 0xd8a84a, x: -0.66, type: 'tonic', kind: 'bottle_tonic' },
    ];

    for (const it of items) {
      const grp = this._createFridgeVesselMesh(it, tonicGlassMat, whiteCapMat);
      this.equip._registerTool(it.id, grp, new THREE.Vector3(it.x, shelfY, 0.30), new THREE.Euler(), {
        grabLabel: `TAP: GRAB ${it.label.toUpperCase()}`,
        pourIngredient: it.type,
        useAction: it.kind === 'bottle_tonic' ? 'pour_tonic' : 'pour_milk_raw',
      });
    }
  }

  _createFridgeVesselMesh(it, tonicGlassMat, whiteCapMat) {
    const grp = new THREE.Group();
    const labelTex = this.tex.getLabelTexture(it.title, it.sub, it.accent, it.bg);
    const labelMat = new THREE.MeshStandardMaterial({ map: labelTex, roughness: 0.45 });
    const capMat = new THREE.MeshStandardMaterial({ color: it.capHex, roughness: 0.35, metalness: it.shape === 'tonic' ? 0.55 : 0.05 });

    if (it.shape === 'jug') {
      const jugMat = new THREE.MeshPhysicalMaterial({ color: it.bodyHex, roughness: 0.22, clearcoat: 0.35 });
      const body = new THREE.Mesh(new RoundedBoxGeometry(0.068, 0.105, 0.064, 2, 0.012), jugMat);
      body.position.y = 0.0525;
      const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.032, 0.042, 16), jugMat);
      shoulder.position.y = 0.122;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0145, 0.014, 16), capMat);
      cap.position.y = 0.148;
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0055, 10, 16, Math.PI * 1.15), jugMat);
      handle.rotation.z = -Math.PI / 2;
      handle.position.set(0.034, 0.088, 0);
      const frontLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.052, 0.062), labelMat);
      frontLabel.position.set(0, 0.055, 0.0325);
      grp.add(body, shoulder, cap, handle, frontLabel);
    } else if (it.shape === 'carton') {
      const bodyMat = new THREE.MeshStandardMaterial({ color: it.bodyHex, roughness: 0.62 });
      const body = new THREE.Mesh(new RoundedBoxGeometry(0.064, 0.136, 0.064, 2, 0.004), bodyMat);
      body.position.y = 0.068;
      const gable = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.028, 4), bodyMat);
      gable.rotation.y = Math.PI / 4;
      gable.position.y = 0.150;
      const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.0085, 0.0085, 0.010, 12), capMat);
      spout.position.set(0.012, 0.149, 0.014);
      spout.rotation.x = 0.55;
      const frontLabel = new THREE.Mesh(new THREE.PlaneGeometry(0.056, 0.092), labelMat);
      frontLabel.position.set(0, 0.070, 0.0325);
      grp.add(body, gable, spout, frontLabel);
    } else {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.027, 0.102, 16), tonicGlassMat);
      base.position.y = 0.051;
      const shoulder = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.025, 0.038, 16), tonicGlassMat);
      shoulder.position.y = 0.121;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.010, 0.026, 14), tonicGlassMat);
      neck.position.y = 0.153;
      const crownCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.009, 14), capMat);
      crownCap.position.y = 0.169;
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.0106, 0.0106, 0.012, 14), whiteCapMat);
      collar.position.y = 0.142;
      const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0262, 0.0266, 0.052, 16, 1, true, -1.25, 2.5), labelMat);
      label.position.y = 0.054;
      grp.add(base, shoulder, neck, crownCap, collar, label);
    }
    return grp;
  }

  _buildSyrupAndGarnishBar() {
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4a24e, metalness: 0.9, roughness: 0.22 });
    const glassMat = this.mats.createGlassMaterial({ color: 0xf9fcff, xrOpacity: 0.22 });

    // Stepped brass syrup riser (x = 0.72..1.42, z = -0.22)
    const riser = new THREE.Mesh(
      new RoundedBoxGeometry(0.86, 0.04, 0.16, 2, 0.008),
      new THREE.MeshStandardMaterial({ ...this.tex.getWood('walnut', 1, 1), roughness: 0.32 })
    );
    riser.position.set(1.06, 0.942, -0.22);
    this.scene.add(riser);

    const sauces = [
      { id: 'bottle_pistachio', name: 'Dubai Pistachio', color: 0x2a8f49, x: 0.74, action: 'drizzle_pistachio' },
      { id: 'bottle_ganache', name: 'Dark Choc Ganache', color: 0x261108, x: 0.87, action: 'drizzle_ganache' },
      { id: 'bottle_ube', name: 'Royal Purple Ube', color: 0x6c35a3, x: 1.00, action: 'drizzle_ube' },
      { id: 'bottle_pandan', name: 'Pandan Foam Base', color: 0x99dc84, x: 1.13, action: 'pour_pandan' },
      { id: 'jar_mascarpone', name: 'Tiramisu Cream', color: 0xf7edd2, x: 1.26, action: 'spoon_mascarpone' },
      { id: 'bottle_vanilla', name: 'Madagascar Vanilla', color: 0xdca446, x: 1.39, action: 'drizzle_vanilla' },
    ];

    for (const s of sauces) {
      const grp = new THREE.Group();
      const isJar = s.id === 'jar_mascarpone';
      if (isJar) {
        const jar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.036, 0.034, 0.072, 20),
          new THREE.MeshPhysicalMaterial({ color: s.color, roughness: 0.25, clearcoat: 0.6 })
        );
        jar.position.y = 0.036;
        const lid = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0375, 0.0375, 0.016, 20),
          new THREE.MeshStandardMaterial({ color: 0x242426, roughness: 0.4 })
        );
        lid.position.y = 0.078;
        const label = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0368, 0.0368, 0.038, 20, 1, true, -1.25, 2.5),
          new THREE.MeshStandardMaterial({ map: this.tex.getLabelTexture(s.name, 'Sweet Paste', '#d4a24e'), roughness: 0.45 })
        );
        label.position.y = 0.036;
        grp.add(jar, lid, label);
      } else {
        const body = new THREE.Mesh(
          new THREE.CylinderGeometry(0.025, 0.027, 0.125, 18),
          new THREE.MeshPhysicalMaterial({ color: s.color, roughness: 0.28, clearcoat: 0.65 })
        );
        body.position.y = 0.0625;
        const collar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.024, 0.025, 0.012, 16),
          new THREE.MeshStandardMaterial({ color: 0x1b1b1e, roughness: 0.45 })
        );
        collar.position.y = 0.131;
        const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.034, 14), new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.5 }));
        nozzle.position.y = 0.154;
        const label = new THREE.Mesh(
          new THREE.CylinderGeometry(0.0265, 0.0265, 0.056, 18, 1, true, -1.25, 2.5),
          new THREE.MeshStandardMaterial({ map: this.tex.getLabelTexture(s.name, 'Sauce', '#d4a24e'), roughness: 0.45 })
        );
        label.position.y = 0.065;
        grp.add(body, collar, nozzle, label);
      }

      this.equip._registerTool(s.id, grp, new THREE.Vector3(s.x, 0.962, -0.22), new THREE.Euler(), {
        grabLabel: `TAP: GRAB ${s.name.toUpperCase()}`,
        useAction: s.action,
        sauceColor: s.color,
      });
    }

    // Citrus Orange/Lime Slices Bowl (x = 1.42, z = 0.14)
    const citrusBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.032, 0.036, 18), glassMat);
    citrusBowl.position.set(1.40, 0.94, 0.22);
    this.scene.add(citrusBowl);
    for (let i = 0; i < 3; i++) {
      const sl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.021, 0.021, 0.005, 16),
        new THREE.MeshStandardMaterial({ color: 0xff8d1a, roughness: 0.3 })
      );
      sl.position.set(1.40 + (i - 1) * 0.012, 0.955, 0.22);
      sl.rotation.set(0.3, i, 0.4);
      this.scene.add(sl);
    }
    this.world.registerInteractive(citrusBowl, { kind: 'grab_tool', toolId: 'citrus_slice', label: 'TAP: PICK CITRUS SLICE' });
    // Register virtual/visual slice tool
    const citrusTool = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021, 0.021, 0.005, 16),
      new THREE.MeshStandardMaterial({ color: 0xff8d1a, roughness: 0.3 })
    );
    this.equip._registerTool('citrus_slice', citrusTool, new THREE.Vector3(1.40, 0.955, 0.22), new THREE.Euler(0.3, 0, 0.4), {
      grabLabel: 'TAP: PICK FRESH CITRUS SLICE',
      useAction: 'garnish_citrus',
    });

    // Chilled Caramel Flan Pudding Tray (x = 1.78, z = -0.18) with 2 wobbling puddings!
    const pTray = new THREE.Mesh(
      new RoundedBoxGeometry(0.22, 0.016, 0.14, 2, 0.004),
      new THREE.MeshStandardMaterial({ ...this.tex.getBrushedSteel(1, 1), metalness: 0.85, roughness: 0.22 })
    );
    pTray.position.set(1.78, 0.93, -0.18);
    this.scene.add(pTray);
    for (let i = 0; i < 2; i++) {
      const pMesh = this.puddingSys.createPuddingMesh(0.026, 0.034);
      pMesh.position.set(1.73 + i * 0.10, 0.938, -0.18);
      this.scene.add(pMesh);
      this.world.registerInteractive(pMesh, {
        kind: 'grab_tool',
        toolId: 'pudding_garnish',
        label: 'TAP: PICK WHOLE CARAMEL PUDDING',
      });
    }
    const heldPudding = this.puddingSys.createPuddingMesh(0.026, 0.034);
    this.equip._registerTool('pudding_garnish', heldPudding, new THREE.Vector3(1.78, 0.938, -0.18), new THREE.Euler(), {
      grabLabel: 'TAP: PICK WHOLE CARAMEL PUDDING',
      useAction: 'garnish_pudding',
    });
    heldPudding.visible = false; // only visible in hand when grabbed

    // 3D Bear/Cat Foam Sculpture Tray (x = 1.54, z = -0.18)
    const bearTray = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.01, 20), new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.2 }));
    bearTray.position.set(1.54, 0.927, -0.18);
    this.scene.add(bearTray);
    const bearTool = new THREE.Group();
    const bMat = new THREE.MeshStandardMaterial({ color: 0xfbf7ef, roughness: 0.65 });
    const bh = new THREE.Mesh(new THREE.SphereGeometry(0.02, 16, 12), bMat);
    const be1 = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), bMat);
    be1.position.set(-0.014, 0.016, 0);
    const be2 = be1.clone();
    be2.position.x = 0.014;
    bearTool.add(bh, be1, be2);
    this.equip._registerTool('bear_sculpture', bearTool, new THREE.Vector3(1.54, 0.952, -0.18), new THREE.Euler(), {
      grabLabel: 'TAP: PICK 3D BEAR FOAM SCULPTURE',
      useAction: 'garnish_bear',
    });

    // Crisp Ladyfinger Biscuits Plate (x = 1.84, z = 0.04)
    const lfPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.046, 0.01, 20), new THREE.MeshStandardMaterial({ color: 0xf7f3eb, roughness: 0.2 }));
    lfPlate.position.set(1.82, 0.927, -0.02);
    this.scene.add(lfPlate);
    const lfTool = new THREE.Mesh(
      new RoundedBoxGeometry(0.024, 0.08, 0.012, 2, 0.005),
      new THREE.MeshStandardMaterial({ map: this.tex.getPastryTexture('ladyfinger'), roughness: 0.78 })
    );
    this.equip._registerTool('ladyfinger', lfTool, new THREE.Vector3(1.82, 0.94, -0.02), new THREE.Euler(Math.PI / 2, 0, 0.3), {
      grabLabel: 'TAP: PICK LADYFINGER BISCUIT',
      useAction: 'garnish_ladyfinger',
    });

    // Toppings Jars (Flaky Sea Salt, Crushed Pistachio, Crushed Biscoff + Cookie)
    const topDefs = [
      { id: 'top_salt', label: 'Flaky Sea Salt', color: 0xf4f9fc, x: 1.24, z: 0.28, action: 'sprinkle_salt' },
      { id: 'top_pistachio', label: 'Crushed Pistachios', color: 0x6fb446, x: 1.36, z: 0.02, action: 'sprinkle_pistachio' },
      { id: 'top_biscoff', label: 'Biscoff Crumbs & Cookie', color: 0xb96c30, x: 1.84, z: 0.14, action: 'sprinkle_biscoff' },
    ];
    for (const td of topDefs) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.048, 16), new THREE.MeshStandardMaterial({ color: td.color, roughness: 0.72 }));
      this.equip._registerTool(td.id, jar, new THREE.Vector3(td.x, 0.946, td.z), new THREE.Euler(), {
        grabLabel: `TAP: GRAB ${td.label.toUpperCase()}`,
        useAction: td.action,
      });
    }

    // Handheld Perforated Stainless Ice Scoop loaded with Crystal Square Ice Cubes
    const iceScoopGrp = new THREE.Group();
    const steelScoopMat = new THREE.MeshStandardMaterial({ ...this.tex.getBrushedSteel(1, 1), metalness: 0.92, roughness: 0.18 });
    const isBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.072, 16, 1, true, 0, Math.PI * 1.25), steelScoopMat);
    isBowl.rotation.z = Math.PI / 2;
    const isHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.075, 12), steelScoopMat);
    isHandle.rotation.z = Math.PI / 2;
    isHandle.position.x = 0.072;
    const iceMat = this.mats.createIceMaterial();
    const heldCube = new THREE.Mesh(new RoundedBoxGeometry(0.022, 0.022, 0.022, 2, 0.003), iceMat);
    heldCube.position.set(-0.005, 0.014, 0);
    iceScoopGrp.add(isBowl, isHandle, heldCube);
    this.equip._registerTool('ice_scoop', iceScoopGrp, new THREE.Vector3(0.59, 0.955, 0.23), new THREE.Euler(0, 0.5, 0), {
      grabLabel: 'TAP: SCOOP CRYSTAL ICE',
      useAction: 'add_ice',
    });
  }

  _buildFxMeshes() {
    // Smooth parabolic liquid pouring stream (updated dynamically)
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(0, -0.05, 0), new THREE.Vector3(0, -0.1, 0)]);
    const streamGeo = new THREE.TubeGeometry(curve, 12, 0.004, 8, false);
    const streamMat = new THREE.MeshPhysicalMaterial({
      color: 0x3b1d0c,
      roughness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.92,
    });
    this.streamMesh = new THREE.Mesh(streamGeo, streamMat);
    this.streamMesh.visible = false;
    this.scene.add(this.streamMesh);

    // Rising steam wisps above espresso drip tray & hot drinks
    const sGeo = new THREE.BufferGeometry();
    const sPos = new Float32Array(36 * 3);
    for (let i = 0; i < 36; i++) {
      sPos[i * 3] = -0.55 + (Math.random() - 0.5) * 0.5;
      sPos[i * 3 + 1] = 0.98 + Math.random() * 0.32;
      sPos[i * 3 + 2] = 0.14 + (Math.random() - 0.5) * 0.14;
    }
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    this.steamParticles = new THREE.Points(
      sGeo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 0.045, transparent: true, opacity: 0.22, depthWrite: false })
    );
    this.scene.add(this.steamParticles);

    // Falling sandy coffee grounds stream under grinder chute (coarse-to-fine coffee dust)
    const gGeo = new THREE.BufferGeometry();
    const gPos = new Float32Array(42 * 3);
    gGeo.setAttribute('position', new THREE.BufferAttribute(gPos, 3));
    this.grindParticles = new THREE.Points(
      gGeo,
      new THREE.PointsMaterial({ color: 0x4b2611, size: 0.0065, transparent: true, opacity: 0.94 })
    );
    this.grindParticles.visible = false;
    this.scene.add(this.grindParticles);

    // Ballistic Splash Droplets bursting where poured fluid hits the cup/pitcher surface
    this.splashState = { active: false, origin: new THREE.Vector3(), color: 0xfbf7ee, age: 0 };
    const spGeo = new THREE.BufferGeometry();
    const spPos = new Float32Array(24 * 3);
    spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
    this.splashParticles = new THREE.Points(
      spGeo,
      new THREE.PointsMaterial({ color: 0xfbf7ee, size: 0.0055, transparent: true, opacity: 0.88 })
    );
    this.splashParticles.visible = false;
    this.scene.add(this.splashParticles);
  }

  _buildTaperedStreamGeo(points, rStart, rEnd, radialSegs = 8) {
    const up = new THREE.Vector3(0, 1, 0);
    const tangent = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const binormal = new THREE.Vector3();

    const pos = [];
    const idx = [];
    const nPts = points.length;

    for (let i = 0; i < nPts; i++) {
      if (i < nPts - 1) tangent.subVectors(points[i + 1], points[i]).normalize();
      else tangent.subVectors(points[i], points[i - 1]).normalize();

      normal.crossVectors(tangent, up);
      if (normal.lengthSq() < 1e-4) normal.set(1, 0, 0);
      else normal.normalize();
      binormal.crossVectors(tangent, normal).normalize();

      const t = i / (nPts - 1);
      const r = rStart + (rEnd - rStart) * t;
      for (let j = 0; j < radialSegs; j++) {
        const a = (j / radialSegs) * Math.PI * 2;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        pos.push(
          points[i].x + (normal.x * cos + binormal.x * sin) * r,
          points[i].y + (normal.y * cos + binormal.y * sin) * r,
          points[i].z + (normal.z * cos + binormal.z * sin) * r
        );
      }
    }

    for (let i = 0; i < nPts - 1; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const nextJ = (j + 1) % radialSegs;
        const a = i * radialSegs + j;
        const b = (i + 1) * radialSegs + j;
        const c = (i + 1) * radialSegs + nextJ;
        const d = i * radialSegs + nextJ;
        idx.push(a, b, d, b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  showPourStream(fromPos, toPos, colorHex = 0x3a1b0a, radius = 0.004, tilt = 0.65) {
    // True projectile gravity curve: p(t) = p0 + v0 * t + 0.5 * g * t^2
    const pts = [];
    const steps = 14;
    const dx = toPos.x - fromPos.x;
    const dz = toPos.z - fromPos.z;
    const dy = toPos.y - fromPos.y;
    const flightT = Math.max(0.12, Math.min(0.42, Math.sqrt(Math.max(0.02, Math.abs(dy)) * 2 / 9.81)));
    const vx = dx / flightT;
    const vz = dz / flightT;
    const g = 9.81;
    const vy0 = (dy + 0.5 * g * flightT * flightT) / flightT;

    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const t = f * flightT;
      const wave = Math.sin(f * Math.PI * 3 - performance.now() * 0.018) * 0.0008 * f;
      pts.push(new THREE.Vector3(
        fromPos.x + vx * t + wave,
        fromPos.y + vy0 * t - 0.5 * g * t * t,
        fromPos.z + vz * t
      ));
    }

    // Continuity equation: fluid narrows as gravity accelerates downward
    const rTop = radius * (0.95 + tilt * 0.45);
    const rBot = rTop * 0.58;
    this.streamMesh.geometry.dispose();
    this.streamMesh.geometry = this._buildTaperedStreamGeo(pts, rTop, rBot, 8);
    this.streamMesh.material.color.setHex(colorHex);
    this.streamMesh.visible = true;

    // Trigger splash droplets right at impact point
    this.splashState.active = true;
    this.splashState.origin.copy(toPos);
    this.splashState.color = colorHex;
    this.splashParticles.material.color.setHex(colorHex);
    this.splashParticles.visible = true;
  }

  hidePourStream() {
    if (this.streamMesh) this.streamMesh.visible = false;
    if (this.splashState) this.splashState.active = false;
    if (this.splashParticles) this.splashParticles.visible = false;
  }

  addLiquidImpulse(v, impulseX = 0, impulseZ = 0, vortexImpulse = 0) {
    if (!v?.phys) return;
    v.phys.velX = Math.max(-0.4, Math.min(0.4, v.phys.velX + impulseX));
    v.phys.velZ = Math.max(-0.4, Math.min(0.4, v.phys.velZ + impulseZ));
    v.phys.vortex = Math.min(1.6, v.phys.vortex + vortexImpulse);
  }

  stirVessel(v, dt) {
    if (!v?.phys) return;
    v.phys.stirPhase += dt * 9.5;
    v.phys.vortex = Math.min(1.8, v.phys.vortex + dt * 3.8);
    v.phys.velX += Math.cos(v.phys.stirPhase) * dt * 1.1;
    v.phys.velZ += Math.sin(v.phys.stirPhase) * dt * 1.1;
  }

  syncVesselVisuals(v, time) {
    const c = v.contents;
    const baseH = c.baseAmount > 0.005 ? Math.min(0.14, c.baseAmount * 0.65) : 0;
    const milkH = Math.min(0.65, c.milkAmount);
    const espH = Math.min(0.45, c.espressoGrams / 45.0);
    const foamH = Math.min(0.32, c.foamAmount);
    const totalFill = Math.min(0.95, baseH + milkH + espH + foamH);

    const sauceHex =
      c.baseSauce === 'pistachio' ? 0x239649 :
      c.baseSauce === 'ube' ? 0x6e36a8 :
      c.baseSauce === 'ganache' ? 0x210e06 :
      c.baseSauce === 'mascarpone' ? 0xf5ebd0 : 0xd49c46;

    if (v.wallDrizzleMesh && v.wallDrizzleMat) {
      const hasDrizzle = (c.baseSauce != null && c.baseAmount > 0.01) || c.hasGanacheNet;
      v.wallDrizzleMesh.visible = hasDrizzle;
      if (hasDrizzle) {
        const wu = v.wallDrizzleMat.uniforms;
        wu.uTime.value = time;
        wu.uColor.value.setHex(c.hasGanacheNet ? 0x210e06 : sauceHex);
        wu.uAmount.value = c.hasGanacheNet ? 1.0 : Math.min(1.0, c.baseAmount / 0.12);
        wu.uMode.value = c.hasGanacheNet ? 1.0 : 0.0;
        wu.uFill.value = totalFill;
      }
    }

    v.liqMesh.visible = totalFill > 0.01;
    if (v.liqMesh.visible) {
      const u = v.liqMat.uniforms;
      u.uTime.value = time;
      u.uFill.value = totalFill;
      u.uL0H.value = baseH;
      u.uL1H.value = milkH;
      u.uL2H.value = espH;
      u.uL3H.value = foamH;
      u.uGanacheNet.value = c.hasGanacheNet ? 1.0 : 0.0;
      u.uFrost.value = v.frosted ? 1.0 : 0.0;

      // Colors per ingredient
      u.uL0Color.value.setHex(sauceHex);

      if (c.milkType === 'tonic') {
        u.uL1Color.value.setHex(0xdcf5f2);
        u.uCarbonation.value = 1.0;
        u.uAlphaMain.value = 0.78;
      } else if (c.milkType === 'water') {
        u.uL1Color.value.setHex(0x46200b);
        u.uCarbonation.value = 0.0;
        u.uAlphaMain.value = 0.90;
      } else if (c.milkType === 'cryo86') {
        u.uL1Color.value.setHex(0xf4f9ff);
        u.uCascade.value = c.espressoGrams > 2 ? 1.0 : 0.0;
        u.uAlphaMain.value = 0.98;
      } else if (c.milkType === 'oat') {
        u.uL1Color.value.setHex(0xede0cb);
        u.uCascade.value = 0.0;
        u.uAlphaMain.value = 0.97;
      } else {
        u.uL1Color.value.setHex(0xf7f3ea);
        u.uCascade.value = 0.0;
        u.uAlphaMain.value = 0.97;
      }

      u.uL2Color.value.setHex(0x361809);
      if (c.foamType === 'pandan') u.uL3Color.value.setHex(0xbbeea4);
      else if (c.foamType === 'mascarpone') u.uL3Color.value.setHex(0xfbf2d6);
      else u.uL3Color.value.setHex(0xffffff);

      u.uBandSharpness.value = c.baseSauce === 'pistachio' || c.milkType === 'water' ? 38.0 : 22.0;
    }

    // Foam Cap surface positioning & visibility (sits flush atop liquid cylinder)
    const hasTop = totalFill > 0.08 && (c.espressoGrams > 1 || c.foamAmount > 0.04);
    v.foamCap.visible = hasTop;
    if (hasTop) {
      v.foamCap.position.y = 0.012 + totalFill * (v.height * 0.86);
    }

    // Ice cubes visibility
    v.iceGroup.children.forEach((cube, idx) => {
      cube.visible = c.hasIce && idx < 4;
    });
    v.iceGroup.position.y = v.height * Math.max(0.08, totalFill * 0.45);

    // Toppings & Garnishes
    v.bearGrp.visible = c.hasBear;
    v.bearGrp.position.y = v.height * (0.12 + totalFill * 0.78);
    v.puddingMesh.visible = c.hasPudding;
    v.puddingMesh.position.y = v.height * (0.08 + totalFill * 0.78);
    v.ladyfinger.visible = c.hasLadyfinger;
    v.citrus.visible = c.hasCitrus;
    v.biscoff.visible = c.hasBiscoff;
  }

  resetVessel(v) {
    v.contents = {
      baseSauce: null,
      baseAmount: 0,
      milkType: v.frosted ? 'cryo86' : null,
      milkAmount: v.frosted ? 0.58 : 0,
      espressoGrams: 0,
      foamAmount: 0,
      foamType: null,
      hasIce: false,
      hasGanacheNet: false,
      hasBear: false,
      hasEtching: false,
      hasStencil: null,
      hasPudding: false,
      hasLadyfinger: false,
      hasCitrus: false,
      hasBiscoff: false,
      toppings: new Set(),
      beanId: null,
    };
    v.foamCanvas.clear();
    this.syncVesselVisuals(v, 0);
  }

  update(dt, time, isGrinding, grindOrigin) {
    // Advance liquid damped-harmonic slosh + viscous vortex physics per vessel
    const kSpring = 34.0;
    const damping = 5.8;
    for (const v of this.vessels) {
      if (v.phys) {
        const ax = -kSpring * v.phys.sloshX - damping * v.phys.velX;
        const az = -kSpring * v.phys.sloshZ - damping * v.phys.velZ;
        v.phys.velX += ax * dt;
        v.phys.velZ += az * dt;
        v.phys.sloshX += v.phys.velX * dt;
        v.phys.sloshZ += v.phys.velZ * dt;
        v.phys.vortex = Math.max(0, v.phys.vortex - dt * 0.95);
        v.liqMat.uniforms.uTilt.value.set(v.phys.sloshX, v.phys.sloshZ);
        v.liqMat.uniforms.uVortex.value = Math.min(1.5, v.phys.vortex);
      }
      this.syncVesselVisuals(v, time);
    }

    // Steam wisps rise continuously above drip tray & warm cups
    if (this.steamParticles) {
      const arr = this.steamParticles.geometry.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += dt * 0.14;
        arr[i] += Math.sin(time * 2 + i) * 0.0005;
        if (arr[i + 1] > 1.38) {
          arr[i + 1] = 0.98;
          arr[i] = -0.55 + (Math.random() - 0.5) * 0.5;
        }
      }
      this.steamParticles.geometry.attributes.position.needsUpdate = true;
    }

    // Falling sandy coffee grounds stream under grinder chute (gravity acceleration)
    if (this.grindParticles) {
      this.grindParticles.visible = isGrinding;
      if (isGrinding && grindOrigin) {
        const arr = this.grindParticles.geometry.attributes.position.array;
        const count = arr.length / 3;
        for (let i = 0; i < count; i++) {
          const phase = ((time * 3.6 + i / count) % 1.0);
          const fallY = 0.5 * 9.81 * Math.pow(phase * 0.14, 2) + phase * 0.025;
          const cone = 0.003 + phase * 0.011;
          const angle = i * 2.399 + time * 8.0;
          arr[i * 3] = grindOrigin.x + Math.cos(angle) * cone;
          arr[i * 3 + 1] = grindOrigin.y - fallY;
          arr[i * 3 + 2] = grindOrigin.z + Math.sin(angle) * cone;
        }
        this.grindParticles.geometry.attributes.position.needsUpdate = true;
      }
    }

    // Splash droplets bouncing under gravity at stream impact point
    if (this.splashParticles && this.splashState?.active) {
      const arr = this.splashParticles.geometry.attributes.position.array;
      const o = this.splashState.origin;
      const count = arr.length / 3;
      for (let i = 0; i < count; i++) {
        const life = ((time * 4.5 + i / count) % 1.0);
        const angle = i * 2.39996 + time * 4.0;
        const rad = 0.004 + life * 0.024;
        const vy = 0.065 * life - 0.5 * 0.35 * life * life;
        arr[i * 3] = o.x + Math.cos(angle) * rad;
        arr[i * 3 + 1] = o.y + Math.max(-0.004, vy);
        arr[i * 3 + 2] = o.z + Math.sin(angle) * rad;
      }
      this.splashParticles.geometry.attributes.position.needsUpdate = true;
    }
  }
}
