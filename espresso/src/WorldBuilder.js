import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const STATION_HOTSPOTS = [
  {
    id: 'grinder',
    label: 'Grinder & Puck-Prep',
    pos: new THREE.Vector3(-2.05, 0, 1.02),
    lookYaw: 0.04,
    lookPitch: -0.22,
    markerPos: new THREE.Vector3(-2.05, 0.008, 0.72),
  },
  {
    id: 'espresso',
    label: 'Espresso, Fridge & -86°C',
    pos: new THREE.Vector3(-0.55, 0, 1.02),
    lookYaw: 0.0,
    lookPitch: -0.2,
    markerPos: new THREE.Vector3(-0.55, 0.008, 0.72),
  },
  {
    id: 'coldbar',
    label: 'Cold-Bar, Kettle & Syrups',
    pos: new THREE.Vector3(0.95, 0, 1.02),
    lookYaw: -0.02,
    lookPitch: -0.22,
    markerPos: new THREE.Vector3(0.95, 0.008, 0.72),
  },
  {
    id: 'serving',
    label: 'Garnish, Etching & Serving Pass',
    pos: new THREE.Vector3(2.28, 0, 1.02),
    lookYaw: -0.05,
    lookPitch: -0.22,
    markerPos: new THREE.Vector3(2.28, 0.008, 0.72),
  },
];

export class WorldBuilder {
  constructor(scene, renderer, textures, matRegistry) {
    this.scene = scene;
    this.renderer = renderer;
    this.tex = textures;
    this.mats = matRegistry;

    this.interactives = [];
    this.workSockets = [];
    this.hotspotMarkers = [];
    this.animatedParts = {};
    this.dustPoints = null;
    this.cryoParticles = [];
    this.beanJarInstanced = [];
    this.iceWellCubes = null;
    this.spentPuckGroup = null;
    this.patrons = [];

    this._bakeCafeEnvironment();
    this._buildLightsAndSunbeams();
    this._buildArchitecture();
    this._buildMainBar();
    this._buildCounterProps();
    this._buildBackBarRacks();
    this._buildOverheadRack();
    this._buildCustomerFloor();
    this._buildCafePatrons();
    this._buildHotspotMarkers();
  }

  registerInteractive(mesh, data) {
    mesh.userData.interactive = data;
    this.interactives.push(mesh);
    return mesh;
  }

  registerWorkSocket(socketDef) {
    // Visual subtle placement ring on countertop/mat/tray
    const ringGeo = new THREE.RingGeometry(socketDef.ringRadius ?? 0.038, (socketDef.ringRadius ?? 0.038) + 0.008, 32);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf4c87a,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(socketDef.pos).add(new THREE.Vector3(0, 0.003, 0));
    this.scene.add(ring);

    // Hit cylinder for reliable raycasting
    const hitGeo = new THREE.CylinderGeometry(socketDef.hitRadius ?? 0.065, socketDef.hitRadius ?? 0.065, socketDef.hitHeight ?? 0.1, 16);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.copy(socketDef.pos).add(new THREE.Vector3(0, (socketDef.hitHeight ?? 0.1) * 0.4, 0));
    this.scene.add(hitMesh);

    const entry = {
      ...socketDef,
      ring,
      ringMat,
      hitMesh,
      occupant: null,
    };
    this.registerInteractive(hitMesh, {
      kind: 'work_socket',
      socket: entry,
      label: socketDef.label,
    });
    this.workSockets.push(entry);
    return entry;
  }

  _bakeCafeEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    // Combine RoomEnvironment structure with warm sunlit specialty coffee shop proxy
    const envScene = new RoomEnvironment();
    // Warm sunlit sky window wall (-X)
    const sunWindow = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 8),
      new THREE.MeshBasicMaterial({ color: 0xfff0cc })
    );
    sunWindow.position.set(-10, 3, 0);
    sunWindow.rotation.y = Math.PI / 2;
    envScene.add(sunWindow);

    // Warm creamy plaster opposite bounce (+X, +Z)
    const plasterBounce = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 8),
      new THREE.MeshBasicMaterial({ color: 0xdccbb4 })
    );
    plasterBounce.position.set(0, 3, 9);
    plasterBounce.rotation.y = Math.PI;
    envScene.add(plasterBounce);

    // Warm Edison bulb reflection spots above
    for (let x = -4; x <= 4; x += 2) {
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.28, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xffd28c })
      );
      bulb.position.set(x, 4.6, 0);
      envScene.add(bulb);
    }

    const rt = pmrem.fromScene(envScene, 0.045);
    this.scene.environment = rt.texture;
    this.scene.background = new THREE.Color(0xdcc9b0);
    pmrem.dispose();
  }

  _buildLightsAndSunbeams() {
    const hemi = new THREE.HemisphereLight(0xfff1dc, 0x5c3e2b, 0.72);
    this.scene.add(hemi);

    // Golden morning sunlight streaming through left industrial windows
    const sun = new THREE.DirectionalLight(0xffdfb0, 2.5);
    sun.position.set(-9.5, 6.5, -1.8);
    sun.target.position.set(0.4, 0.9, 0.1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 22;
    sun.shadow.camera.left = -5.5;
    sun.shadow.camera.right = 5.5;
    sun.shadow.camera.top = 4.5;
    sun.shadow.camera.bottom = -4.5;
    sun.shadow.bias = -0.0006;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sunLight = sun;

    // Merged dual warm Edison point lights along overhead bar rack (saves 2x PBR light loops)
    for (const x of [-1.45, 1.45]) {
      const pl = new THREE.PointLight(0xffbe6b, 1.55, 6.8, 1.55);
      pl.position.set(x, 2.18, 0.15);
      this.scene.add(pl);
    }

    // Back-bar shelf warm LED wash
    const backLed = new THREE.PointLight(0xffc982, 1.05, 6.5, 1.5);
    backLed.position.set(0, 1.95, 1.55);
    this.scene.add(backLed);

    // Subtle volumetric sunbeam shafts from left windows
    const beamCanvas = document.createElement('canvas');
    beamCanvas.width = 128;
    beamCanvas.height = 128;
    const bctx = beamCanvas.getContext('2d');
    const bg = bctx.createLinearGradient(0, 0, 128, 0);
    bg.addColorStop(0, 'rgba(255, 224, 158, 0.28)');
    bg.addColorStop(0.65, 'rgba(255, 214, 140, 0.09)');
    bg.addColorStop(1, 'rgba(255, 214, 140, 0.0)');
    bctx.fillStyle = bg;
    bctx.fillRect(0, 0, 128, 128);
    const beamTex = new THREE.CanvasTexture(beamCanvas);

    const beamMat = new THREE.MeshBasicMaterial({
      map: beamTex,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    for (const z of [-2.4, -0.4, 0.9]) {
      const shaft = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 2.4), beamMat);
      shaft.position.set(-2.1, 2.15, z);
      shaft.rotation.z = -0.52;
      shaft.rotation.y = 0.18;
      this.scene.add(shaft);
    }

    // Floating golden dust motes
    const moteCount = 180;
    const positions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      positions[i * 3] = -4.0 + Math.random() * 7.6;
      positions[i * 3 + 1] = 0.8 + Math.random() * 2.3;
      positions[i * 3 + 2] = -4.2 + Math.random() * 6.0;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const dotCanvas = document.createElement('canvas');
    dotCanvas.width = 32;
    dotCanvas.height = 32;
    const dctx = dotCanvas.getContext('2d');
    const dg = dctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    dg.addColorStop(0, 'rgba(255,236,180,1)');
    dg.addColorStop(1, 'rgba(255,236,180,0)');
    dctx.fillStyle = dg;
    dctx.fillRect(0, 0, 32, 32);
    const moteMat = new THREE.PointsMaterial({
      size: 0.026,
      map: new THREE.CanvasTexture(dotCanvas),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.dustPoints);
  }

  _buildArchitecture() {
    const floorMaps = this.tex.getHerringboneFloor(7, 7);
    const floorMat = new THREE.MeshStandardMaterial({
      ...floorMaps,
      roughness: 0.55,
      metalness: 0.04,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 11.2), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -2.8);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const plasterMaps = this.tex.getPlaster(4, 2);
    const plasterMat = new THREE.MeshStandardMaterial({
      ...plasterMaps,
      roughness: 0.84,
      metalness: 0.01,
    });
    const oakWallMaps = this.tex.getWood('oak', 3, 1);
    const oakWallMat = new THREE.MeshStandardMaterial({
      ...oakWallMaps,
      roughness: 0.52,
      metalness: 0.03,
    });
    const wallWalnutMat = new THREE.MeshStandardMaterial({
      ...this.tex.getWood('walnut', 2, 1),
      roughness: 0.42,
      metalness: 0.04,
    });
    const wallBrassMat = new THREE.MeshStandardMaterial({ color: 0xd8a855, metalness: 0.88, roughness: 0.24 });
    const sconceBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff0d4,
      emissive: 0xffc978,
      emissiveIntensity: 2.2,
      roughness: 0.2,
    });

    // Back wall behind barista (+Z)
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.6, 0.2), plasterMat);
    backWall.position.set(0, 1.8, 2.35);
    backWall.receiveShadow = true;
    this.scene.add(backWall);

    // Right wall (+X)
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.6, 11.4), plasterMat);
    rightWall.position.set(4.95, 1.8, -2.8);
    rightWall.receiveShadow = true;
    this.scene.add(rightWall);

    // Customer front wall (-Z)
    const frontWall = new THREE.Mesh(new THREE.BoxGeometry(10.6, 3.6, 0.2), plasterMat);
    frontWall.position.set(0, 1.8, -8.3);
    frontWall.receiveShadow = true;
    this.scene.add(frontWall);

    // Cozy Lower Oak Wainscot + Dado Rail on Front (-Z) & Right (+X) walls
    const frontWainscot = new THREE.Mesh(new THREE.BoxGeometry(10.2, 1.02, 0.035), oakWallMat);
    frontWainscot.position.set(0, 0.51, -8.185);
    frontWainscot.receiveShadow = true;
    const frontDadoRail = new THREE.Mesh(new RoundedBoxGeometry(10.2, 0.045, 0.065, 2, 0.008), wallWalnutMat);
    frontDadoRail.position.set(0, 1.03, -8.175);
    frontDadoRail.receiveShadow = true;

    const rightWainscot = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.02, 10.9), oakWallMat);
    rightWainscot.position.set(4.835, 0.51, -2.8);
    rightWainscot.receiveShadow = true;
    const rightDadoRail = new THREE.Mesh(new RoundedBoxGeometry(0.065, 0.045, 10.9, 2, 0.008), wallWalnutMat);
    rightDadoRail.position.set(4.825, 1.03, -2.8);
    rightDadoRail.receiveShadow = true;
    this.scene.add(frontWainscot, frontDadoRail, rightWainscot, rightDadoRail);

    // Vertical Fluted Oak Feature Battens (single InstancedMesh across front & right accent bays)
    const battenGeo = new RoundedBoxGeometry(0.042, 2.38, 0.026, 2, 0.006);
    const frontBayCount = 34; // x = -1.65..+1.65
    const rightBayCount = 30; // z = -4.6..-1.7
    const battens = new THREE.InstancedMesh(battenGeo, oakWallMat, frontBayCount + rightBayCount);
    const bDummy = new THREE.Object3D();
    let bIdx = 0;
    for (let i = 0; i < frontBayCount; i++) {
      bDummy.position.set(-1.65 + i * 0.10, 2.24, -8.19);
      bDummy.rotation.set(0, 0, 0);
      bDummy.updateMatrix();
      battens.setMatrixAt(bIdx++, bDummy.matrix);
    }
    for (let i = 0; i < rightBayCount; i++) {
      bDummy.position.set(4.83, 2.24, -4.6 + i * 0.10);
      bDummy.rotation.set(0, Math.PI / 2, 0);
      bDummy.updateMatrix();
      battens.setMatrixAt(bIdx++, bDummy.matrix);
    }
    battens.receiveShadow = true;
    this.scene.add(battens);

    // Warm Brass Cone Wall Sconces + Framed Minimalist Roastery Art
    const sconceSpots = [
      { pos: [-2.15, 2.15, -8.15], ry: 0 },
      { pos: [2.15, 2.15, -8.15], ry: 0 },
      { pos: [4.79, 2.15, -5.05], ry: -Math.PI / 2 },
      { pos: [4.79, 2.15, -1.25], ry: -Math.PI / 2 },
    ];
    for (const sc of sconceSpots) {
      const sg = new THREE.Group();
      sg.position.set(...sc.pos);
      sg.rotation.y = sc.ry;
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.015, 16), wallBrassMat);
      plate.rotation.x = Math.PI / 2;
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 10), wallBrassMat);
      arm.rotation.x = Math.PI / 2;
      arm.position.z = 0.04;
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.12, 18, 1, true), wallBrassMat);
      shade.position.set(0, 0.02, 0.085);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), sconceBulbMat);
      bulb.position.set(0, -0.02, 0.085);
      sg.add(plate, arm, shade, bulb);
      this.scene.add(sg);
    }

    const artSpecs = [
      { title: 'SINGLE ORIGIN', sub: 'Slow Roast Atelier', accent: '#c97848', pos: [-3.35, 2.02, -8.18], ry: 0 },
      { title: 'ROASTERY NO. 04', sub: 'Filter & Espresso', accent: '#6d9b4c', pos: [3.35, 2.02, -8.18], ry: 0 },
      { title: 'TOKYO / GAYO', sub: '2026 Seasonal Reserve', accent: '#b88346', pos: [4.82, 2.02, -6.55], ry: -Math.PI / 2 },
    ];
    for (const art of artSpecs) {
      const ag = new THREE.Group();
      ag.position.set(...art.pos);
      ag.rotation.y = art.ry;
      const frame = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.92, 0.032, 2, 0.006), wallWalnutMat);
      const matBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(0.62, 0.82),
        new THREE.MeshStandardMaterial({ map: this.tex.getLabelTexture(art.title, art.sub, art.accent, '#f5eee2'), roughness: 0.75 })
      );
      matBoard.position.z = 0.018;
      ag.add(frame, matBoard);
      this.scene.add(ag);
    }

    // Ceiling & acoustic wood slats
    const ceilingMat = new THREE.MeshStandardMaterial({ color: 0x201c19, roughness: 0.85 });
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 11.4), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 3.55, -2.8);
    this.scene.add(ceiling);

    const oakMaps = this.tex.getWood('oak', 3, 1);
    const slatMat = new THREE.MeshStandardMaterial({ ...oakMaps, roughness: 0.52 });
    const slatGeo = new RoundedBoxGeometry(9.6, 0.09, 0.045, 2, 0.008);
    const slatCount = 34;
    const slats = new THREE.InstancedMesh(slatGeo, slatMat, slatCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < slatCount; i++) {
      dummy.position.set(0, 3.45, -7.8 + i * 0.30);
      dummy.updateMatrix();
      slats.setMatrixAt(i, dummy.matrix);
    }
    slats.receiveShadow = true;
    this.scene.add(slats);

    // Left Wall (-X): Floor-to-ceiling industrial steel windows + outdoor sunlit trees
    const steelMaps = this.tex.getPowderMetal('#1b1d20');
    const steelMat = new THREE.MeshStandardMaterial({ ...steelMaps, metalness: 0.72, roughness: 0.42 });
    const winGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff8ea,
      transparent: true,
      opacity: 0.14,
      roughness: 0.06,
      reflectivity: 0.9,
      side: THREE.DoubleSide,
    });
    const winPane = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 3.4), winGlassMat);
    winPane.rotation.y = Math.PI / 2;
    winPane.position.set(-4.75, 1.78, -2.8);
    this.scene.add(winPane);

    // Vertical & horizontal steel mullions
    for (let z = -7.8; z <= 2.2; z += 1.25) {
      const post = new THREE.Mesh(new RoundedBoxGeometry(0.08, 3.55, 0.07, 2, 0.01), steelMat);
      post.position.set(-4.75, 1.78, z);
      post.castShadow = true;
      this.scene.add(post);
    }
    for (const y of [0.32, 1.38, 2.44, 3.42]) {
      const rail = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.06, 10.6, 2, 0.01), steelMat);
      rail.position.set(-4.75, y, -2.8);
      rail.castShadow = true;
      this.scene.add(rail);
    }

    // Outside sunlit street backdrop & trees beyond left window
    const skyBackdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 12),
      new THREE.MeshBasicMaterial({ color: 0xf7e4c1 })
    );
    skyBackdrop.rotation.y = Math.PI / 2;
    skyBackdrop.position.set(-10.5, 3.5, -2.8);
    this.scene.add(skyBackdrop);

    const sidewalk = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 18),
      new THREE.MeshStandardMaterial({ color: 0xc9b9a3, roughness: 0.85 })
    );
    sidewalk.rotation.x = -Math.PI / 2;
    sidewalk.position.set(-7.5, -0.02, -2.8);
    this.scene.add(sidewalk);

    const barkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.88 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4f7a3e, roughness: 0.72 });
    for (const tz of [-5.8, -2.4, 0.6]) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 2.6, 10), barkMat);
      trunk.position.y = 1.3;
      tree.add(trunk);
      const puffs = [
        [0, 2.8, 0, 0.85],
        [-0.45, 2.5, 0.3, 0.62],
        [0.48, 2.55, -0.25, 0.64],
        [0.1, 3.3, 0.15, 0.58],
      ];
      for (const [px, py, pz, pr] of puffs) {
        const crown = new THREE.Mesh(new THREE.SphereGeometry(pr, 12, 10), leafMat);
        crown.position.set(px, py, pz);
        tree.add(crown);
      }
      tree.position.set(-6.8, 0, tz);
      this.scene.add(tree);
    }
  }

  _buildMainBar() {
    const walnutMaps = this.tex.getWood('walnut', 4, 1);
    const walnutMat = new THREE.MeshStandardMaterial({
      ...walnutMaps,
      roughness: 0.34,
      metalness: 0.04,
      clearcoat: 0.35,
    });
    const walnutPhysical = new THREE.MeshPhysicalMaterial({
      ...walnutMaps,
      roughness: 0.3,
      clearcoat: 0.45,
      clearcoatRoughness: 0.24,
    });
    const steelMaps = this.tex.getBrushedSteel(2, 1);
    const steelMat = new THREE.MeshStandardMaterial({
      ...steelMaps,
      metalness: 0.88,
      roughness: 0.26,
    });
    const blackMat = new THREE.MeshStandardMaterial({
      ...this.tex.getPowderMetal('#1b1d20'),
      metalness: 0.55,
      roughness: 0.48,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xd4a24e,
      metalness: 0.9,
      roughness: 0.22,
    });

    // Main counter lower cabinetry (carved around under-counter fridge alcove x = -1.44..-0.52, z > 0.15)
    const addBaseSegment = (w, h, d, x, y, z) => {
      const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, 0.015), blackMat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      this.scene.add(m);
    };
    addBaseSegment(1.715, 0.86, 0.78, -2.2975, 0.43, 0.02);
    addBaseSegment(0.92, 0.86, 0.52, -0.98, 0.43, -0.11);
    addBaseSegment(4.115, 0.86, 0.78, 1.5375, 0.43, 0.02);

    // Customer-facing fluted walnut front apron (-Z)
    const slatGeo = new RoundedBoxGeometry(0.055, 0.82, 0.04, 2, 0.008);
    const fluteCount = 74;
    const flutes = new THREE.InstancedMesh(slatGeo, walnutMat, fluteCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < fluteCount; i++) {
      dummy.position.set(-3.08 + i * 0.09, 0.43, -0.37);
      dummy.updateMatrix();
      flutes.setMatrixAt(i, dummy.matrix);
    }
    flutes.castShadow = true;
    flutes.receiveShadow = true;
    this.scene.add(flutes);

    // Thick chamfered oiled walnut butcher-block countertop (y = 0.86..0.92)
    const counterTop = new THREE.Mesh(new RoundedBoxGeometry(6.92, 0.065, 0.92, 4, 0.016), walnutPhysical);
    counterTop.position.set(0.22, 0.888, 0.02);
    counterTop.castShadow = true;
    counterTop.receiveShadow = true;
    this.scene.add(counterTop);

    // Brass countertop inlay trim
    const brassTrim = new THREE.Mesh(new THREE.BoxGeometry(6.84, 0.012, 0.014), brassMat);
    brassTrim.position.set(0.22, 0.921, -0.39);
    this.scene.add(brassTrim);

    // 1. Built-in Countertop Pitcher Rinser (x = 0.22, z = 0.22)
    const rinserGrp = new THREE.Group();
    rinserGrp.position.set(0.22, 0.922, 0.22);
    const rinserBasin = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.016, 0.18, 2, 0.006), steelMat);
    rinserGrp.add(rinserBasin);
    const rinserRecess = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.068, 0.012, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.4, metalness: 0.7 })
    );
    rinserRecess.position.y = 0.004;
    rinserGrp.add(rinserRecess);
    // Star spray actuator
    const starGrp = new THREE.Group();
    starGrp.position.y = 0.014;
    for (let i = 0; i < 3; i++) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.006, 0.012), brassMat);
      arm.rotation.y = (i * Math.PI) / 3;
      starGrp.add(arm);
    }
    rinserGrp.add(starGrp);
    this.scene.add(rinserGrp);
    this.animatedParts.rinserStar = starGrp;
    this.registerInteractive(rinserBasin, {
      kind: 'rinser',
      label: 'HOLD: RINSER WASH / CLEAR VESSEL',
      holdAction: 'rinser',
      pos: new THREE.Vector3(0.22, 0.94, 0.22),
    });

    // 2. Built-in Ice Well & Scoop (x = 0.56, z = 0.18)
    const iceWellGrp = new THREE.Group();
    iceWellGrp.position.set(0.56, 0.922, 0.18);
    const wellRim = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.02, 0.30, 2, 0.006), steelMat);
    iceWellGrp.add(wellRim);
    const wellInside = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.012, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x26323b, metalness: 0.6, roughness: 0.3 })
    );
    wellInside.position.y = 0.006;
    iceWellGrp.add(wellInside);

    // Crystal-clear square ice cubes inside well (InstancedMesh)
    const cubeGeo = new RoundedBoxGeometry(0.036, 0.036, 0.036, 2, 0.004);
    const cubeMat = this.mats.createIceMaterial();
    const cubeCount = 36;
    const cubes = new THREE.InstancedMesh(cubeGeo, cubeMat, cubeCount);
    const cd = new THREE.Object3D();
    for (let i = 0; i < cubeCount; i++) {
      const ix = (i % 6) * 0.036 - 0.09;
      const iz = Math.floor(i / 6) * 0.038 - 0.095;
      cd.position.set(ix + (Math.sin(i * 3) * 0.004), 0.025 + (i % 2) * 0.015, iz);
      cd.rotation.set(i * 0.4, i * 0.7, i * 0.2);
      cd.updateMatrix();
      cubes.setMatrixAt(i, cd.matrix);
    }
    iceWellGrp.add(cubes);
    this.iceWellCubes = cubes;

    // Perforated Stainless Ice Scoop
    const scoop = new THREE.Group();
    const scoopBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.075, 16, 1, true, 0, Math.PI * 1.25), steelMat);
    scoopBowl.rotation.z = Math.PI / 2;
    const scoopHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.08, 12), steelMat);
    scoopHandle.rotation.z = Math.PI / 2;
    scoopHandle.position.x = 0.075;
    scoop.add(scoopBowl, scoopHandle);
    scoop.position.set(0.03, 0.055, 0.05);
    scoop.rotation.y = 0.5;
    iceWellGrp.add(scoop);

    // Sliding insulated lid (half-open initially, toggleable)
    const wellLid = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.014, 0.15, 2, 0.004), steelMat);
    wellLid.position.set(0, 0.065, -0.075);
    iceWellGrp.add(wellLid);
    this.scene.add(iceWellGrp);
    this.animatedParts.iceWellLid = { mesh: wellLid, open: true, openZ: -0.14, closedZ: 0.0 };
    wellLid.position.z = -0.14;
    this.registerInteractive(wellLid, { kind: 'toggle_ice_lid', label: 'TAP: SLIDE ICE WELL LID' });
    this.registerInteractive(cubes, { kind: 'grab_tool', toolId: 'ice_scoop', label: 'TAP: SCOOP CRYSTAL ICE' });
    this.registerInteractive(scoop, { kind: 'grab_tool', toolId: 'ice_scoop', label: 'TAP: SCOOP CRYSTAL ICE' });

    // 3. Under-Counter Knock-Box Drawer (x = -2.25, z = 0.40, y = 0.74)
    const knockDrawer = new THREE.Group();
    knockDrawer.position.set(-2.25, 0.74, 0.42);
    const kbFace = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.14, 0.025, 2, 0.006), steelMat);
    kbFace.position.z = 0.14;
    const kbHandle = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.014, 0.025, 2, 0.005), steelMat);
    kbHandle.position.set(0, 0.01, 0.165);
    const kbTub = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.26), blackMat);
    const knockBar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.30, 16),
      new THREE.MeshStandardMaterial({ color: 0x161618, roughness: 0.9 })
    );
    knockBar.rotation.z = Math.PI / 2;
    knockBar.position.set(0, 0.045, 0.03);
    this.spentPuckGroup = new THREE.Group();
    knockDrawer.add(kbFace, kbHandle, kbTub, knockBar, this.spentPuckGroup);
    this.scene.add(knockDrawer);
    this.animatedParts.knockBox = { mesh: knockDrawer, open: false, closedZ: 0.29, openZ: 0.56 };
    knockDrawer.position.z = 0.29;
    this.registerInteractive(kbFace, { kind: 'toggle_knockbox', label: 'TAP: OPEN/CLOSE KNOCK-BOX' });
    this.registerInteractive(kbHandle, { kind: 'toggle_knockbox', label: 'TAP: OPEN/CLOSE KNOCK-BOX' });
    this.registerInteractive(knockBar, { kind: 'knock_puck', label: 'TAP: KNOCK SPENT PUCK' });

    // 4. Dual Glass-Door Under-Counter Chiller Fridge (x = -0.98, y = 0.43, z = 0.35)
    const fridgeGrp = new THREE.Group();
    fridgeGrp.position.set(-0.98, 0.43, 0.35);
    const fBack = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.78, 0.03), blackMat);
    fBack.position.set(0, 0, -0.175);
    const fTop = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 0.38), blackMat);
    fTop.position.set(0, 0.37, 0);
    const fBot = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.04, 0.38), blackMat);
    fBot.position.set(0, -0.37, 0);
    const fLeft = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.70, 0.38), blackMat);
    fLeft.position.set(-0.44, 0, 0);
    const fRight = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.70, 0.38), blackMat);
    fRight.position.set(0.44, 0, 0);
    fridgeGrp.add(fBack, fTop, fBot, fLeft, fRight);
    const interiorBack = new THREE.Mesh(
      new THREE.PlaneGeometry(0.84, 0.68),
      new THREE.MeshStandardMaterial({ color: 0xdfeaf2, roughness: 0.3, emissive: 0x9bd2f5, emissiveIntensity: 0.28 })
    );
    interiorBack.position.set(0, 0, -0.155);
    fridgeGrp.add(interiorBack);
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.012, 0.32), steelMat);
    shelf.position.set(0, -0.02, -0.02);
    fridgeGrp.add(shelf);

    const fridgeLight = new THREE.PointLight(0xcbeeff, 0.0, 1.5);
    fridgeLight.position.set(0, 0.28, 0.06);
    fridgeGrp.add(fridgeLight);
    this.fridgeLight = fridgeLight;

    const doorGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xdff2ff,
      roughness: 0.08,
      metalness: 0.05,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const leftDoorPivot = new THREE.Group();
    leftDoorPivot.position.set(-0.44, 0, 0.19);
    const lFrame = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.72, 0.018, 2, 0.005), blackMat);
    lFrame.position.x = 0.21;
    const lGlass = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 0.012), doorGlassMat);
    lGlass.position.set(0.21, 0, 0.008);
    const lHandle = new THREE.Mesh(new RoundedBoxGeometry(0.014, 0.16, 0.022, 2, 0.004), steelMat);
    lHandle.position.set(0.39, 0.04, 0.02);
    leftDoorPivot.add(lFrame, lGlass, lHandle);

    const rightDoorPivot = new THREE.Group();
    rightDoorPivot.position.set(0.44, 0, 0.19);
    const rFrame = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.72, 0.018, 2, 0.005), blackMat);
    rFrame.position.x = -0.21;
    const rGlass = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, 0.012), doorGlassMat);
    rGlass.position.set(-0.21, 0, 0.008);
    const rHandle = new THREE.Mesh(new RoundedBoxGeometry(0.014, 0.16, 0.022, 2, 0.004), steelMat);
    rHandle.position.set(-0.39, 0.04, 0.02);
    rightDoorPivot.add(rFrame, rGlass, rHandle);

    fridgeGrp.add(leftDoorPivot, rightDoorPivot);
    this.scene.add(fridgeGrp);
    this.animatedParts.fridge = {
      open: false,
      leftPivot: leftDoorPivot,
      rightPivot: rightDoorPivot,
      angle: 0,
    };
    this.registerInteractive(lGlass, { kind: 'toggle_fridge', label: 'TAP: OPEN/CLOSE MILK FRIDGE' });
    this.registerInteractive(rGlass, { kind: 'toggle_fridge', label: 'TAP: OPEN/CLOSE MILK FRIDGE' });
    this.registerInteractive(lFrame, { kind: 'toggle_fridge', label: 'TAP: OPEN/CLOSE MILK FRIDGE' });
    this.registerInteractive(rFrame, { kind: 'toggle_fridge', label: 'TAP: OPEN/CLOSE MILK FRIDGE' });
    this.registerInteractive(lHandle, { kind: 'toggle_fridge', label: 'TAP: OPEN/CLOSE MILK FRIDGE' });
    this.registerInteractive(rHandle, { kind: 'toggle_fridge', label: 'TAP: OPEN/CLOSE MILK FRIDGE' });

    // 5. Sub-Zero -86°C Blast-Chiller Drawer (x = -0.02, y = 0.56, z = 0.36)
    const cryoChassis = new THREE.Group();
    cryoChassis.position.set(-0.02, 0.54, 0.34);
    const cryoFrame = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.42, 0.42, 2, 0.008), steelMat);
    cryoChassis.add(cryoFrame);

    // Digital Red LED "-86.0°C" Readout above drawer
    const ledCanvas = document.createElement('canvas');
    ledCanvas.width = 256;
    ledCanvas.height = 64;
    const lctx = ledCanvas.getContext('2d');
    lctx.fillStyle = '#0c0d10';
    lctx.fillRect(0, 0, 256, 64);
    lctx.fillStyle = '#ff3636';
    lctx.font = 'bold 42px monospace';
    lctx.textAlign = 'center';
    lctx.fillText('-86.0°C', 128, 46);
    const ledTex = new THREE.CanvasTexture(ledCanvas);
    const ledPanel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.16, 0.042),
      new THREE.MeshBasicMaterial({ map: ledTex })
    );
    ledPanel.position.set(0.16, 0.24, 0.215);
    cryoChassis.add(ledPanel);

    const cryoDrawer = new THREE.Group();
    const cryoInnerMat = new THREE.MeshStandardMaterial({
      color: 0x1a2028,
      roughness: 0.82,
      metalness: 0.14,
    });
    const cryoFace = new THREE.Mesh(new RoundedBoxGeometry(0.52, 0.17, 0.028, 2, 0.006), steelMat);
    cryoFace.position.set(0, -0.045, 0.20);
    const cryoHandle = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.018, 0.032, 2, 0.005), steelMat);
    cryoHandle.position.set(0, -0.015, 0.228);

    // Open-top dark matte tray so white -86°C frosted glasses stand out with high contrast & unobstructed top access
    const cryoFloor = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.02, 0.38), cryoInnerMat);
    cryoFloor.position.set(0, -0.06, 0.0);
    const cryoWallL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.09, 0.38), cryoInnerMat);
    cryoWallL.position.set(-0.23, -0.015, 0.0);
    const cryoWallR = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.09, 0.38), cryoInnerMat);
    cryoWallR.position.set(0.23, -0.015, 0.0);
    const cryoWallBack = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.11, 0.02), cryoInnerMat);
    cryoWallBack.position.set(0, -0.005, -0.18);
    const cryoLedTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.008, 0.008),
      new THREE.MeshBasicMaterial({ color: 0x56d8f5 })
    );
    cryoLedTrim.position.set(0, 0.044, -0.168);

    const coasterGeo = new THREE.RingGeometry(0.033, 0.044, 24);
    coasterGeo.rotateX(-Math.PI / 2);
    const coasterMat = new THREE.MeshBasicMaterial({
      color: 0x56d8f5,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide,
    });
    const coasterL = new THREE.Mesh(coasterGeo, coasterMat);
    coasterL.position.set(-0.11, -0.049, 0.02);
    const coasterR = new THREE.Mesh(coasterGeo, coasterMat);
    coasterR.position.set(0.11, -0.049, 0.02);

    cryoDrawer.add(cryoFace, cryoHandle, cryoFloor, cryoWallL, cryoWallR, cryoWallBack, cryoLedTrim, coasterL, coasterR);
    cryoChassis.add(cryoDrawer);
    this.scene.add(cryoChassis);

    this.animatedParts.cryoDrawer = {
      mesh: cryoDrawer,
      open: false,
      closedZ: 0.02,
      openZ: 0.45,
    };
    cryoDrawer.position.z = 0.02;
    this.registerInteractive(cryoFace, { kind: 'toggle_cryo', label: 'TAP: OPEN/CLOSE -86°C CHILLER' });
    this.registerInteractive(cryoHandle, { kind: 'toggle_cryo', label: 'TAP: OPEN/CLOSE -86°C CHILLER' });

    // Cryogenic cascading vapor particles around -86°C drawer (kept subtle so glasses remain crystal clear)
    const cryoGeo = new THREE.BufferGeometry();
    const cryoPos = new Float32Array(36 * 3);
    for (let i = 0; i < 36; i++) {
      cryoPos[i * 3] = -0.02 + (Math.random() - 0.5) * 0.36;
      cryoPos[i * 3 + 1] = 0.34 + Math.random() * 0.24;
      cryoPos[i * 3 + 2] = 0.72 + Math.random() * 0.20;
    }
    cryoGeo.setAttribute('position', new THREE.BufferAttribute(cryoPos, 3));
    const cryoMat = new THREE.PointsMaterial({
      color: 0xd6f3ff,
      size: 0.055,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const cryoPts = new THREE.Points(cryoGeo, cryoMat);
    this.scene.add(cryoPts);
    this.animatedParts.cryoVapor = { points: cryoPts, mat: cryoMat };

    // 6. Curved Glass Pastry Display Case (x = 3.22, z = -0.04)
    const caseGrp = new THREE.Group();
    caseGrp.position.set(3.22, 0.922, -0.04);
    const caseBase = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.05, 0.54, 2, 0.008), steelMat);
    caseBase.position.y = 0.025;
    caseGrp.add(caseBase);

    const domeGlass = this.mats.createGlassMaterial({ color: 0xf9fcff, xrOpacity: 0.20, side: THREE.DoubleSide });
    const curvedFront = new THREE.Mesh(
      new THREE.CylinderGeometry(0.27, 0.27, 0.58, 24, 1, true, 0, Math.PI * 0.55),
      domeGlass
    );
    curvedFront.rotation.z = Math.PI / 2;
    curvedFront.position.set(0, 0.16, 0.02);
    caseGrp.add(curvedFront);
    const shelfMid = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.01, 0.38), domeGlass);
    shelfMid.position.set(0, 0.21, 0.02);
    caseGrp.add(shelfMid);

    // Pastries: croissants, cinnamon rolls, tiramisu slices
    const pastryMat = new THREE.MeshStandardMaterial({
      map: this.tex.getPastryTexture('croissant'),
      roughness: 0.62,
    });
    const platterMat = new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.2 });
    const platter1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.012, 24), platterMat);
    platter1.position.set(-0.14, 0.06, 0.02);
    caseGrp.add(platter1);
    for (let i = 0; i < 3; i++) {
      const croiss = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.016, 10, 18, Math.PI * 1.15), pastryMat);
      croiss.rotation.x = Math.PI / 2;
      croiss.rotation.z = i * 1.4;
      croiss.position.set(-0.14 + (i - 1) * 0.05, 0.082, 0.02 + (i % 2) * 0.04);
      caseGrp.add(croiss);
    }

    const platter2 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.13, 0.012, 24), platterMat);
    platter2.position.set(0.14, 0.06, 0.02);
    caseGrp.add(platter2);
    for (let i = 0; i < 3; i++) {
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.034, 16), pastryMat);
      roll.position.set(0.14 + (i - 1) * 0.055, 0.084, 0.02);
      caseGrp.add(roll);
    }

    // Sliced tiramisu on upper shelf
    for (let i = 0; i < 2; i++) {
      const tira = new THREE.Mesh(
        new RoundedBoxGeometry(0.075, 0.046, 0.055, 2, 0.004),
        new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.5 })
      );
      tira.position.set(-0.08 + i * 0.14, 0.24, 0.02);
      const cocoaTop = new THREE.Mesh(
        new THREE.BoxGeometry(0.072, 0.006, 0.052),
        new THREE.MeshStandardMaterial({ color: 0x3f2011, roughness: 0.92 })
      );
      cocoaTop.position.set(-0.08 + i * 0.14, 0.264, 0.02);
      caseGrp.add(tira, cocoaTop);
    }
    this.scene.add(caseGrp);

    // 7. POS Tablet, Receipt Printer, Oak Serving Tray (5 slots), Brass Service Bell
    // POS Tablet Stand (x = 2.78, z = -0.06)
    const posGrp = new THREE.Group();
    posGrp.position.set(2.76, 0.922, -0.06);
    posGrp.rotation.y = -0.25;
    const posStand = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.055, 0.13, 16), blackMat);
    posStand.position.y = 0.065;
    const posBezel = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.18, 0.014, 2, 0.005), blackMat);
    posBezel.position.set(0, 0.17, 0.02);
    posBezel.rotation.x = -0.45;
    posGrp.add(posStand, posBezel);

    const posCanvas = document.createElement('canvas');
    posCanvas.width = 512;
    posCanvas.height = 360;
    const posTex = new THREE.CanvasTexture(posCanvas);
    posTex.colorSpace = THREE.SRGBColorSpace;
    const posScreen = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.16),
      new THREE.MeshBasicMaterial({ map: posTex })
    );
    posScreen.position.set(0, 0.17, 0.028);
    posScreen.rotation.x = -0.45;
    posGrp.add(posScreen);
    this.scene.add(posGrp);
    this.animatedParts.pos = { canvas: posCanvas, tex: posTex, screenMesh: posScreen };

    // POS Interactive Hit Zones (Bottom buttons closer in +Z, upper main screen for accepting order)
    const posBtnGeo = new THREE.BoxGeometry(0.072, 0.046, 0.024);
    const btnMode = new THREE.Mesh(posBtnGeo, new THREE.MeshBasicMaterial({ visible: false }));
    btnMode.position.set(-0.078, -0.048, 0.014);
    posScreen.add(btnMode);
    this.registerInteractive(btnMode, { kind: 'pos_mode', label: 'TAP: SWITCH SHOWCASE / SANDBOX' });

    const btnNext = new THREE.Mesh(posBtnGeo, new THREE.MeshBasicMaterial({ visible: false }));
    btnNext.position.set(0.0, -0.048, 0.014);
    posScreen.add(btnNext);
    this.registerInteractive(btnNext, { kind: 'pos_ticket', label: 'TAP: NEXT TICKET / VARIANT' });

    const btnClear = new THREE.Mesh(posBtnGeo, new THREE.MeshBasicMaterial({ visible: false }));
    btnClear.position.set(0.078, -0.048, 0.014);
    posScreen.add(btnClear);
    this.registerInteractive(btnClear, { kind: 'pos_clear', label: 'TAP: CLEAR SERVING TRAY' });

    this.registerInteractive(posScreen, { kind: 'pos_accept', label: 'TAP POS TABLET: ACCEPT & PRINT ORDER' });

    // Receipt Printer beside POS
    const printer = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.095, 0.14, 2, 0.008), blackMat);
    printer.position.set(2.58, 0.968, -0.14);
    const receipt = new THREE.Mesh(
      new THREE.PlaneGeometry(0.065, 0.09),
      new THREE.MeshStandardMaterial({ color: 0xfaf7ef, roughness: 0.7, side: THREE.DoubleSide })
    );
    receipt.position.set(2.58, 1.03, -0.10);
    receipt.rotation.x = -0.2;
    this.scene.add(printer, receipt);

    // Oak Serving Tray (5 slots for finished 2026 showcase drinks)
    const oakMaps = this.tex.getWood('oak', 1.5, 1);
    const oakMat = new THREE.MeshStandardMaterial({ ...oakMaps, roughness: 0.36 });
    const trayGrp = new THREE.Group();
    trayGrp.position.set(2.26, 0.922, 0.16);
    const trayBase = new THREE.Mesh(new RoundedBoxGeometry(0.72, 0.018, 0.24, 3, 0.006), oakMat);
    trayBase.position.y = 0.009;
    trayBase.receiveShadow = true;
    trayGrp.add(trayBase);
    for (const [bx, bz, bw, bd] of [
      [0, -0.115, 0.72, 0.016],
      [0, 0.115, 0.72, 0.016],
      [-0.355, 0, 0.016, 0.24],
      [0.355, 0, 0.016, 0.24],
    ]) {
      const rail = new THREE.Mesh(new RoundedBoxGeometry(bw, 0.028, bd, 2, 0.004), oakMat);
      rail.position.set(bx, 0.016, bz);
      trayGrp.add(rail);
    }
    this.scene.add(trayGrp);

    for (let i = 0; i < 5; i++) {
      this.registerWorkSocket({
        id: `tray_${i}`,
        label: `TAP: SERVE TO TRAY SLOT ${i + 1}`,
        accepts: ['vessel'],
        isServingTray: true,
        slotIndex: i,
        pos: new THREE.Vector3(1.98 + i * 0.14, 0.94, 0.16),
        ringRadius: 0.036,
      });
    }

    // Brass Service Bell (x = 2.76, z = 0.24)
    const bellGrp = new THREE.Group();
    bellGrp.position.set(2.76, 0.922, 0.24);
    const bellBase = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.012, 24), blackMat);
    bellBase.position.y = 0.006;
    const bellDome = new THREE.Mesh(new THREE.SphereGeometry(0.04, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), brassMat);
    bellDome.position.y = 0.012;
    const bellPin = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.016, 12), brassMat);
    bellPin.position.y = 0.055;
    bellGrp.add(bellBase, bellDome, bellPin);
    this.scene.add(bellGrp);
    this.animatedParts.bellPin = bellPin;
    this.registerInteractive(bellDome, { kind: 'ring_bell', label: 'TAP: RING BELL (SHOWCASE ORBIT)' });

    // Diegetic Wooden Order Ticket Rail (raised at Serving Pass x = 2.08, y = 1.24, z = -0.26)
    const railGrp = new THREE.Group();
    railGrp.position.set(2.08, 0.922, -0.26);
    for (const px of [-0.28, 0.28]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.36, 12), brassMat);
      post.position.set(px, 0.18, 0);
      railGrp.add(post);
    }
    const ticketBar = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.034, 0.03, 2, 0.006), walnutPhysical);
    ticketBar.position.set(0, 0.36, 0);
    railGrp.add(ticketBar);

    const ticketCanvas = document.createElement('canvas');
    ticketCanvas.width = 512;
    ticketCanvas.height = 640;
    const ticketTex = new THREE.CanvasTexture(ticketCanvas);
    ticketTex.colorSpace = THREE.SRGBColorSpace;
    const ticketCard = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, 0.30),
      new THREE.MeshStandardMaterial({ map: ticketTex, roughness: 0.72, side: THREE.DoubleSide })
    );
    ticketCard.position.set(0, 0.21, 0.02);
    ticketCard.rotation.x = 0.04;
    railGrp.add(ticketCard);
    this.scene.add(railGrp);
    this.animatedParts.ticketCard = { canvas: ticketCanvas, tex: ticketTex, mesh: ticketCard };
    this.registerInteractive(ticketCard, { kind: 'pos_ticket', label: 'TAP: CYCLE ORDER TICKET' });
  }

  _buildBackBarRacks() {
    const blackMat = new THREE.MeshStandardMaterial({ ...this.tex.getPowderMetal('#1a1c1f'), metalness: 0.65, roughness: 0.45 });
    const oakMat = new THREE.MeshStandardMaterial({ ...this.tex.getWood('oak', 2, 1), roughness: 0.44 });
    const glassMat = this.mats.createGlassMaterial({ color: 0xf7fbff, xrOpacity: 0.22 });
    const beanTex = this.tex.getCoffeeBeanTexture();
    const beanMat = new THREE.MeshStandardMaterial({ map: beanTex, roughness: 0.36, metalness: 0.05 });

    // Lower back-bar credenza counter (z = 1.98)
    const credenza = new THREE.Mesh(new RoundedBoxGeometry(5.6, 0.86, 0.56, 3, 0.015), blackMat);
    credenza.position.set(0.1, 0.43, 1.98);
    credenza.receiveShadow = true;
    this.scene.add(credenza);
    const credTop = new THREE.Mesh(new RoundedBoxGeometry(5.68, 0.05, 0.62, 3, 0.012), oakMat);
    credTop.position.set(0.1, 0.885, 1.98);
    credTop.receiveShadow = true;
    this.scene.add(credTop);

    // Floor-to-ceiling black steel upright posts + floating oak shelves
    for (const px of [-2.4, -0.8, 0.8, 2.4]) {
      const post = new THREE.Mesh(new RoundedBoxGeometry(0.045, 2.9, 0.045, 2, 0.008), blackMat);
      post.position.set(px, 1.48, 2.02);
      this.scene.add(post);
    }
    for (const sy of [1.26, 1.72, 2.18]) {
      const shelf = new THREE.Mesh(new RoundedBoxGeometry(5.1, 0.036, 0.34, 2, 0.008), oakMat);
      shelf.position.set(0, sy, 2.04);
      shelf.castShadow = true;
      shelf.receiveShadow = true;
      this.scene.add(shelf);
    }

    // Illuminated Back-Wall Chalkboard Menu (centered at x = 0, y = 2.66, z = 2.22, facing -Z)
    const chalkTex = this.tex.getChalkboardMenu();
    const chalkFrame = new THREE.Mesh(new RoundedBoxGeometry(2.36, 1.18, 0.05, 2, 0.01), oakMat);
    chalkFrame.position.set(0, 2.74, 2.22);
    const chalkFace = new THREE.Mesh(
      new THREE.PlaneGeometry(2.22, 1.06),
      new THREE.MeshStandardMaterial({ map: chalkTex, roughness: 0.82 })
    );
    chalkFace.position.set(0, 2.74, 2.192);
    chalkFace.rotation.y = Math.PI; // Facing barista (-Z)
    this.scene.add(chalkFrame, chalkFace);

    // Interactive Bean Apothecary Jars on Back-Bar (Nusantara & International Single Origins!)
    const beanDefs = [
      { id: 'aceh_gayo', name: 'Aceh Gayo Wine', sub: 'Berry • Cacao Nib', x: -2.24, accent: '#b8434e' },
      { id: 'toraja_sapan', name: 'Toraja Sapan', sub: 'Herbal • Dark Spice', x: -1.86, accent: '#4a8b6f' },
      { id: 'kintamani_bali', name: 'Kintamani Bali', sub: 'Mandarin • Honey', x: -1.48, accent: '#e08b36' },
      { id: 'ethiopia', name: 'Ethiopia Yirgacheffe', sub: 'Floral • Bergamot', x: -1.10, accent: '#d97757' },
      { id: 'colombia', name: 'Colombia Pink Bourbon', sub: 'Peach • Jasmine', x: -0.72, accent: '#d65d82' },
      { id: 'house', name: 'House Espresso Blend', sub: 'Dark Choc • Hazelnut', x: -0.34, accent: '#c89b54' },
    ];
    const beanGeo = new THREE.SphereGeometry(0.007, 8, 6);
    beanGeo.scale(1.4, 0.72, 0.95);

    for (const bd of beanDefs) {
      const jarGrp = new THREE.Group();
      jarGrp.position.set(bd.x, 1.28, 2.02);
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.070, 0.070, 0.22, 24), glassMat);
      jar.position.y = 0.11;
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.072, 0.032, 24), oakMat);
      lid.position.y = 0.23;
      const label = new THREE.Mesh(
        new THREE.CylinderGeometry(0.071, 0.071, 0.075, 24, 1, true, -0.7, 1.4),
        new THREE.MeshStandardMaterial({ map: this.tex.getLabelTexture(bd.name, bd.sub, bd.accent), roughness: 0.5 })
      );
      label.rotation.y = Math.PI;
      label.position.y = 0.11;
      jarGrp.add(jar, lid, label);

      // Instanced beans inside jar
      const inst = new THREE.InstancedMesh(beanGeo, beanMat, 65);
      const d = new THREE.Object3D();
      for (let i = 0; i < 65; i++) {
        const ang = i * 2.399;
        const rad = ((i % 7) / 7) * 0.05;
        d.position.set(Math.cos(ang) * rad, 0.02 + Math.floor(i / 10) * 0.022, Math.sin(ang) * rad);
        d.rotation.set(i * 0.7, i * 1.1, i * 0.4);
        d.updateMatrix();
        inst.setMatrixAt(i, d.matrix);
      }
      jarGrp.add(inst);
      this.scene.add(jarGrp);
      this.registerInteractive(jar, {
        kind: 'select_bean',
        beanId: bd.id,
        beanName: bd.name,
        label: `TAP: LOAD ${bd.name.toUpperCase()}`,
      });
    }

    // Retail Nusantara & International Reserve Coffee Bags / Tins (lower right rack x = 0.08..2.26)
    const retailOrigins = [
      { title: 'Flores Bajawa', sub: 'Natural Cocoa', bg: '#221c18', accent: '#c97b42', tin: false },
      { title: 'Java Preanger', sub: 'Honey Spice', bg: '#b99164', accent: '#3d5a45', tin: false },
      { title: 'Papua Wamena', sub: 'Caramel Apple', bg: '#1b1d22', accent: '#6fa87a', tin: true },
      { title: 'Mandailing Gold', sub: 'Cedar • Dark Malt', bg: '#2c221b', accent: '#e7b96b', tin: false },
      { title: 'Panama Geisha', sub: 'Boquete Micro-Lot', bg: '#f3ece0', accent: '#c28b3b', tin: true },
      { title: 'Kenya SL28 AA', sub: 'Blackcurrant', bg: '#1e1f24', accent: '#b84b6b', tin: false },
      { title: 'Guatemala Antigua', sub: 'Volcanic Choc', bg: '#b99164', accent: '#8c3f2b', tin: false },
      { title: 'Costa Rica Tarrazu', sub: 'Honey Citrus', bg: '#202428', accent: '#d99a44', tin: true },
    ];
    for (let i = 0; i < retailOrigins.length; i++) {
      const ro = retailOrigins[i];
      const bx = 0.14 + i * 0.28;
      const bodyMat = new THREE.MeshStandardMaterial({ color: ro.bg, roughness: ro.tin ? 0.28 : 0.72, metalness: ro.tin ? 0.55 : 0.04 });
      const pkg = ro.tin
        ? new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.18, 22), bodyMat)
        : new THREE.Mesh(new RoundedBoxGeometry(0.115, 0.21, 0.075, 2, 0.01), bodyMat);
      pkg.position.set(bx, ro.tin ? 1.37 : 1.385, 2.02);
      const lbl = new THREE.Mesh(
        new THREE.PlaneGeometry(0.095, 0.11),
        new THREE.MeshStandardMaterial({ map: this.tex.getLabelTexture(ro.title, ro.sub, ro.accent), roughness: 0.45 })
      );
      lbl.rotation.y = Math.PI;
      lbl.position.set(bx, 1.38, ro.tin ? 1.966 : 1.981);
      this.scene.add(pkg, lbl);
    }

    // Stacked porcelain cups & ceramic bowls on left middle shelf (y = 1.74)
    const porcMat = new THREE.MeshStandardMaterial({ color: 0xf7f3eb, roughness: 0.18 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xdca852, metalness: 0.9, roughness: 0.24 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xc97442, metalness: 0.92, roughness: 0.22 });
    const steelMat = new THREE.MeshStandardMaterial({ ...this.tex.getBrushedSteel(1, 1), metalness: 0.9, roughness: 0.22 });
    for (let s = 0; s < 4; s++) {
      for (let h = 0; h < 2; h++) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.068, 20), porcMat);
        cup.position.set(-2.15 + s * 0.14, 1.775 + h * 0.048, 2.02);
        this.scene.add(cup);
      }
    }

    // Middle Shelf (y = 1.74): Connoisseur Manual Brew Museum (Chemex, Syphon, Moka Pot, V60, Cezve, Chawan)
    // 1. Hourglass Glass Chemex with oak collar + rawhide tie (-1.20)
    const chemexBot = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.068, 0.13, 20), glassMat);
    chemexBot.position.set(-1.20, 1.805, 2.02);
    const chemexTop = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.030, 0.11, 20, 1, true), glassMat);
    chemexTop.position.set(-1.20, 1.925, 2.02);
    const chemexCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.045, 16), oakMat);
    chemexCollar.position.set(-1.20, 1.87, 2.02);
    const rawhideTie = new THREE.Mesh(
      new THREE.TorusGeometry(0.038, 0.0035, 8, 18),
      new THREE.MeshStandardMaterial({ color: 0x8b4d24, roughness: 0.72 })
    );
    rawhideTie.rotation.x = Math.PI / 2;
    rawhideTie.position.set(-1.20, 1.87, 2.02);
    this.scene.add(chemexBot, chemexTop, chemexCollar, rawhideTie);

    // 2. Twin-Globe Syphon Vacuum Brewer (-0.78)
    const syphStand = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.062, 0.014, 16), blackMat);
    syphStand.position.set(-0.78, 1.745, 2.02);
    const syphGlobe1 = new THREE.Mesh(new THREE.SphereGeometry(0.052, 18, 14), glassMat);
    syphGlobe1.position.set(-0.78, 1.805, 2.02);
    const syphGlobe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.10, 18), glassMat);
    syphGlobe2.position.set(-0.78, 1.925, 2.02);
    this.scene.add(syphStand, syphGlobe1, syphGlobe2);

    // 3. Classic Octagonal Bialetti Moka Express on Olivewood Board + Red/Silver illy CLASSICO Tin (-0.36..-0.17)
    const mokaBoard = new THREE.Mesh(
      new RoundedBoxGeometry(0.18, 0.016, 0.14, 2, 0.005),
      new THREE.MeshStandardMaterial({ ...this.tex.getWood('walnut', 1, 1), roughness: 0.42 })
    );
    mokaBoard.position.set(-0.36, 1.746, 2.02);
    const mokaBot = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.056, 0.082, 8), steelMat);
    mokaBot.position.set(-0.36, 1.795, 2.02);
    const mokaWaist = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.040, 0.012, 12), blackMat);
    mokaWaist.position.set(-0.36, 1.838, 2.02);
    const mokaTop = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.039, 0.092, 8), steelMat);
    mokaTop.position.set(-0.36, 1.89, 2.02);
    const mokaLidKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.014, 0.022, 10), blackMat);
    mokaLidKnob.position.set(-0.36, 1.946, 2.02);
    const mokaHandleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.32, 1.92, 2.02),
      new THREE.Vector3(-0.282, 1.92, 2.02),
      new THREE.Vector3(-0.278, 1.84, 2.02),
      new THREE.Vector3(-0.312, 1.825, 2.02),
    ]);
    const mokaHandle = new THREE.Mesh(new THREE.TubeGeometry(mokaHandleCurve, 12, 0.0055, 8, false), blackMat);
    const mokaValve = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.008, 8), brassMat);
    mokaValve.rotation.x = Math.PI / 2;
    mokaValve.position.set(-0.36, 1.815, 1.97);
    const illyTin = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.145, 22), steelMat);
    illyTin.position.set(-0.17, 1.812, 2.02);
    const illyBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.046, 0.068, 22, 1, true, -0.9, 1.8),
      new THREE.MeshStandardMaterial({ map: this.tex.getLabelTexture('illy', 'CLASSICO ROAST', '#c82026', '#f2efe9'), roughness: 0.35 })
    );
    illyBand.rotation.y = Math.PI;
    illyBand.position.set(-0.17, 1.812, 2.02);
    const illyCap = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.014, 22), new THREE.MeshStandardMaterial({ color: 0xc82026, roughness: 0.28 }));
    illyCap.position.set(-0.17, 1.89, 2.02);
    this.scene.add(mokaBoard, mokaBot, mokaWaist, mokaTop, mokaLidKnob, mokaHandle, mokaValve, illyTin, illyBand, illyCap);

    // Prosumer Automatic Bean-to-Cup Machines on Lower Credenza Surface (y = 0.91, z = 1.96, facing -Z)
    // A. White/Chrome Jura Automatic Machine (x = 1.55)
    const jura = new THREE.Group();
    jura.position.set(1.55, 0.91, 1.96);
    jura.rotation.y = Math.PI;
    const jBody = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.35, 0.34, 3, 0.014), porcMat);
    jBody.position.y = 0.175;
    const jFront = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.31, 0.02, 2, 0.008), blackMat);
    jFront.position.set(0, 0.18, 0.172);
    const jTank = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.28, 18), glassMat);
    jTank.position.set(-0.16, 0.17, -0.02);
    const jSpoutBlock = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.06, 0.075, 2, 0.008), steelMat);
    jSpoutBlock.position.set(0, 0.18, 0.21);
    const jCup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.056, 16), porcMat);
    jCup.position.set(0, 0.052, 0.21);
    const jTray = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.024, 0.12, 2, 0.005), steelMat);
    jTray.position.set(0, 0.012, 0.21);
    jura.add(jBody, jFront, jTank, jSpoutBlock, jCup, jTray);
    this.scene.add(jura);

    // B. Matte-Black LatteGo Automatic Espresso Machine with Frosted Milk Carafe (x = 2.22)
    const lgo = new THREE.Group();
    lgo.position.set(2.22, 0.91, 1.96);
    lgo.rotation.y = Math.PI;
    const lBody = new THREE.Mesh(new RoundedBoxGeometry(0.25, 0.36, 0.34, 3, 0.014), blackMat);
    lBody.position.y = 0.18;
    const lPanel = new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.085, 0.025, 2, 0.006), blackMat);
    lPanel.position.set(0, 0.295, 0.175);
    lPanel.rotation.x = -0.35;
    const lCarafe = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.030, 0.145, 16), glassMat);
    lCarafe.position.set(-0.065, 0.13, 0.205);
    const lMilkFill = new THREE.Mesh(new THREE.CylinderGeometry(0.030, 0.027, 0.11, 14), porcMat);
    lMilkFill.position.set(-0.065, 0.115, 0.205);
    const lSpout = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.065, 0.055, 2, 0.006), steelMat);
    lSpout.position.set(0.03, 0.175, 0.205);
    const lCup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.056, 16), glassMat);
    lCup.position.set(0.03, 0.052, 0.205);
    const lTray = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.022, 0.11, 2, 0.005), steelMat);
    lTray.position.set(0, 0.011, 0.205);
    lgo.add(lBody, lPanel, lCarafe, lMilkFill, lSpout, lCup, lTray);
    this.scene.add(lgo);

    // 4. Matte Pour-Over Kettle & Ribbed Copper Origami Dripper (+0.10..+0.46)
    const kettleDisplay = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 0.14, 20), blackMat);
    kettleDisplay.position.set(0.10, 1.81, 2.02);
    const origCup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.036, 0.085, 16), glassMat);
    origCup.position.set(0.46, 1.78, 2.02);
    const origCone = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.085, 16, 1, true), copperMat);
    origCone.rotation.x = Math.PI;
    origCone.position.set(0.46, 1.865, 2.02);
    this.scene.add(kettleDisplay, origCup, origCone);

    // 5. Copper Turkish Cezve Pot & Matcha Ceramic Chawan Bowl (+0.95..+1.38)
    const cezve = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.054, 0.095, 18), copperMat);
    cezve.position.set(0.95, 1.788, 2.02);
    const cezveHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.14, 8), brassMat);
    cezveHandle.rotation.z = 0.85;
    cezveHandle.position.set(1.04, 1.83, 2.02);
    const chawan = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.044, 0.075, 20),
      new THREE.MeshStandardMaterial({ color: 0x3b493f, roughness: 0.42 })
    );
    chawan.position.set(1.38, 1.778, 2.02);
    this.scene.add(cezve, cezveHandle, chawan);

    // 6. Collectible Ceramic Canisters & Brass Tamper Trophy (+1.78..+2.20)
    for (let i = 0; i < 3; i++) {
      const mug = new THREE.Mesh(
        new THREE.CylinderGeometry(0.044, 0.042, 0.09, 18),
        new THREE.MeshStandardMaterial({ color: [0x2b3440, 0xc76d44, 0xe8dfd1][i], roughness: 0.25 })
      );
      mug.position.set(1.76 + i * 0.15, 1.785, 2.02);
      this.scene.add(mug);
    }
    const brassTrophy = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.10, 20), brassMat);
    brassTrophy.position.set(2.24, 1.79, 2.02);
    this.scene.add(brassTrophy);

    // Trailing pothos & monstera plants + amber apothecary glass bottles on top shelf (y = 2.20)
    const terraMat = new THREE.MeshStandardMaterial({ color: 0xb86646, roughness: 0.78 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3b6e39, roughness: 0.52, side: THREE.DoubleSide });
    const amberGlass = new THREE.MeshStandardMaterial({ color: 0xb45e16, roughness: 0.16, metalness: 0.08, transparent: true, opacity: 0.86 });
    for (const ax of [-1.72, -1.56, 1.56, 1.72]) {
      const ab = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.034, 0.19, 16), amberGlass);
      ab.position.set(ax, 2.295, 2.02);
      this.scene.add(ab);
    }
    for (const px of [-2.1, 2.1]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.14, 18), terraMat);
      pot.position.set(px, 2.27, 2.02);
      this.scene.add(pot);
      for (let l = 0; l < 10; l++) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), leafMat);
        leaf.scale.set(1.2, 0.15, 0.85);
        const ang = (l / 10) * Math.PI * 2;
        leaf.position.set(px + Math.cos(ang) * 0.11, 2.34 - (l % 3) * 0.07, 2.02 + Math.sin(ang) * 0.1);
        leaf.rotation.set(0.4, ang, 0.3);
        this.scene.add(leaf);
      }
    }
  }

  _buildOverheadRack() {
    const ironMat = new THREE.MeshStandardMaterial({ ...this.tex.getPowderMetal('#16181b'), metalness: 0.75, roughness: 0.38 });
    const glassMat = this.mats.createGlassMaterial({ color: 0xffffff, xrOpacity: 0.22 });
    const rack = new THREE.Group();
    rack.position.set(0.2, 2.42, 0.02);

    // Perimeter frame + ceiling rods
    for (const [fx, fz, fw, fd] of [
      [0, -0.28, 5.4, 0.03],
      [0, 0.28, 5.4, 0.03],
      [-2.7, 0, 0.03, 0.56],
      [2.7, 0, 0.03, 0.56],
    ]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(fw, 0.03, fd), ironMat);
      bar.position.set(fx, 0, fz);
      rack.add(bar);
    }
    for (const rx of [-2.3, -0.8, 0.8, 2.3]) {
      for (const rz of [-0.26, 0.26]) {
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.15, 10), ironMat);
        rod.position.set(rx, 0.58, rz);
        rack.add(rod);
      }
    }

    // Upside-down hanging stemmed glassware
    for (let i = 0; i < 12; i++) {
      const gx = -2.0 + i * 0.36;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.09, 10), glassMat);
      stem.position.set(gx, -0.06, -0.14);
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.005, 16), glassMat);
      foot.position.set(gx, -0.015, -0.14);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.016, 0.08, 16, 1, true), glassMat);
      bowl.position.set(gx, -0.14, -0.14);
      rack.add(stem, foot, bowl);
    }

    // Glowing warm-filament Edison bulbs hanging down
    const filamentMat = new THREE.MeshBasicMaterial({ color: 0xffd180 });
    const bulbGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0xffe4b8,
      transparent: true,
      opacity: 0.45,
      roughness: 0.05,
    });
    for (const bx of [-2.2, -0.7, 0.8, 2.3]) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.24, 8), ironMat);
      cord.position.set(bx - 0.2, -0.12, 0.14);
      const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 12), ironMat);
      socket.position.set(bx - 0.2, -0.24, 0.14);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 16), bulbGlassMat);
      bulb.scale.set(1, 1.32, 1);
      bulb.position.set(bx - 0.2, -0.30, 0.14);
      const fil = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0025, 8, 16), filamentMat);
      fil.position.set(bx - 0.2, -0.30, 0.14);
      rack.add(cord, socket, bulb, fil);
    }
    this.scene.add(rack);
  }

  _buildCustomerFloor() {
    const marbleMat = new THREE.MeshStandardMaterial({ ...this.tex.getMarble(1, 1), roughness: 0.16 });
    const oakMat = new THREE.MeshStandardMaterial({ ...this.tex.getWood('oak', 2, 1), roughness: 0.42 });
    const ironMat = new THREE.MeshStandardMaterial({ ...this.tex.getPowderMetal('#1b1d20'), metalness: 0.72, roughness: 0.4 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x9b5a2e, roughness: 0.56 });

    // 4 White-Marble Bistro Tables + Bentwood Chairs
    const bistroCoords = [
      [-2.8, -2.5],
      [-0.6, -2.6],
      [-2.6, -4.6],
      [0.4, -4.8],
    ];
    for (const [tx, tz] of bistroCoords) {
      const tGrp = new THREE.Group();
      tGrp.position.set(tx, 0, tz);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.032, 28), marbleMat);
      top.position.y = 0.75;
      top.castShadow = true;
      top.receiveShadow = true;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.72, 14), ironMat);
      col.position.y = 0.37;
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.025, 20), ironMat);
      foot.position.y = 0.012;
      tGrp.add(top, col, foot);

      // 2 bentwood chairs per bistro table
      for (const side of [-1, 1]) {
        const chair = new THREE.Group();
        chair.position.set(side * 0.62, 0, 0);
        chair.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.028, 20), oakMat);
        seat.position.y = 0.45;
        const back = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.016, 10, 20, Math.PI), oakMat);
        back.position.set(0, 0.66, -0.17);
        chair.add(seat, back);
        for (const [lx, lz] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]]) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.01, 0.45, 8), oakMat);
          leg.position.set(lx, 0.225, lz);
          chair.add(leg);
        }
        tGrp.add(chair);
      }
      this.scene.add(tGrp);
    }

    // 5th Table: Long Communal Oak High-Top Table + 4 Leather Barstools
    const highTop = new THREE.Group();
    highTop.position.set(2.55, 0, -3.7);
    const htSlab = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.055, 2.35, 3, 0.014), oakMat);
    htSlab.position.y = 1.02;
    htSlab.castShadow = true;
    htSlab.receiveShadow = true;
    highTop.add(htSlab);
    for (const lz of [-0.95, 0.95]) {
      const frame = new THREE.Mesh(new RoundedBoxGeometry(0.95, 1.0, 0.06, 2, 0.008), ironMat);
      frame.position.set(0, 0.5, lz);
      frame.castShadow = true;
      highTop.add(frame);
    }
    for (const [sx, sz] of [[-0.75, -0.6], [-0.75, 0.6], [0.75, -0.6], [0.75, 0.6]]) {
      const stool = new THREE.Group();
      stool.position.set(sx, 0, sz);
      const cushion = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 20), leatherMat);
      cushion.position.y = 0.72;
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.7, 12), ironMat);
      stem.position.y = 0.35;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.02, 20), ironMat);
      base.position.y = 0.01;
      stool.add(cushion, stem, base);
      highTop.add(stool);
    }
    this.scene.add(highTop);

    // Cozy Lounge Corner (-3.3, -6.5): Tan leather armchair + Fiddle-leaf fig tree
    const lounge = new THREE.Group();
    lounge.position.set(-3.2, 0, -6.4);
    lounge.rotation.y = 0.55;
    const seatCush = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.22, 0.72, 3, 0.04), leatherMat);
    seatCush.position.y = 0.34;
    const backRest = new THREE.Mesh(new RoundedBoxGeometry(0.76, 0.56, 0.18, 3, 0.04), leatherMat);
    backRest.position.set(0, 0.62, -0.28);
    backRest.rotation.x = -0.14;
    for (const ax of [-0.34, 0.34]) {
      const arm = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.34, 0.70, 3, 0.035), leatherMat);
      arm.position.set(ax, 0.48, 0);
      lounge.add(arm);
    }
    lounge.add(seatCush, backRest);
    this.scene.add(lounge);

    // Potted Fiddle-Leaf Fig Tree
    const figGrp = new THREE.Group();
    figGrp.position.set(-4.0, 0, -5.5);
    const figPot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.42, 20), new THREE.MeshStandardMaterial({ color: 0xe6dfd3, roughness: 0.6 }));
    figPot.position.y = 0.21;
    const figTrunk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 1.45, 10), new THREE.MeshStandardMaterial({ color: 0x5c4430, roughness: 0.9 }));
    figTrunk.position.y = 1.0;
    figGrp.add(figPot, figTrunk);
    const figLeafMat = new THREE.MeshStandardMaterial({ color: 0x356432, roughness: 0.46, side: THREE.DoubleSide });
    for (let i = 0; i < 16; i++) {
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), figLeafMat);
      leaf.scale.set(0.85, 0.08, 1.35);
      const a = i * 2.399;
      leaf.position.set(Math.cos(a) * 0.22, 1.05 + (i / 16) * 0.75, Math.sin(a) * 0.22);
      leaf.rotation.set(0.55, a, 0.2);
      figGrp.add(leaf);
    }
    this.scene.add(figGrp);
  }

  _buildCounterProps() {
    const steelMat = new THREE.MeshStandardMaterial({ ...this.tex.getBrushedSteel(1, 1), metalness: 0.9, roughness: 0.2 });
    const blackMat = new THREE.MeshStandardMaterial({ ...this.tex.getPowderMetal('#1a1c1f'), metalness: 0.6, roughness: 0.44 });
    const kraftMat = new THREE.MeshStandardMaterial({ color: 0xc29969, roughness: 0.8 });
    const cupPaperMat = new THREE.MeshStandardMaterial({ color: 0xf6f1e6, roughness: 0.72 });
    const porcMat = new THREE.MeshStandardMaterial({ color: 0xf8f4ec, roughness: 0.16 });
    const walnutMat = new THREE.MeshStandardMaterial({ ...this.tex.getWood('walnut', 1, 1), roughness: 0.34 });
    const glassMat = this.mats.createGlassMaterial({ color: 0xf7fbff, xrOpacity: 0.22 });

    // 1. Slanted Breville-Style Stainless Knock-Box beside Tamping Mat (x = -1.78, z = -0.02)
    const tubGrp = new THREE.Group();
    tubGrp.position.set(-1.78, 0.922, -0.02);
    const tubBody = new THREE.Mesh(new RoundedBoxGeometry(0.118, 0.125, 0.122, 2, 0.012), steelMat);
    tubBody.position.y = 0.062;
    tubBody.castShadow = true;
    const tubCollar = new THREE.Mesh(new RoundedBoxGeometry(0.122, 0.032, 0.128, 2, 0.008), blackMat);
    tubCollar.position.y = 0.128;
    tubCollar.rotation.x = 0.22;
    const tubBar = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.12, 12), blackMat);
    tubBar.rotation.z = Math.PI / 2;
    tubBar.position.set(0, 0.125, 0.015);
    tubGrp.add(tubBody, tubCollar, tubBar);
    this.scene.add(tubGrp);
    this.registerInteractive(tubBody, { kind: 'knock_puck', label: 'TAP: KNOCK SPENT PUCK' });

    // 2. Aluminum Bean Dosing Cup + Cupping Spoons near Single-Dose Grinder (x = -1.96, z = 0.22)
    const doseCup = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.024, 0.056, 20), steelMat);
    doseCup.position.set(-1.96, 0.95, 0.22);
    doseCup.castShadow = true;
    this.scene.add(doseCup);

    for (let i = 0; i < 2; i++) {
      const spoon = new THREE.Group();
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.002, 0.105), steelMat);
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), steelMat);
      bowl.scale.set(0.85, 0.28, 1.2);
      bowl.position.z = -0.055;
      spoon.add(handle, bowl);
      spoon.position.set(-1.32 + i * 0.032, 0.926, 0.02);
      spoon.rotation.y = 0.18 - i * 0.22;
      this.scene.add(spoon);
    }

    // 3. Tall Glass Pump Syrup Bottles with Curved Dispensers (clustered at x = 0.46..0.64, z = -0.22)
    const pumpSyrups = [
      { name: 'Vanilla Syrup', color: 0xe6b45c, x: 0.42, z: -0.22 },
      { name: 'Caramel Syrup', color: 0xc26e28, x: 0.52, z: -0.24 },
      { name: 'Hazelnut Syrup', color: 0x8f4c22, x: 0.62, z: -0.21 },
    ];
    for (const ps of pumpSyrups) {
      const bGrp = new THREE.Group();
      bGrp.position.set(ps.x, 0.922, ps.z);
      const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.036, 0.19, 20), glassMat);
      bottle.position.y = 0.095;
      const liquid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.031, 0.033, 0.145, 18),
        new THREE.MeshStandardMaterial({ color: ps.color, roughness: 0.16, transparent: true, opacity: 0.9 })
      );
      liquid.position.y = 0.075;
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.035, 14), glassMat);
      neck.position.y = 0.205;
      const pumpCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.02, 14), porcMat);
      pumpCollar.position.y = 0.225;
      const pumpStem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.045, 10), porcMat);
      pumpStem.position.y = 0.255;
      const pumpSpout = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.008, 0.045), porcMat);
      pumpSpout.position.set(0, 0.275, 0.018);
      const label = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0355, 0.0355, 0.075, 18, 1, true, -1.25, 2.5),
        new THREE.MeshStandardMaterial({ map: this.tex.getLabelTexture(ps.name, 'Pure Cane', '#c89b54'), roughness: 0.5 })
      );
      label.position.y = 0.095;
      bGrp.add(bottle, liquid, neck, pumpCollar, pumpStem, pumpSpout, label);
      this.scene.add(bGrp);
    }

    // 4. Countertop Display Milk Cartons beside Cold-Bar (Whole Milk + Oat Almond, x = 0.42..0.56, z = -0.05)
    const cartonDefs = [
      { title: 'OAT ALMOND', sub: 'Barista Edition', bg: '#f5ebd6', accent: '#6d9b4c', x: 0.44, z: -0.04, ry: 0.18 },
      { title: 'WHOLE MILK', sub: 'Fresh Farm 3.8%', bg: '#f7f9fc', accent: '#c93a3a', x: 0.57, z: -0.06, ry: -0.22 },
    ];
    for (const cd of cartonDefs) {
      const cGrp = new THREE.Group();
      cGrp.position.set(cd.x, 0.922, cd.z);
      cGrp.rotation.y = cd.ry;
      const body = new THREE.Mesh(
        new RoundedBoxGeometry(0.068, 0.145, 0.068, 2, 0.005),
        new THREE.MeshStandardMaterial({ map: this.tex.getLabelTexture(cd.title, cd.sub, cd.accent, cd.bg), roughness: 0.65 })
      );
      body.position.y = 0.072;
      const gable = new THREE.Mesh(
        new THREE.ConeGeometry(0.048, 0.032, 4),
        new THREE.MeshStandardMaterial({ color: cd.bg, roughness: 0.65 })
      );
      gable.rotation.y = Math.PI / 4;
      gable.position.y = 0.16;
      cGrp.add(body, gable);
      this.scene.add(cGrp);
    }

    // 5. Nested Takeaway Paper Cup Stacks + Lids + Ceramic Saucer Stack (Right & Center Bar)
    const stackSpots = [
      { x: 2.94, z: 0.24, count: 11, mat: kraftMat },
      { x: 2.94, z: 0.07, count: 9, mat: cupPaperMat },
    ];
    for (const st of stackSpots) {
      for (let i = 0; i < st.count; i++) {
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.041, 0.031, 0.092, 20), st.mat);
        cup.position.set(st.x, 0.968 + i * 0.015, st.z);
        this.scene.add(cup);
      }
    }
    // Black sip-lids stack
    for (let i = 0; i < 8; i++) {
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.044, 0.012, 20), blackMat);
      lid.position.set(2.94, 0.93 + i * 0.007, -0.10);
      this.scene.add(lid);
    }

    // Ceramic Saucer Stack + Stainless Double Jigger + Napkin Holder
    for (let i = 0; i < 6; i++) {
      const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.042, 0.011, 24), porcMat);
      saucer.position.set(1.44, 0.928 + i * 0.009, -0.02);
      this.scene.add(saucer);
    }
    const jiggerTop = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.006, 0.036, 16), steelMat);
    jiggerTop.position.set(0.35, 0.962, 0.30);
    const jiggerBot = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.018, 0.03, 16), steelMat);
    jiggerBot.position.set(0.35, 0.937, 0.30);
    this.scene.add(jiggerTop, jiggerBot);

    const napkinBox = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.075, 0.085, 2, 0.006), walnutMat);
    napkinBox.position.set(2.42, 0.96, -0.26);
    const napkins = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.03, 0.065), new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.9 }));
    napkins.position.set(2.42, 1.005, -0.26);
    this.scene.add(napkinBox, napkins);

    // Left-Side of Grinder Zone (x = -3.02..-2.54): Vacuum Bean Canisters, V60 Brew Stand, Dosing Tray, RDT Atomizer & Demitasse Cups
    const canisterDefs = [
      { title: 'Aceh Gayo Wine', sub: 'Nusantara Reserve', accent: '#b8434e', x: -2.86, z: -0.15 },
      { title: 'Panama Geisha', sub: 'Competition Lot', accent: '#e7b96b', x: -2.66, z: -0.17 },
    ];
    for (const cn of canisterDefs) {
      const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.165, 22), blackMat);
      tin.position.set(cn.x, 1.005, cn.z);
      tin.castShadow = true;
      const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.062, 0.022, 22), walnutMat);
      lid.position.set(cn.x, 1.095, cn.z);
      const lbl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.063, 0.063, 0.062, 22, 1, true, -0.75, 1.5),
        new THREE.MeshStandardMaterial({ map: this.tex.getLabelTexture(cn.title, cn.sub, cn.accent), roughness: 0.45 })
      );
      lbl.position.set(cn.x, 1.005, cn.z);
      this.scene.add(tin, lid, lbl);
    }

    // Walnut Pour-Over V60 Brew Station + Borosilicate Carafe (x = -2.86, z = 0.16)
    const v60Base = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.018, 0.15, 2, 0.004), walnutMat);
    v60Base.position.set(-2.86, 0.931, 0.16);
    const v60Post = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.19, 12), blackMat);
    v60Post.position.set(-2.86, 1.025, 0.11);
    const v60Arm = new THREE.Mesh(new THREE.RingGeometry(0.036, 0.044, 24), blackMat);
    v60Arm.rotation.x = Math.PI / 2;
    v60Arm.position.set(-2.86, 1.115, 0.16);
    const v60Carafe = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.054, 0.115, 20), glassMat);
    v60Carafe.position.set(-2.86, 0.998, 0.16);
    const v60Brew = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.050, 0.055, 18),
      new THREE.MeshStandardMaterial({ color: 0x6a280a, roughness: 0.14, transparent: true, opacity: 0.92 })
    );
    v60Brew.position.set(-2.86, 0.97, 0.16);
    const v60Cone = new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.085, 20, 1, true), glassMat);
    v60Cone.rotation.x = Math.PI;
    v60Cone.position.set(-2.86, 1.14, 0.16);
    const v60Paper = new THREE.Mesh(new THREE.ConeGeometry(0.049, 0.082, 18, 1, true), cupPaperMat);
    v60Paper.rotation.x = Math.PI;
    v60Paper.position.set(-2.86, 1.146, 0.16);
    this.scene.add(v60Base, v60Post, v60Arm, v60Carafe, v60Brew, v60Cone, v60Paper);

    // Ceramic Bean Cha-Cha Dosing Tray, Brass RDT Mist Atomizer, Folded Linen Towel, & Tasting Cups
    const chacha = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.03, 0.024, 18), porcMat);
    chacha.scale.set(1.25, 1, 0.9);
    chacha.position.set(-2.62, 0.934, 0.13);
    const rdtBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.013, 0.013, 0.072, 14),
      new THREE.MeshStandardMaterial({ color: 0xdca852, metalness: 0.88, roughness: 0.25 })
    );
    rdtBody.position.set(-2.56, 0.958, 0.23);
    const rdtNozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.018, 12), blackMat);
    rdtNozzle.position.set(-2.56, 1.003, 0.23);
    const towelCanvas = document.createElement('canvas');
    towelCanvas.width = 128;
    towelCanvas.height = 128;
    const tctx = towelCanvas.getContext('2d');
    tctx.fillStyle = '#e7e4dc';
    tctx.fillRect(0, 0, 128, 128);
    tctx.fillStyle = '#8b9096';
    for (let gx = 0; gx < 128; gx += 16) {
      for (let gy = 0; gy < 128; gy += 16) {
        if (((gx + gy) / 16) % 2 === 0) tctx.fillRect(gx, gy, 16, 16);
      }
    }
    const towelTex = new THREE.CanvasTexture(towelCanvas);
    towelTex.colorSpace = THREE.SRGBColorSpace;
    const towelStack = new THREE.Mesh(
      new RoundedBoxGeometry(0.115, 0.026, 0.165, 2, 0.008),
      new THREE.MeshStandardMaterial({ map: towelTex, roughness: 0.92 })
    );
    towelStack.position.set(-3.00, 0.935, -0.02);
    // Porcelain pastry plate with flaky butter croissant & jam ramekin (x = -2.42, z = 0.34)
    const pastryPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.062, 0.012, 24), porcMat);
    pastryPlate.position.set(-2.42, 0.928, 0.34);
    const croissantCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.048, 0.014, 0.022),
      new THREE.Vector3(-0.024, 0.026, -0.015),
      new THREE.Vector3(0.024, 0.026, -0.015),
      new THREE.Vector3(0.048, 0.014, 0.022),
    ]);
    const croissant = new THREE.Mesh(
      new THREE.TubeGeometry(croissantCurve, 16, 0.018, 10, false),
      new THREE.MeshStandardMaterial({ color: 0xc97b36, roughness: 0.68 })
    );
    croissant.position.set(-2.42, 0.932, 0.33);
    const jamRamekin = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.014, 14), porcMat);
    jamRamekin.position.set(-2.44, 0.938, 0.375);
    const jamFill = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.004, 14), new THREE.MeshStandardMaterial({ color: 0x9c1e26, roughness: 0.22 }));
    jamFill.position.set(-2.44, 0.945, 0.375);
    this.scene.add(towelStack, pastryPlate, croissant, jamRamekin, jamFill);
    for (let d = 0; d < 2; d++) {
      const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.030, 0.008, 18), porcMat);
      saucer.position.set(-2.62, 0.926, 0.29 + d * 0.095);
      const demi = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.018, 0.046, 16), porcMat);
      demi.position.set(-2.62, 0.953, 0.29 + d * 0.095);
      this.scene.add(saucer, demi);
    }
    this.scene.add(chacha, rdtBody, rdtNozzle, towelStack);
  }

  _buildCafePatrons() {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a886, roughness: 0.62 });
    const hairDark = new THREE.MeshStandardMaterial({ color: 0x241a14, roughness: 0.78 });
    const hairBrown = new THREE.MeshStandardMaterial({ color: 0x5c3a22, roughness: 0.72 });

    const createPatron = (coatHex, pantsHex, hairMat, seated = false) => {
      const p = new THREE.Group();
      const coatMat = new THREE.MeshStandardMaterial({ color: coatHex, roughness: 0.78 });
      const pantsMat = new THREE.MeshStandardMaterial({ color: pantsHex, roughness: 0.82 });

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.48, 16), coatMat);
      torso.position.y = seated ? 0.76 : 1.15;
      torso.scale.set(1.1, 1, 0.72);
      torso.castShadow = true;

      const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 12), coatMat);
      shoulders.scale.set(1.18, 0.55, 0.75);
      shoulders.position.y = seated ? 0.97 : 1.36;

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 16), skinMat);
      head.position.y = seated ? 1.15 : 1.54;

      const hair = new THREE.Mesh(new THREE.SphereGeometry(0.112, 16, 14, 0, Math.PI * 2, 0, Math.PI * 0.62), hairMat);
      hair.position.y = seated ? 1.165 : 1.555;
      hair.rotation.x = -0.15;

      p.add(torso, shoulders, head, hair);

      if (!seated) {
        const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.90, 14), pantsMat);
        legs.position.y = 0.45;
        p.add(legs);
      } else {
        const lap = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.12, 0.34, 2, 0.04), pantsMat);
        lap.position.set(0, 0.50, 0.12);
        p.add(lap);
      }

      // Left/Right relaxed arms
      for (const sx of [-0.19, 0.19]) {
        const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.42, 10), coatMat);
        arm.position.set(sx, seated ? 0.78 : 1.16, seated ? 0.08 : 0);
        arm.rotation.x = seated ? -0.55 : -0.1;
        arm.rotation.z = sx > 0 ? -0.14 : 0.14;
        p.add(arm);
      }
      return { group: p, head, baseY: 0 };
    };

    // 2 Queuing Guests near Espresso & Serving Pass (visible across bar!)
    const queueSpecs = [
      { x: 1.55, z: -1.05, ry: 0.18, coat: 0x3b4d3e, pants: 0x22262b, hair: hairDark },
      { x: 1.98, z: -1.28, ry: -0.12, coat: 0x9c6644, pants: 0x2a313b, hair: hairBrown },
    ];
    for (let i = 0; i < queueSpecs.length; i++) {
      const qs = queueSpecs[i];
      const pat = createPatron(qs.coat, qs.pants, qs.hair, false);
      pat.group.position.set(qs.x, 0, qs.z);
      pat.group.rotation.y = qs.ry;
      pat.phase = i * 1.9;
      this.scene.add(pat.group);
      this.patrons.push(pat);
    }

    // 3 Seated Guests at Customer Marble Bistro Tables
    const seatSpecs = [
      { x: -3.42, z: -2.50, ry: Math.PI / 2, coat: 0xd8c3a5, pants: 0x2f3540, hair: hairBrown },
      { x: 0.02, z: -2.60, ry: -Math.PI / 2, coat: 0x4a5568, pants: 0x1e2228, hair: hairDark },
      { x: -1.98, z: -4.60, ry: -Math.PI / 2, coat: 0x8b4a39, pants: 0x262930, hair: hairDark },
    ];
    for (let i = 0; i < seatSpecs.length; i++) {
      const ss = seatSpecs[i];
      const pat = createPatron(ss.coat, ss.pants, ss.hair, true);
      pat.group.position.set(ss.x, 0, ss.z);
      pat.group.rotation.y = ss.ry;
      pat.phase = i * 2.4 + 1.0;
      this.scene.add(pat.group);
      this.patrons.push(pat);
    }
  }

  _buildHotspotMarkers() {
    for (let i = 0; i < STATION_HOTSPOTS.length; i++) {
      const hs = STATION_HOTSPOTS[i];
      // Floor glowing brass beacon
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.14, 0.19, 32),
        new THREE.MeshBasicMaterial({ color: 0xf0be6f, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.copy(hs.markerPos);
      this.scene.add(ring);

      // Subtle countertop-edge brass station tab so the user doesn't even need to look straight down at the floor to jump stations
      const tab = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.036, 0.012, 20),
        new THREE.MeshStandardMaterial({ color: 0xdca852, metalness: 0.85, roughness: 0.25, emissive: 0x6b4510, emissiveIntensity: 0.45 })
      );
      tab.position.set(hs.pos.x, 0.928, 0.435);
      this.scene.add(tab);

      this.registerInteractive(ring, { kind: 'teleport', hotspotIndex: i, label: `TAP: MOVE TO ${hs.label.toUpperCase()}` });
      this.registerInteractive(tab, { kind: 'teleport', hotspotIndex: i, label: `TAP: MOVE TO ${hs.label.toUpperCase()}` });
      this.hotspotMarkers.push({ ring, tab, index: i });
    }

    // Walkable Bar Corridor Floor Plane + Floor Walk Ring Cursor + Underfoot Auto-Walk Toggle (like LabirinMimir!)
    const walkCorridor = new THREE.Mesh(
      new THREE.PlaneGeometry(6.3, 1.15),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
    );
    walkCorridor.rotation.x = -Math.PI / 2;
    walkCorridor.position.set(0.1, 0.005, 1.05);
    this.scene.add(walkCorridor);
    this.registerInteractive(walkCorridor, { kind: 'walk_floor', label: 'TAP / TATAP: JALAN KE TITIK LANTAI' });

    const floorRingGeo = new THREE.RingGeometry(0.08, 0.125, 28);
    floorRingGeo.rotateX(-Math.PI / 2);
    this.floorWalkCursorMesh = new THREE.Mesh(
      floorRingGeo,
      new THREE.MeshBasicMaterial({ color: 0x33f3ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })
    );
    this.floorWalkCursorMesh.position.set(0, 0.015, 1.02);
    this.floorWalkCursorMesh.visible = false;
    this.scene.add(this.floorWalkCursorMesh);

    const feetRingGeo = new THREE.RingGeometry(0.32, 0.44, 36);
    feetRingGeo.rotateX(-Math.PI / 2);
    this.walkToggleRingMesh = new THREE.Mesh(
      feetRingGeo,
      new THREE.MeshBasicMaterial({ color: 0x33f3ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })
    );
    this.walkToggleRingMesh.position.set(-2.05, 0.018, 1.02);
    this.scene.add(this.walkToggleRingMesh);
    this.registerInteractive(this.walkToggleRingMesh, { kind: 'walk_toggle', label: 'TATAP BAWAH: JALAN OTOMATIS ON/OFF' });
  }

  update(time, activeHotspotIndex) {
    // Dust motes drift gently in sunbeams
    if (this.dustPoints) {
      this.dustPoints.position.y = Math.sin(time * 0.4) * 0.06;
      this.dustPoints.position.x = Math.cos(time * 0.25) * 0.08;
    }

    // Animate fridge doors & drawers smoothly
    const fr = this.animatedParts.fridge;
    if (fr) {
      const targetA = fr.open ? 1.45 : 0.0;
      fr.angle += (targetA - fr.angle) * 0.14;
      fr.leftPivot.rotation.y = -fr.angle;
      fr.rightPivot.rotation.y = fr.angle;
      if (this.fridgeLight) {
        this.fridgeLight.intensity = fr.open || fr.angle > 0.05 ? 0.9 : 0.0;
      }
    }

    const kb = this.animatedParts.knockBox;
    if (kb) {
      const tz = kb.open ? kb.openZ : kb.closedZ;
      kb.mesh.position.z += (tz - kb.mesh.position.z) * 0.16;
    }

    const cd = this.animatedParts.cryoDrawer;
    if (cd) {
      const tz = cd.open ? cd.openZ : cd.closedZ;
      cd.mesh.position.z += (tz - cd.mesh.position.z) * 0.15;
    }

    // Cryo -86C heavy sinking vapor
    const cv = this.animatedParts.cryoVapor;
    if (cv) {
      const openFactor = cd?.open ? 0.28 : 0.05;
      cv.mat.opacity += (openFactor - cv.mat.opacity) * 0.1;
      const arr = cv.points.geometry.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] -= 0.0022;
        arr[i + 2] += 0.0012;
        if (arr[i + 1] < 0.25) {
          arr[i + 1] = 0.66;
          arr[i + 2] = 0.64 + Math.random() * 0.18;
        }
      }
      cv.points.geometry.attributes.position.needsUpdate = true;
    }

    // Highlight non-active hotspot markers
    for (const hm of this.hotspotMarkers) {
      const isCurrent = hm.index === activeHotspotIndex;
      hm.ring.material.opacity = isCurrent ? 0.18 : 0.62 + 0.15 * Math.sin(time * 3.0);
      hm.tab.material.emissiveIntensity = isCurrent ? 0.1 : 0.6 + 0.25 * Math.sin(time * 3.2);
    }

    // Subtle living cafe patron idle breathing & head glance
    for (const pat of this.patrons) {
      const t = time + pat.phase;
      pat.group.position.y = Math.sin(t * 1.4) * 0.006;
      pat.head.rotation.y = Math.sin(t * 0.65) * 0.14;
    }
  }
}
