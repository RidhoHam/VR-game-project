// Three.js Full VR Backrooms Survival: Center-Cursor-Only Gaze UI, Hybrid Navigation,
// Mystery Drops (AK-47 / Panci / Blue Lantern), 3-Fuse Exit Gate Objective,
// Unified Circle-vs-AABB Push-Out Collision, Wall Occlusion, and BFS Corridor AI.

const MAZE_HALF_EXTENT = 48;
const GRID_CELL_SIZE = 1.5;
const GRID_DIM = Math.floor((MAZE_HALF_EXTENT * 2) / GRID_CELL_SIZE); // 64x64

const state = {
    gameStatus: 'lobby', // 'lobby' | 'playing' | 'paused' | 'scare' | 'gameover' | 'win'
    behavior: 'idle',
    cutoutOutline: true,
    vhsEnabled: true,
    stereoEnabled: false,
    vrEntryDone: false,
    xrSupported: false,
    browArchMultiplier: 1.35,
    scareMorph: 0.0,
    roarMorph: 0.0,
    headScaleMultiplier: 0.85,
    scareHeadPitch: 0.0,
    time: 0,
    survivalTime: 0,
    waypointsVisited: 0,
    lungeTimer: 0,
    cameraShake: 0,

    // Player & Hybrid Gaze Navigation
    playerPos: new THREE.Vector3(0, 2.2, 28),
    playerTargetPos: new THREE.Vector3(0, 2.2, 28),
    isMovingToTarget: false,
    autoWalk: false,
    autoWalkSpeed: 6.2,
    moveSpeed: 9.2,
    playerRadius: 0.72,
    camYaw: 0,
    camPitch: 0,
    isDraggingLook: false,
    prevMouseX: 0,
    prevMouseY: 0,
    gyroBaselineAlpha: null,
    gyroActive: false,

    // Keyboard / Optional Gamepad fallback
    gamepadSettings: {
        speed: 5.5,
        sprintMultiplier: 1.4,
        acceleration: 10,
        friction: 8,
        deadzone: 0.18,
        playerRadius: 0.72,
        invertJoystick: false
    },
    velocityX: 0,
    velocityZ: 0,
    isJumping: false,
    jumpTimer: 0,
    jumpDuration: 0.4,
    jumpOffsetY: 0,
    previousGamepadButtons: [],
    connectedGamepadName: null,
    keysDown: {
        KeyW: false, KeyA: false, KeyS: false, KeyD: false,
        ArrowUp: false, ArrowLeft: false, ArrowDown: false, ArrowRight: false,
        Space: false, ShiftLeft: false, ShiftRight: false, KeyE: false, KeyF: false
    },

    // Chimera AI & Combat
    monsterPos: new THREE.Vector3(0, 0, -18),
    monsterYaw: 0,
    monsterSpeed: 4.35,
    monsterRadius: 0.78,
    monsterHp: 100,
    monsterMaxHp: 100,
    monsterKoTimer: 0,
    monsterStunTimer: 0,
    monsterSlowTimer: 0,
    monsterPatrolTarget: new THREE.Vector3(16, 0, -18),
    monsterPath: [],
    monsterPathRefreshTimer: 0,
    chimeraKOs: 0,

    // Objective & Inventory
    fusesCollected: 0,
    fusesRequired: 3,
    exitGateUnlocked: false,
    heldItem: null, // { type: 'ak47' | 'panci' | 'lantern', ammo?: number, uses?: number, meshRef?: THREE.Object3D }
    akFireCooldown: 0,
    akRecoilTimer: 0,
    muzzleFlashTimer: 0,
    panciSwingCooldown: 0,
    panciSwingAnimTimer: 0,
    lanternAimDwell: 0,
    repellentShieldTimer: 0,
    mysterySpawnTimer: 6.0,

    // Center Cursor Gaze Dwell
    dwellDuration: 0.45,
    currentHoverObj: null,
    hoverHoldTime: 0,
    isPointerDown: false
};

window.state = state;

let scene, camera, playerRig, renderer, stereoCamera, clock, raycaster;
let flashlight, flashlightTarget, ambientLight, anomalyRimLight;
let monsterRoot, monsterHitboxMesh, monsterHpBarGroup, monsterHpFillMesh;
let ceilingLights = [];
let wallBoxes = []; // { minX, maxX, minZ, maxZ }
let wallMeshes = [];
let navGrid = []; // Uint8Array(GRID_DIM * GRID_DIM): 0 = walkable, 1 = blocked
let interactables = [];
let uiInteractables = [];
let waypointNodes = [];
let fuseNodes = [];
let dropNodes = [];
let thrownLanterns = [];
let bulletTracers = [];
let impactSparks = [];
let exitGateGroup, exitGateCoreMesh, exitGateLight, exitGateHitMesh;
let floorWalkCursorMesh, walkToggleRingMesh, walkToggleLabelMesh, pauseLookUpRingMesh;
let vrReticle3D, vrDwellRing3D, vrHudCanvas, vrHudCtx, vrHudTexture, vrHudMesh;
let heldViewGroup, heldWeaponModel, muzzleFlashLight, muzzleFlashGroup;
let lobbyPanelGroup, resultPanelGroup;
let resultPanelCanvas, resultPanelCtx, resultPanelTexture;
let lobbyButtons = {};
let resultButtons = {};
let floatingGlyphs;

// ============================================================================
// PROCEDURAL TEXTURES
// ============================================================================

function createBackroomsWallTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#c8ba6c';
    ctx.fillRect(0, 0, 512, 512);

    ctx.fillStyle = 'rgba(130, 114, 48, 0.28)';
    for (let x = 0; x < 512; x += 64) {
        ctx.fillRect(x, 0, 6, 512);
    }

    ctx.fillStyle = 'rgba(98, 86, 36, 0.25)';
    for (let x = 16; x < 512; x += 64) {
        for (let y = 16; y < 512; y += 64) {
            ctx.beginPath();
            ctx.moveTo(x + 12, y);
            ctx.lineTo(x + 24, y + 18);
            ctx.lineTo(x + 12, y + 36);
            ctx.lineTo(x, y + 18);
            ctx.closePath();
            ctx.fill();
        }
    }

    for (let i = 0; i < 650; i++) {
        const sx = Math.random() * 512;
        const sy = Math.random() * 512;
        const r = 1 + Math.random() * 3.2;
        ctx.fillStyle = `rgba(60, 50, 18, ${Math.random() * 0.1})`;
        ctx.fillRect(sx, sy, r, r);
    }

    const grad = ctx.createRadialGradient(256, 480, 40, 256, 480, 320);
    grad.addColorStop(0, 'rgba(32, 26, 10, 0.35)');
    grad.addColorStop(1, 'rgba(32, 26, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
}

function createCarpetTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#756834';
    ctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 2400; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(54, 46, 18, 0.32)' : 'rgba(135, 120, 62, 0.2)';
        ctx.fillRect(x, y, 2, 2);
    }

    for (let i = 0; i < 12; i++) {
        const x = Math.random() * 512;
        const y = Math.random() * 512;
        const r = 24 + Math.random() * 64;
        const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
        grad.addColorStop(0, 'rgba(32, 28, 12, 0.32)');
        grad.addColorStop(1, 'rgba(32, 28, 12, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 512, 512);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
}

function createCeilingTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#b4ab80';
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(72, 66, 46, 0.55)';
    ctx.lineWidth = 4;
    for (let x = 0; x < 512; x += 64) {
        for (let y = 0; y < 512; y += 64) {
            ctx.strokeRect(x, y, 64, 64);
        }
    }

    for (let i = 0; i < 1000; i++) {
        ctx.fillStyle = 'rgba(40, 36, 20, 0.14)';
        ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    return tex;
}

// ============================================================================
// COLLISION RESOLVER (2D CIRCLE-VS-AABB PUSH-OUT) + GRID BFS PATHFINDING
// ============================================================================

function resolveCircleWorldCollision(pos, radius) {
    const margin = MAZE_HALF_EXTENT - 0.75 - radius;
    pos.x = THREE.MathUtils.clamp(pos.x, -margin, margin);
    pos.z = THREE.MathUtils.clamp(pos.z, -margin, margin);

    const rSq = radius * radius;
    for (let iter = 0; iter < 3; iter++) {
        for (let i = 0; i < wallBoxes.length; i++) {
            const b = wallBoxes[i];
            const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
            const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
            const dx = pos.x - closestX;
            const dz = pos.z - closestZ;
            const dSq = dx * dx + dz * dz;

            if (dSq < rSq) {
                if (dSq > 1e-6) {
                    const d = Math.sqrt(dSq);
                    const overlap = radius - d;
                    pos.x += (dx / d) * overlap;
                    pos.z += (dz / d) * overlap;
                } else {
                    // Center is inside box: push out along nearest edge
                    const leftPen = pos.x - b.minX;
                    const rightPen = b.maxX - pos.x;
                    const topPen = pos.z - b.minZ;
                    const botPen = b.maxZ - pos.z;
                    const minPen = Math.min(leftPen, rightPen, topPen, botPen);
                    if (minPen === leftPen) pos.x = b.minX - radius;
                    else if (minPen === rightPen) pos.x = b.maxX + radius;
                    else if (minPen === topPen) pos.z = b.minZ - radius;
                    else pos.z = b.maxZ + radius;
                }
            }
        }
    }
    return pos;
}

function checkWallCollision(pos, radius = 0.72) {
    const margin = MAZE_HALF_EXTENT - 0.75 - radius;
    if (Math.abs(pos.x) > margin || Math.abs(pos.z) > margin) return true;
    const rSq = radius * radius;
    for (let i = 0; i < wallBoxes.length; i++) {
        const b = wallBoxes[i];
        const closestX = Math.max(b.minX, Math.min(pos.x, b.maxX));
        const closestZ = Math.max(b.minZ, Math.min(pos.z, b.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        if (dx * dx + dz * dz < rSq) return true;
    }
    return false;
}

function hasLineOfSight(fromPos, toPos, stepRadius = 0.45) {
    const dx = toPos.x - fromPos.x;
    const dz = toPos.z - fromPos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.5) return true;
    const steps = Math.ceil(dist / 0.75);
    const probe = new THREE.Vector3();
    for (let s = 1; s < steps; s++) {
        const f = s / steps;
        probe.set(fromPos.x + dx * f, 2.0, fromPos.z + dz * f);
        if (checkWallCollision(probe, stepRadius)) return false;
    }
    return true;
}

function bakeNavGrid() {
    navGrid = new Uint8Array(GRID_DIM * GRID_DIM);
    const halfCell = GRID_CELL_SIZE * 0.5;
    const clearance = 0.55;
    for (let gz = 0; gz < GRID_DIM; gz++) {
        const wz = -MAZE_HALF_EXTENT + (gz + 0.5) * GRID_CELL_SIZE;
        for (let gx = 0; gx < GRID_DIM; gx++) {
            const wx = -MAZE_HALF_EXTENT + (gx + 0.5) * GRID_CELL_SIZE;
            if (Math.abs(wx) > MAZE_HALF_EXTENT - 1.2 || Math.abs(wz) > MAZE_HALF_EXTENT - 1.2) {
                navGrid[gz * GRID_DIM + gx] = 1;
                continue;
            }
            let blocked = false;
            for (let i = 0; i < wallBoxes.length; i++) {
                const b = wallBoxes[i];
                if (
                    wx + halfCell + clearance > b.minX &&
                    wx - halfCell - clearance < b.maxX &&
                    wz + halfCell + clearance > b.minZ &&
                    wz - halfCell - clearance < b.maxZ
                ) {
                    blocked = true;
                    break;
                }
            }
            navGrid[gz * GRID_DIM + gx] = blocked ? 1 : 0;
        }
    }
}

function worldToGrid(wx, wz) {
    const gx = THREE.MathUtils.clamp(Math.floor((wx + MAZE_HALF_EXTENT) / GRID_CELL_SIZE), 0, GRID_DIM - 1);
    const gz = THREE.MathUtils.clamp(Math.floor((wz + MAZE_HALF_EXTENT) / GRID_CELL_SIZE), 0, GRID_DIM - 1);
    return { gx, gz };
}

function gridToWorld(gx, gz) {
    return new THREE.Vector3(
        -MAZE_HALF_EXTENT + (gx + 0.5) * GRID_CELL_SIZE,
        0,
        -MAZE_HALF_EXTENT + (gz + 0.5) * GRID_CELL_SIZE
    );
}

function findNearestWalkableCell(gx, gz) {
    if (navGrid[gz * GRID_DIM + gx] === 0) return { gx, gz };
    for (let r = 1; r <= 4; r++) {
        for (let dz = -r; dz <= r; dz++) {
            for (let dx = -r; dx <= r; dx++) {
                const nx = gx + dx;
                const nz = gz + dz;
                if (nx >= 0 && nx < GRID_DIM && nz >= 0 && nz < GRID_DIM) {
                    if (navGrid[nz * GRID_DIM + nx] === 0) return { gx: nx, gz: nz };
                }
            }
        }
    }
    return { gx, gz };
}

function computeBFSPath(fromPos, toPos) {
    const sRaw = worldToGrid(fromPos.x, fromPos.z);
    const gRaw = worldToGrid(toPos.x, toPos.z);
    const start = findNearestWalkableCell(sRaw.gx, sRaw.gz);
    const goal = findNearestWalkableCell(gRaw.gx, gRaw.gz);

    const startIdx = start.gz * GRID_DIM + start.gx;
    const goalIdx = goal.gz * GRID_DIM + goal.gx;
    if (startIdx === goalIdx) return [toPos.clone()];

    const total = GRID_DIM * GRID_DIM;
    const visited = new Uint8Array(total);
    const parent = new Int32Array(total).fill(-1);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    queue[tail++] = startIdx;
    visited[startIdx] = 1;

    const dirs = [
        [1, 0], [-1, 0], [0, 1], [0, -1],
        [1, 1], [1, -1], [-1, 1], [-1, -1]
    ];

    let found = false;
    while (head < tail) {
        const cur = queue[head++];
        if (cur === goalIdx) {
            found = true;
            break;
        }
        const cx = cur % GRID_DIM;
        const cz = (cur - cx) / GRID_DIM;

        for (let d = 0; d < dirs.length; d++) {
            const dx = dirs[d][0];
            const dz = dirs[d][1];
            const nx = cx + dx;
            const nz = cz + dz;
            if (nx < 0 || nx >= GRID_DIM || nz < 0 || nz >= GRID_DIM) continue;
            const nIdx = nz * GRID_DIM + nx;
            if (visited[nIdx] || navGrid[nIdx] === 1) continue;
            // Prevent diagonal corner cutting through blocked orthogonal neighbors
            if (dx !== 0 && dz !== 0) {
                if (navGrid[cz * GRID_DIM + nx] === 1 || navGrid[nz * GRID_DIM + cx] === 1) continue;
            }
            visited[nIdx] = 1;
            parent[nIdx] = cur;
            queue[tail++] = nIdx;
        }
    }

    if (!found) return [];
    const path = [];
    let trace = goalIdx;
    while (trace !== -1 && trace !== startIdx) {
        const tx = trace % GRID_DIM;
        const tz = (trace - tx) / GRID_DIM;
        path.push(gridToWorld(tx, tz));
        trace = parent[trace];
    }
    path.reverse();
    return path;
}

// ============================================================================
// SCENE INIT & WORLD BUILDING
// ============================================================================

function initScene() {
    const container = document.getElementById('canvas-container');

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c0b05);
    scene.fog = new THREE.FogExp2(0x141208, 0.03);

    camera = new THREE.PerspectiveCamera(68, window.innerWidth / window.innerHeight, 0.1, 115);

    playerRig = new THREE.Group();
    playerRig.position.copy(state.playerPos);
    playerRig.add(camera);
    scene.add(playerRig);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.xr.enabled = true;
    renderer.xr.setReferenceSpaceType('local-floor');
    container.appendChild(renderer.domElement);

    stereoCamera = new THREE.StereoCamera();
    stereoCamera.eyeSep = 0.064;

    clock = new THREE.Clock();
    raycaster = new THREE.Raycaster();

    buildBackroomsEnvironment();
    bakeNavGrid();
    buildLighting();
    monsterRoot = window.buildChimeraMonster(scene, state);
    buildMonsterHitboxAndHpBar();
    buildVRReticleAndSpatialUI();
    buildHeldViewmodel();
    buildSpatialLobbyAndResultPanels();
    buildFloatingAnomalyDust();
    setupEvents();
    detectWebXRSupport();
    window.AudioManager.init();
}

async function detectWebXRSupport() {
    const vrBadge = document.getElementById('vr-status-badge');
    const vrBtnLabel = document.getElementById('btn-vr-label');
    if (navigator.xr && navigator.xr.isSessionSupported) {
        try {
            state.xrSupported = await navigator.xr.isSessionSupported('immersive-vr');
        } catch (e) {
            state.xrSupported = false;
        }
    }
    if (state.xrSupported) {
        if (vrBadge) vrBadge.textContent = 'WEBXR HEADSET SIAP';
        if (vrBtnLabel) vrBtnLabel.textContent = 'MASUK WEBXR VR';
    } else {
        if (vrBadge) vrBadge.textContent = 'FULL VR GAZE + STEREO SIAP';
        if (vrBtnLabel) vrBtnLabel.textContent = 'MASUK FULL VR';
    }
}

function buildBackroomsEnvironment() {
    const wallTex = createBackroomsWallTexture();
    wallTex.repeat.set(3, 2);
    const carpetTex = createCarpetTexture();
    carpetTex.repeat.set(28, 28);
    const ceilingTex = createCeilingTexture();
    ceilingTex.repeat.set(32, 32);

    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88, metalness: 0.05 });
    const floorMat = new THREE.MeshStandardMaterial({ map: carpetTex, roughness: 0.95, metalness: 0.02 });
    const ceilingMat = new THREE.MeshStandardMaterial({ map: ceilingTex, roughness: 0.9 });

    const mazeWidth = 110;
    const mazeDepth = 110;
    const wallHeight = 7.6;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(mazeWidth, mazeDepth), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 0);
    floor.receiveShadow = true;
    floor.userData = {
        isFloor: true,
        interactType: 'floor',
        label: 'Lantai (Tatap untuk Jalan ke Titik)'
    };
    scene.add(floor);
    interactables.push(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(mazeWidth, mazeDepth), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, wallHeight, 0);
    ceiling.userData = { isWall: true };
    scene.add(ceiling);
    wallMeshes.push(ceiling);

    function addMazeWall(x, z, w, d) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, wallHeight, d), wallMat);
        mesh.position.set(x, wallHeight / 2, z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData = { isWall: true };
        scene.add(mesh);
        wallMeshes.push(mesh);

        wallBoxes.push({
            minX: x - w * 0.5,
            maxX: x + w * 0.5,
            minZ: z - d * 0.5,
            maxZ: z + d * 0.5
        });
    }

    // Outer bounds
    addMazeWall(0, -48, 96, 1.5);
    addMazeWall(0, 48, 96, 1.5);
    addMazeWall(-48, 0, 1.5, 96);
    addMazeWall(48, 0, 1.5, 96);

    const wallSegments = [
        [-18, 22, 22, 1.4],
        [18, 22, 22, 1.4],
        [-10, 34, 1.4, 16],
        [10, 34, 1.4, 16],
        [-24, 6, 1.4, 24],
        [24, 6, 1.4, 24],
        [-14, -6, 18, 1.4],
        [14, -6, 18, 1.4],
        [0, -14, 14, 1.4],
        [-26, -24, 18, 1.4],
        [26, -24, 18, 1.4],
        [-14, -32, 1.4, 18],
        [14, -32, 1.4, 18],
        [0, -36, 16, 1.4]
    ];
    wallSegments.forEach(([x, z, w, d]) => addMazeWall(x, z, w, d));

    const pillarCoords = [
        [-6, 14], [6, 14],
        [-6, 2], [6, 2],
        [-18, -14], [18, -14],
        [-6, -24], [6, -24],
        [-32, 10], [32, 10],
        [-32, -10], [32, -10]
    ];
    pillarCoords.forEach(([px, pz]) => addMazeWall(px, pz, 1.6, 1.6));

    buildWaypointsAndNavigationRings();
    buildExitGate();
}

function buildWaypointsAndNavigationRings() {
    const waypointPositions = [
        [0, 28], [0, 18], [-14, 14], [14, 14],
        [0, 6], [-16, 0], [16, 0], [0, -6],
        [-22, -14], [22, -14], [0, -22], [-8, -30],
        [8, -30], [-34, 0], [34, 0], [0, -43]
    ];

    const padGeo = new THREE.CylinderGeometry(1.05, 1.2, 0.1, 24);
    const ringGeo = new THREE.TorusGeometry(0.82, 0.055, 12, 32);
    ringGeo.rotateX(Math.PI / 2);

    waypointPositions.forEach(([wx, wz], idx) => {
        const wpGroup = new THREE.Group();
        wpGroup.position.set(wx, 0.06, wz);

        const padMat = new THREE.MeshStandardMaterial({
            color: 0x243828, emissive: 0x0d2612, roughness: 0.5
        });
        const padMesh = new THREE.Mesh(padGeo, padMat);
        wpGroup.add(padMesh);

        const ringMat = new THREE.MeshBasicMaterial({ color: 0x39ff14 });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.position.y = 0.1;
        wpGroup.add(ringMesh);

        const beaconMat = new THREE.MeshBasicMaterial({ color: 0x80ffaa, wireframe: true });
        const beaconMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), beaconMat);
        beaconMesh.position.y = 1.05;
        wpGroup.add(beaconMesh);

        padMesh.userData = {
            interactType: 'waypoint',
            waypointIndex: idx,
            targetPos: new THREE.Vector3(wx, 2.2, wz),
            ringMat,
            beaconMesh,
            label: `Waypoint #${idx + 1} [Tatap untuk Jalan]`
        };

        scene.add(wpGroup);
        interactables.push(padMesh);
        waypointNodes.push({ group: wpGroup, padMesh, ringMat, beaconMesh, pos: new THREE.Vector3(wx, 0, wz) });
    });

    // Hover floor preview marker
    const cursorGeo = new THREE.RingGeometry(0.4, 0.58, 32);
    cursorGeo.rotateX(-Math.PI / 2);
    floorWalkCursorMesh = new THREE.Mesh(
        cursorGeo,
        new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.78 })
    );
    floorWalkCursorMesh.position.set(0, 0.05, 22);
    floorWalkCursorMesh.visible = false;
    scene.add(floorWalkCursorMesh);

    // 360-degree Look-Down Walk/Stop Toggle Donut Ring around player's feet
    const walkRingGeo = new THREE.RingGeometry(0.95, 1.55, 48);
    walkRingGeo.rotateX(-Math.PI / 2);
    walkToggleRingMesh = new THREE.Mesh(
        walkRingGeo,
        new THREE.MeshBasicMaterial({ color: 0x33f3ff, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
    );
    walkToggleRingMesh.position.set(0, 0.07, 28);
    walkToggleRingMesh.userData = {
        interactType: 'walk_toggle',
        label: 'Tatap Bawah: AKTIFKAN JALAN TERUS'
    };
    scene.add(walkToggleRingMesh);
    interactables.push(walkToggleRingMesh);

    // Subtle Look-Up Pause/Menu Ring high above player (only hit when looking straight up)
    const pauseRingGeo = new THREE.RingGeometry(0.65, 1.05, 32);
    pauseRingGeo.rotateX(Math.PI / 2);
    pauseLookUpRingMesh = new THREE.Mesh(
        pauseRingGeo,
        new THREE.MeshBasicMaterial({ color: 0xe8d878, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
    );
    pauseLookUpRingMesh.position.set(0, 5.8, 28);
    pauseLookUpRingMesh.userData = {
        interactType: 'pause_menu',
        label: 'Tatap Atas: BUKA MENU / JEDA'
    };
    scene.add(pauseLookUpRingMesh);
    interactables.push(pauseLookUpRingMesh);
}

// ============================================================================
// EXIT GATE + FUSES + RANDOM MYSTERY DROPS (AK-47 / PANCI / BLUE LANTERN)
// ============================================================================

function buildExitGate() {
    exitGateGroup = new THREE.Group();
    exitGateGroup.position.set(0, 0, -44.2);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2e2e2a, metalness: 0.65, roughness: 0.35 });
    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.4, 0.55), frameMat);
    leftPost.position.set(-1.7, 2.2, 0);
    const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.55, 4.4, 0.55), frameMat);
    rightPost.position.set(1.7, 2.2, 0);
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(4.0, 0.55, 0.65), frameMat);
    topBeam.position.set(0, 4.4, 0);
    exitGateGroup.add(leftPost, rightPost, topBeam);

    const coreMat = new THREE.MeshBasicMaterial({
        color: 0xff3b3b, transparent: true, opacity: 0.35, side: THREE.DoubleSide
    });
    exitGateCoreMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 4.0), coreMat);
    exitGateCoreMesh.position.set(0, 2.1, 0);
    exitGateGroup.add(exitGateCoreMesh);

    exitGateLight = new THREE.PointLight(0xff3b3b, 1.5, 16);
    exitGateLight.position.set(0, 3.0, 1.2);
    exitGateGroup.add(exitGateLight);

    // Invisible raycast hitbox for Exit Gate
    exitGateHitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 4.2, 1.0),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    exitGateHitMesh.position.set(0, 2.1, 0);
    exitGateHitMesh.userData = {
        interactType: 'exit_gate',
        label: 'Exit Gate (Kumpulkan 3 Fuse untuk Membuka)'
    };
    exitGateGroup.add(exitGateHitMesh);
    interactables.push(exitGateHitMesh);

    scene.add(exitGateGroup);
}

function updateExitGateVisual() {
    if (!exitGateCoreMesh) return;
    if (state.exitGateUnlocked) {
        exitGateCoreMesh.material.color.setHex(0x39ff14);
        exitGateCoreMesh.material.opacity = 0.72;
        exitGateLight.color.setHex(0x39ff14);
        exitGateLight.intensity = 4.2;
        exitGateHitMesh.userData.label = 'EXIT GATE AKTIF! (Masuk / Tatap untuk MENANG)';
    } else {
        exitGateCoreMesh.material.color.setHex(0xff3b3b);
        exitGateCoreMesh.material.opacity = 0.28;
        exitGateLight.color.setHex(0xff3b3b);
        exitGateLight.intensity = 1.4;
        exitGateHitMesh.userData.label = `Exit Gate Terkunci (${state.fusesCollected}/${state.fusesRequired} Fuse)`;
    }
}

function createFuseMesh(id, x, z) {
    const group = new THREE.Group();
    group.position.set(x, 1.2, z);

    const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.72, 16),
        new THREE.MeshStandardMaterial({
            color: 0xffd700, emissive: 0xffaa00, emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.2
        })
    );
    group.add(core);

    const capMat = new THREE.MeshStandardMaterial({ color: 0x333333, metalness: 0.85, roughness: 0.25 });
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.14, 16), capMat);
    topCap.position.y = 0.4;
    const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.14, 16), capMat);
    botCap.position.y = -0.4;
    group.add(topCap, botCap);

    // Tall translucent beacon pillar so player can spot Fuses down corridors
    const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.28, 6.2, 12, 1, true),
        new THREE.MeshBasicMaterial({ color: 0xffdd44, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 2.4;
    group.add(beam);

    const pLight = new THREE.PointLight(0xffcc33, 2.0, 12);
    group.add(pLight);

    const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.65, 1.8, 12),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitMesh.userData = {
        interactType: 'fuse',
        fuseId: id,
        rootGroup: group,
        label: `FUSE #${id} (Dekati / Tatap untuk Ambil)`
    };
    group.add(hitMesh);
    interactables.push(hitMesh);
    scene.add(group);
    return { id, group, hitMesh, collected: false };
}

function spawnRoundFuses() {
    fuseNodes.forEach(fn => {
        const idx = interactables.indexOf(fn.hitMesh);
        if (idx >= 0) interactables.splice(idx, 1);
        scene.remove(fn.group);
    });
    fuseNodes = [];

    const westChoices = [[-36, 32], [-38, 12], [-38, -16]];
    const eastChoices = [[36, 32], [38, 12], [38, -16]];
    const northChoices = [[-24, -36], [24, -36], [0, -28]];

    const picked = [
        westChoices[Math.floor(Math.random() * westChoices.length)],
        eastChoices[Math.floor(Math.random() * eastChoices.length)],
        northChoices[Math.floor(Math.random() * northChoices.length)]
    ];

    picked.forEach(([fx, fz], idx) => {
        fuseNodes.push(createFuseMesh(idx + 1, fx, fz));
    });
}

function createAK47Model(scale = 1.0) {
    const gun = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x26292e, metalness: 0.8, roughness: 0.35 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c441f, roughness: 0.65, metalness: 0.08 });

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.56), metalMat);
    gun.add(receiver);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.13, 0.34), woodMat);
    stock.position.set(0, -0.02, 0.43);
    stock.rotation.x = 0.08;
    gun.add(stock);

    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, 0.32), woodMat);
    handguard.position.set(0, 0.01, -0.4);
    gun.add(handguard);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.52, 10), metalMat);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.03, -0.68);
    gun.add(barrel);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.18, 0.09), woodMat);
    grip.position.set(0, -0.14, 0.16);
    grip.rotation.x = -0.35;
    gun.add(grip);

    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.11), metalMat);
    mag.position.set(0, -0.2, -0.07);
    mag.rotation.x = 0.32;
    gun.add(mag);

    gun.scale.setScalar(scale);
    return gun;
}

function createPanciModel(scale = 1.0) {
    const pan = new THREE.Group();
    const panMat = new THREE.MeshStandardMaterial({ color: 0x2d3036, metalness: 0.88, roughness: 0.25 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x8f96a3, metalness: 0.92, roughness: 0.2 });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.28, 0.1, 24), panMat);
    pan.add(base);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 10, 24), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.05;
    pan.add(rim);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.5), panMat);
    handle.position.set(0, 0.03, 0.52);
    pan.add(handle);

    pan.scale.setScalar(scale);
    return pan;
}

function createBlueLanternMesh(scale = 1.0) {
    const group = new THREE.Group();
    const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.24, 0.2, 0.44, 16),
        new THREE.MeshStandardMaterial({
            color: 0x00d9ff, emissive: 0x00a8ff, emissiveIntensity: 1.5,
            roughness: 0.15, transparent: true, opacity: 0.88
        })
    );
    group.add(glass);

    const metalMat = new THREE.MeshStandardMaterial({ color: 0x232a32, metalness: 0.8, roughness: 0.3 });
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.26, 0.1, 16), metalMat);
    topCap.position.y = 0.26;
    const botCap = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.08, 16), metalMat);
    botCap.position.y = -0.25;
    group.add(topCap, botCap);

    const light = new THREE.PointLight(0x00d9ff, 1.8, 11);
    group.add(light);
    group.scale.setScalar(scale);
    return group;
}

const MYSTERY_SPAWN_POINTS = [
    [0, 18], [-14, 14], [14, 14],
    [0, 0], [-22, -14], [22, -14]
];

function clearMysteryDrops() {
    dropNodes.forEach(dn => {
        const idx = interactables.indexOf(dn.hitMesh);
        if (idx >= 0) interactables.splice(idx, 1);
        scene.remove(dn.group);
    });
    dropNodes = [];

    thrownLanterns.forEach(tl => scene.remove(tl.group));
    thrownLanterns = [];
}

function spawnRandomMysteryDrop() {
    if (dropNodes.length >= 4) return;
    const occupied = new Set(dropNodes.map(d => d.spawnIdx));
    const freeIndices = MYSTERY_SPAWN_POINTS
        .map((_, idx) => idx)
        .filter(idx => !occupied.has(idx));
    if (freeIndices.length === 0) return;

    const spawnIdx = freeIndices[Math.floor(Math.random() * freeIndices.length)];
    const [sx, sz] = MYSTERY_SPAWN_POINTS[spawnIdx];

    const roll = Math.random();
    const dropType = roll < 0.35 ? 'ak47' : roll < 0.70 ? 'panci' : 'lantern';

    const group = new THREE.Group();
    group.position.set(sx, 1.05, sz);

    let visual;
    let ringColor = 0x00f0ff;
    let label = 'Lentera Biru';
    if (dropType === 'ak47') {
        visual = createAK47Model(1.25);
        visual.rotation.z = 0.2;
        ringColor = 0xff8800;
        label = 'AK-47 [30 Peluru - Tatap/Dekati untuk Ambil]';
    } else if (dropType === 'panci') {
        visual = createPanciModel(1.35);
        visual.rotation.x = 0.55;
        ringColor = 0xffe600;
        label = 'PANCI SAKTI [3x Gebuk BONK - Tatap/Dekati]';
    } else {
        visual = createBlueLanternMesh(1.1);
        ringColor = 0x00f0ff;
        label = 'LENTERA BIRU [Stun Monster - Tatap/Dekati]';
    }
    group.add(visual);

    const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.65, 0.85, 24),
        new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide, transparent: true, opacity: 0.65 })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.96;
    group.add(halo);

    const hitMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.85, 10, 10),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    const dropRecord = { spawnIdx, dropType, group, visual, hitMesh };
    hitMesh.userData = {
        interactType: 'mystery_drop',
        dropRecord,
        label
    };
    group.add(hitMesh);

    scene.add(group);
    interactables.push(hitMesh);
    dropNodes.push(dropRecord);
}

// ============================================================================
// MONSTER HITBOX, HP BAR & FIRST-PERSON WEAPON VIEWMODEL
// ============================================================================

function buildMonsterHitboxAndHpBar() {
    monsterHitboxMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.1, 4.2, 12),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    monsterHitboxMesh.position.set(state.monsterPos.x, 2.1, state.monsterPos.z);
    monsterHitboxMesh.userData = {
        interactType: 'monster',
        label: 'CHIMERA #3C1E'
    };
    scene.add(monsterHitboxMesh);
    interactables.push(monsterHitboxMesh);

    monsterHpBarGroup = new THREE.Group();
    const bg = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 0.18),
        new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.DoubleSide })
    );
    monsterHpFillMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(1.52, 0.11),
        new THREE.MeshBasicMaterial({ color: 0xff3b3b, side: THREE.DoubleSide })
    );
    monsterHpFillMesh.position.z = 0.01;
    monsterHpBarGroup.add(bg, monsterHpFillMesh);
    monsterHpBarGroup.position.set(state.monsterPos.x, 4.7, state.monsterPos.z);
    scene.add(monsterHpBarGroup);
}

function updateMonsterHpBar() {
    if (!monsterHpBarGroup) return;
    if (state.monsterKoTimer > 0 || state.gameStatus !== 'playing') {
        monsterHpBarGroup.visible = false;
        return;
    }
    monsterHpBarGroup.visible = true;
    monsterHpBarGroup.position.set(state.monsterPos.x, 4.75, state.monsterPos.z);
    monsterHpBarGroup.lookAt(camera.getWorldPosition(new THREE.Vector3()));

    const ratio = THREE.MathUtils.clamp(state.monsterHp / state.monsterMaxHp, 0, 1);
    monsterHpFillMesh.scale.x = Math.max(0.001, ratio);
    monsterHpFillMesh.position.x = -(1 - ratio) * 0.76;
    monsterHpFillMesh.material.color.setHex(state.monsterStunTimer > 0 ? 0x00f0ff : 0xff3b3b);
}

function createMuzzleFlashTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
    grad.addColorStop(0, 'rgba(255, 255, 240, 1)');
    grad.addColorStop(0.28, 'rgba(255, 210, 70, 0.95)');
    grad.addColorStop(0.62, 'rgba(255, 95, 10, 0.65)');
    grad.addColorStop(1, 'rgba(255, 40, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);

    // 4-point starburst spikes
    ctx.fillStyle = 'rgba(255, 245, 180, 0.9)';
    for (let i = 0; i < 4; i++) {
        ctx.save();
        ctx.translate(64, 64);
        ctx.rotate((i * Math.PI) / 4);
        ctx.beginPath();
        ctx.ellipse(0, 0, 56, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
    return new THREE.CanvasTexture(canvas);
}

function buildHeldViewmodel() {
    heldViewGroup = new THREE.Group();
    heldViewGroup.position.set(0.36, -0.32, -0.72);
    camera.add(heldViewGroup);

    muzzleFlashLight = new THREE.PointLight(0xff8c1a, 0, 14);
    muzzleFlashLight.position.set(-0.05, 0.04, -0.78);
    heldViewGroup.add(muzzleFlashLight);

    muzzleFlashGroup = new THREE.Group();
    muzzleFlashGroup.position.set(-0.05, 0.025, -0.70);
    muzzleFlashGroup.visible = false;

    const flashTex = createMuzzleFlashTexture();
    const starMat = new THREE.MeshBasicMaterial({
        map: flashTex, transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, side: THREE.DoubleSide
    });
    const starFront = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), starMat);
    const starCross1 = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.24), starMat);
    starCross1.rotation.y = Math.PI / 2;
    starCross1.position.z = -0.14;
    const starCross2 = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.24), starMat);
    starCross2.rotation.y = Math.PI / 2;
    starCross2.rotation.x = Math.PI / 2;
    starCross2.position.z = -0.14;

    const coreCone = new THREE.Mesh(
        new THREE.ConeGeometry(0.085, 0.36, 10),
        new THREE.MeshBasicMaterial({
            color: 0xffd266, transparent: true, opacity: 0.9,
            blending: THREE.AdditiveBlending, depthWrite: false
        })
    );
    coreCone.rotation.x = -Math.PI / 2;
    coreCone.position.z = -0.18;

    muzzleFlashGroup.add(starFront, starCross1, starCross2, coreCone);
    heldViewGroup.add(muzzleFlashGroup);
}

function refreshHeldViewmodel() {
    if (heldWeaponModel) {
        heldViewGroup.remove(heldWeaponModel);
        heldWeaponModel = null;
    }
    if (muzzleFlashGroup) muzzleFlashGroup.visible = false;
    if (!state.heldItem) return;

    let model;
    if (state.heldItem.type === 'ak47') {
        model = createAK47Model(0.72);
        model.rotation.set(0.05, 0.08, 0);
    } else if (state.heldItem.type === 'panci') {
        model = createPanciModel(0.75);
        model.rotation.set(1.15, -0.25, 0.25);
    } else {
        model = createBlueLanternMesh(0.65);
    }
    heldWeaponModel = model;
    heldViewGroup.add(model);
}

function equipMysteryItem(itemType, sourceTag = 'Ambil Item') {
    window.AudioManager.playSfx('pickup');
    if (itemType === 'ak47') {
        state.heldItem = { type: 'ak47', ammo: 30 };
        showCursorEventFeedback(`${sourceTag}: AK-47 (30 Peluru) - Bidik Chimera!`, '#ff9933');
    } else if (itemType === 'panci') {
        state.heldItem = { type: 'panci', uses: 3 };
        showCursorEventFeedback(`${sourceTag}: PANCI SAKTI (3x Gebuk BONK)!`, '#ffe600');
    } else {
        state.heldItem = { type: 'lantern', uses: 1 };
        state.repellentShieldTimer = 2.5;
        showCursorEventFeedback(`${sourceTag}: LENTERA BIRU - Tatap Chimera untuk Lempar!`, '#00f0ff');
    }
    refreshHeldViewmodel();
    updateTopDomReadouts();
}

function clearHeldItem() {
    state.heldItem = null;
    refreshHeldViewmodel();
    updateTopDomReadouts();
}

// ============================================================================
// 3D RETICLE, SPATIAL HUD & FULL VR LOBBY / RESULT PANELS
// ============================================================================

function buildVRReticleAndSpatialUI() {
    vrReticle3D = new THREE.Mesh(
        new THREE.RingGeometry(0.012, 0.02, 24),
        new THREE.MeshBasicMaterial({ color: 0x00f0ff, depthTest: false, transparent: true, opacity: 0.95 })
    );
    vrReticle3D.position.set(0, 0, -1.5);
    vrReticle3D.renderOrder = 999;
    camera.add(vrReticle3D);

    vrDwellRing3D = new THREE.Mesh(
        new THREE.RingGeometry(0.024, 0.034, 32),
        new THREE.MeshBasicMaterial({ color: 0x39ff14, depthTest: false, transparent: true, opacity: 0.0 })
    );
    vrDwellRing3D.position.set(0, 0, -1.5);
    vrDwellRing3D.renderOrder = 999;
    camera.add(vrDwellRing3D);

    vrHudCanvas = document.createElement('canvas');
    vrHudCanvas.width = 640;
    vrHudCanvas.height = 128;
    vrHudCtx = vrHudCanvas.getContext('2d');
    vrHudTexture = new THREE.CanvasTexture(vrHudCanvas);

    vrHudMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(0.86, 0.172),
        new THREE.MeshBasicMaterial({ map: vrHudTexture, transparent: true, depthTest: false })
    );
    vrHudMesh.position.set(0, 0.43, -1.45);
    vrHudMesh.renderOrder = 998;
    camera.add(vrHudMesh);
}

function updateSpatialVRHud(distToPlayer) {
    if (!vrHudMesh) return;
    vrHudMesh.visible = state.gameStatus === 'playing';
    if (!vrHudMesh.visible) return;

    const ctx = vrHudCtx;
    ctx.clearRect(0, 0, 640, 128);
    ctx.fillStyle = 'rgba(8, 8, 5, 0.84)';
    ctx.fillRect(0, 0, 640, 128);
    ctx.strokeStyle = state.exitGateUnlocked ? '#39ff14' : (distToPlayer < 18 && state.monsterKoTimer <= 0 ? '#ff3b3b' : '#e8d878');
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 636, 124);

    ctx.font = 'bold 26px monospace';
    ctx.fillStyle = state.exitGateUnlocked ? '#4dff33' : '#ffd700';
    const objText = state.exitGateUnlocked
        ? 'EXIT GATE TERBUKA! MENUJU UTARA (Z:-44)'
        : `FUSE: ${state.fusesCollected}/${state.fusesRequired}`;
    ctx.fillText(objText, 18, 36);

    ctx.font = 'bold 22px monospace';
    if (state.monsterKoTimer > 0) {
        ctx.fillStyle = '#33f3ff';
        ctx.fillText(`CHIMERA KO: ${state.monsterKoTimer.toFixed(1)}s`, 18, 72);
    } else if (state.monsterStunTimer > 0) {
        ctx.fillStyle = '#33f3ff';
        ctx.fillText(`CHIMERA STUN: ${state.monsterStunTimer.toFixed(1)}s | HP ${Math.ceil(state.monsterHp)}`, 18, 72);
    } else {
        ctx.fillStyle = distToPlayer < 18 ? '#ff8080' : '#f4f4f6';
        ctx.fillText(`CHIMERA: ${distToPlayer.toFixed(1)}m | HP ${Math.ceil(state.monsterHp)}`, 18, 72);
    }

    ctx.font = '20px monospace';
    ctx.fillStyle = '#33f3ff';
    let handStr = 'TANGAN: KOSONG';
    if (state.heldItem) {
        if (state.heldItem.type === 'ak47') handStr = `SENJATA: AK-47 [${state.heldItem.ammo} PELURU]`;
        else if (state.heldItem.type === 'panci') handStr = `SENJATA: PANCI [${state.heldItem.uses}x GEBUK]`;
        else handStr = 'ITEM: LENTERA BIRU [TATAP MONSTER]';
    }
    const walkStr = state.autoWalk ? 'JALAN: ON' : 'JALAN: STOP';
    ctx.fillText(`${handStr}  |  ${walkStr}`, 18, 108);
    vrHudTexture.needsUpdate = true;
}

function createSpatialButton(label, w, h, borderHex, bgHex, actionId) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const tex = new THREE.CanvasTexture(canvas);

    const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide })
    );
    mesh.userData = {
        interactType: 'ui_button',
        actionId,
        label,
        canvas,
        ctx,
        tex,
        borderHex,
        bgHex
    };
    drawSpatialButtonLabel(mesh, label, false);
    return mesh;
}

function drawSpatialButtonLabel(btnMesh, text, hovered = false) {
    const { ctx, tex, borderHex, bgHex } = btnMesh.userData;
    btnMesh.userData.label = text;
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = hovered ? 'rgba(51, 243, 255, 0.32)' : bgHex;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = hovered ? '#ffffff' : borderHex;
    ctx.lineWidth = hovered ? 10 : 6;
    ctx.strokeRect(4, 4, 504, 120);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 64);
    tex.needsUpdate = true;
}

function buildSpatialLobbyAndResultPanels() {
    // 1. Lobby Panel in 3D space at (0, 2.2, 23.6) facing +Z
    lobbyPanelGroup = new THREE.Group();
    lobbyPanelGroup.position.set(0, 2.25, 23.6);

    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = 1024;
    bgCanvas.height = 768;
    const bctx = bgCanvas.getContext('2d');
    bctx.fillStyle = 'rgba(8, 8, 5, 0.94)';
    bctx.fillRect(0, 0, 1024, 768);
    bctx.strokeStyle = '#e8d878';
    bctx.lineWidth = 8;
    bctx.strokeRect(8, 8, 1008, 752);

    bctx.fillStyle = '#ff3b3b';
    bctx.beginPath();
    bctx.arc(62, 62, 16, 0, Math.PI * 2);
    bctx.fill();

    bctx.fillStyle = '#ffffff';
    bctx.font = 'bold 54px monospace';
    bctx.fillText('LABIRINMIMIR // FULL VR', 96, 78);

    bctx.fillStyle = '#33f3ff';
    bctx.font = '26px monospace';
    bctx.fillText('SEMUA INTERAKSI HANYA LEWAT TATAPAN CURSOR TENGAH', 56, 134);

    bctx.fillStyle = '#e8d878';
    bctx.font = '24px monospace';
    bctx.fillText('• MISI MENANG: Kumpulkan 3 FUSE kuning lalu masuk EXIT GATE.', 56, 190);
    bctx.fillText('• JALAN: Tatap cincin bawah kaki (JALAN/STOP) atau Waypoint hijau.', 56, 228);
    bctx.fillText('• SENJATA ACAK: Ambil AK-47 / PANCI / LENTERA, lalu tatap Chimera!', 56, 266);

    const lobbyTex = new THREE.CanvasTexture(bgCanvas);
    const lobbyBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(4.6, 3.45),
        new THREE.MeshBasicMaterial({ map: lobbyTex, transparent: true })
    );
    lobbyPanelGroup.add(lobbyBoard);

    const btnStart = createSpatialButton('MULAI MAIN [TATAP]', 2.2, 0.56, '#4dff33', 'rgba(20, 72, 24, 0.92)', 'start_game');
    btnStart.position.set(0, -0.05, 0.04);

    const btnStereo = createSpatialButton('MODE: MONO FULLSCREEN', 2.0, 0.44, '#33f3ff', 'rgba(12, 48, 62, 0.92)', 'toggle_stereo');
    btnStereo.position.set(-1.08, -0.68, 0.04);

    const btnDwell = createSpatialButton('TATAP: 0.45 DETIK', 2.0, 0.44, '#e8d878', 'rgba(42, 36, 14, 0.92)', 'cycle_dwell');
    btnDwell.position.set(1.08, -0.68, 0.04);

    const btnVol = createSpatialButton('VOLUME AUDIO: 85%', 2.0, 0.44, '#e8d878', 'rgba(42, 36, 14, 0.92)', 'cycle_volume');
    btnVol.position.set(-1.08, -1.24, 0.04);

    const btnFx = createSpatialButton('VHS & AURA: ON', 2.0, 0.44, '#c084fc', 'rgba(40, 20, 58, 0.92)', 'toggle_fx');
    btnFx.position.set(1.08, -1.24, 0.04);

    lobbyButtons = { btnStart, btnStereo, btnDwell, btnVol, btnFx };
    Object.values(lobbyButtons).forEach(b => {
        lobbyPanelGroup.add(b);
        uiInteractables.push(b);
    });
    scene.add(lobbyPanelGroup);

    // 2. Dynamic 3D Result / Pause Panel (Win / Lose / Paused)
    resultPanelGroup = new THREE.Group();
    resultPanelCanvas = document.createElement('canvas');
    resultPanelCanvas.width = 1024;
    resultPanelCanvas.height = 680;
    resultPanelCtx = resultPanelCanvas.getContext('2d');
    resultPanelTexture = new THREE.CanvasTexture(resultPanelCanvas);

    const resultBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(4.3, 2.85),
        new THREE.MeshBasicMaterial({ map: resultPanelTexture, transparent: true })
    );
    resultPanelGroup.add(resultBoard);

    const btnPrimary = createSpatialButton('MAIN LAGI', 1.85, 0.5, '#4dff33', 'rgba(20, 72, 24, 0.94)', 'result_primary');
    btnPrimary.position.set(-1.0, -0.82, 0.04);

    const btnLobby = createSpatialButton('KE LOBBY 3D', 1.85, 0.5, '#e8d878', 'rgba(48, 40, 14, 0.94)', 'go_lobby');
    btnLobby.position.set(1.0, -0.82, 0.04);

    resultButtons = { btnPrimary, btnLobby };
    Object.values(resultButtons).forEach(b => {
        resultPanelGroup.add(b);
        uiInteractables.push(b);
    });
    resultPanelGroup.visible = false;
    scene.add(resultPanelGroup);
}

function showSpatialResultPanel(mode) {
    // mode: 'win' | 'gameover' | 'paused'
    const ctx = resultPanelCtx;
    ctx.clearRect(0, 0, 1024, 680);
    ctx.fillStyle = 'rgba(8, 8, 5, 0.95)';
    ctx.fillRect(0, 0, 1024, 680);

    const borderColor = mode === 'win' ? '#39ff14' : mode === 'gameover' ? '#ff3b3b' : '#e8d878';
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 1008, 664);

    ctx.textAlign = 'center';
    ctx.fillStyle = borderColor;
    ctx.font = 'bold 68px monospace';
    const heading = mode === 'win'
        ? 'BERHASIL KABUR // MENANG!'
        : mode === 'gameover'
            ? 'TERTANGKAP // KALAH'
            : 'PERMAINAN DIJEDA';
    ctx.fillText(heading, 512, 110);

    const mins = String(Math.floor(state.survivalTime / 60)).padStart(2, '0');
    const secs = String(Math.floor(state.survivalTime % 60)).padStart(2, '0');

    ctx.fillStyle = '#f4f4f6';
    ctx.font = '32px monospace';
    ctx.fillText(`Waktu Bertahan: ${mins}:${secs}`, 512, 210);
    ctx.fillText(`Fuse Terkumpul: ${state.fusesCollected} / ${state.fusesRequired}`, 512, 265);
    ctx.fillText(`Chimera KO: ${state.chimeraKOs}x   |   Waypoint: ${state.waypointsVisited}`, 512, 320);

    ctx.fillStyle = '#33f3ff';
    ctx.font = '26px monospace';
    ctx.fillText('Tatap salah satu tombol di bawah menggunakan Center Cursor:', 512, 390);
    resultPanelTexture.needsUpdate = true;

    drawSpatialButtonLabel(
        resultButtons.btnPrimary,
        mode === 'paused' ? 'LANJUTKAN MAIN' : 'MAIN LAGI',
        false
    );
    drawSpatialButtonLabel(resultButtons.btnLobby, 'KEMBALI KE LOBBY', false);

    // Place panel cleanly 3.8m in front of camera horizontal view
    const camPos = camera.getWorldPosition(new THREE.Vector3());
    const camDir = camera.getWorldDirection(new THREE.Vector3());
    camDir.y = 0;
    if (camDir.lengthSq() < 0.001) camDir.set(0, 0, -1);
    camDir.normalize();

    const panelPos = camPos.clone().addScaledVector(camDir, 3.8);
    panelPos.y = Math.max(2.15, camPos.y);
    // Keep panel inside maze bounds so it doesn't sit inside outer wall
    resolveCircleWorldCollision(panelPos, 1.4);
    resultPanelGroup.position.copy(panelPos);
    resultPanelGroup.lookAt(camPos.x, panelPos.y, camPos.z);
    resultPanelGroup.visible = true;
}

function updateLobbyButtonLabels() {
    if (!lobbyButtons.btnStereo) return;
    drawSpatialButtonLabel(
        lobbyButtons.btnStereo,
        state.stereoEnabled ? 'MODE: STEREO SPLIT VR' : 'MODE: MONO FULLSCREEN',
        state.currentHoverObj === lobbyButtons.btnStereo
    );
    drawSpatialButtonLabel(
        lobbyButtons.btnDwell,
        `TATAP: ${state.dwellDuration.toFixed(2)} DETIK`,
        state.currentHoverObj === lobbyButtons.btnDwell
    );
    drawSpatialButtonLabel(
        lobbyButtons.btnVol,
        `VOLUME AUDIO: ${Math.round(window.AudioManager.masterVolume * 100)}%`,
        state.currentHoverObj === lobbyButtons.btnVol
    );
    drawSpatialButtonLabel(
        lobbyButtons.btnFx,
        `VHS & AURA: ${state.vhsEnabled ? 'ON' : 'OFF'}`,
        state.currentHoverObj === lobbyButtons.btnFx
    );
}

// ============================================================================
// LIGHTING & ATMOSPHERE
// ============================================================================

function buildLighting() {
    ambientLight = new THREE.AmbientLight(0x4a4322, 0.65);
    scene.add(ambientLight);

    flashlight = new THREE.SpotLight(0xfff7dc, 3.5, 42, Math.PI / 4.0, 0.55, 1.25);
    flashlight.position.set(0, 2.1, 28);
    flashlight.castShadow = true;
    flashlight.shadow.mapSize.width = 1024;
    flashlight.shadow.mapSize.height = 1024;
    flashlight.shadow.bias = -0.0005;
    scene.add(flashlight);

    flashlightTarget = new THREE.Object3D();
    flashlightTarget.position.set(0, 2.0, 18);
    scene.add(flashlightTarget);
    flashlight.target = flashlightTarget;

    const panelGeo = new THREE.PlaneGeometry(2.2, 1.1);
    const lightCoords = [
        [0, 28], [0, 16], [-16, 16], [16, 16],
        [0, 4], [-16, 0], [16, 0],
        [0, -10], [-20, -16], [20, -16],
        [0, -24], [-12, -32], [12, -32], [0, -43]
    ];

    lightCoords.forEach(([lx, lz], idx) => {
        const panelMat = new THREE.MeshBasicMaterial({ color: 0xfef9d0 });
        const panelMesh = new THREE.Mesh(panelGeo, panelMat);
        panelMesh.rotation.x = Math.PI / 2;
        panelMesh.position.set(lx, 7.55, lz);
        scene.add(panelMesh);

        const pLight = new THREE.PointLight(0xffefa6, 1.15, 22, 1.8);
        pLight.position.set(lx, 7.2, lz);
        scene.add(pLight);

        ceilingLights.push({
            mesh: panelMesh,
            light: pLight,
            baseIntensity: idx % 3 === 0 ? 0.85 : 1.15,
            flickerSeed: Math.random() * 100
        });
    });

    anomalyRimLight = new THREE.PointLight(0xdbe8ff, 1.15, 11);
    anomalyRimLight.position.set(0, 3.0, -18);
    scene.add(anomalyRimLight);
}

function buildFloatingAnomalyDust() {
    const count = 380;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 90;
        pos[i * 3 + 1] = 0.3 + Math.random() * 6.8;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    floatingGlyphs = new THREE.Points(
        geo,
        new THREE.PointsMaterial({ color: 0xe8d878, size: 0.08, transparent: true, opacity: 0.42 })
    );
    scene.add(floatingGlyphs);
}

// ============================================================================
// CENTER CURSOR INTERACTION, COMBAT & WEAPON ACTIONS
// ============================================================================

function showCursorEventFeedback(text, colorHex = '#33f3ff') {
    const labelEl = document.getElementById('cursor-event-label');
    const ringEl = document.getElementById('cursor-reticle-ring');
    if (labelEl) {
        labelEl.textContent = text;
        labelEl.style.opacity = '1';
        labelEl.style.borderColor = colorHex;
    }
    if (ringEl) {
        ringEl.style.borderColor = colorHex;
        ringEl.style.transform = 'scale(1.35)';
    }
    if (vrReticle3D) vrReticle3D.material.color.set(colorHex);
}

function clearCursorEventFeedback() {
    const labelEl = document.getElementById('cursor-event-label');
    const ringEl = document.getElementById('cursor-reticle-ring');
    const dwellCircle = document.getElementById('dwell-progress-circle');
    if (labelEl) labelEl.style.opacity = '0';
    if (ringEl) {
        ringEl.style.borderColor = 'rgba(232,216,120,0.9)';
        ringEl.style.transform = 'scale(1.0)';
    }
    if (dwellCircle) dwellCircle.style.strokeDashoffset = '138.2';
    if (vrReticle3D) vrReticle3D.material.color.setHex(0x00f0ff);
    if (vrDwellRing3D) vrDwellRing3D.material.opacity = 0;
}

function onCursorHoverEnter(obj) {
    const data = obj.userData || {};
    if (data.interactType === 'ui_button') {
        drawSpatialButtonLabel(obj, data.label, true);
        obj.scale.setScalar(1.05);
        showCursorEventFeedback(data.label, '#33f3ff');
    } else if (data.interactType === 'waypoint') {
        if (data.ringMat) data.ringMat.color.setHex(0x00f0ff);
        if (data.beaconMesh) data.beaconMesh.scale.setScalar(1.4);
        showCursorEventFeedback(data.label, '#33f3ff');
    } else if (data.interactType === 'walk_toggle') {
        showCursorEventFeedback(state.autoWalk ? 'Tatap: BERHENTI JALAN' : 'Tatap: MULAI JALAN TERUS', '#4dff33');
    } else if (data.interactType === 'pause_menu') {
        showCursorEventFeedback('Tatap: BUKA MENU / JEDA', '#e8d878');
    } else if (data.interactType === 'fuse') {
        showCursorEventFeedback(data.label, '#ffd700');
    } else if (data.interactType === 'mystery_drop') {
        showCursorEventFeedback(data.label, '#ff9933');
    } else if (data.interactType === 'exit_gate') {
        showCursorEventFeedback(data.label, state.exitGateUnlocked ? '#39ff14' : '#ff3b3b');
    } else if (data.interactType === 'monster') {
        showCursorEventFeedback('CHIMERA #3C1E', '#ff3b3b');
    } else if (data.interactType === 'floor') {
        showCursorEventFeedback('Titik Lantai [Tatap untuk Jalan]', '#e8d878');
    }
}

function onCursorHoverExit(obj) {
    if (!obj) return;
    const data = obj.userData || {};
    if (data.interactType === 'ui_button') {
        drawSpatialButtonLabel(obj, data.label, false);
        obj.scale.setScalar(1.0);
    } else if (data.interactType === 'waypoint') {
        if (data.ringMat) data.ringMat.color.setHex(0x39ff14);
        if (data.beaconMesh) data.beaconMesh.scale.setScalar(1.0);
    }
    clearCursorEventFeedback();
}

function handleUIButtonAction(actionId) {
    window.AudioManager.playSfx('click');
    if (actionId === 'start_game') {
        startGame();
    } else if (actionId === 'result_primary') {
        if (state.gameStatus === 'paused') resumeFromPause();
        else restartGame();
    } else if (actionId === 'go_lobby') {
        goToLobby();
    } else if (actionId === 'toggle_stereo') {
        toggleStereoMode();
    } else if (actionId === 'cycle_dwell') {
        const opts = [0.35, 0.45, 0.65, 0.85];
        const idx = opts.findIndex(v => Math.abs(v - state.dwellDuration) < 0.05);
        state.dwellDuration = opts[(idx + 1) % opts.length];
        updateLobbyButtonLabels();
    } else if (actionId === 'cycle_volume') {
        const vols = [0.85, 1.0, 0.5, 0.0];
        const idx = vols.findIndex(v => Math.abs(v - window.AudioManager.masterVolume) < 0.08);
        window.AudioManager.setVolume(vols[(idx + 1) % vols.length]);
        updateLobbyButtonLabels();
    } else if (actionId === 'toggle_fx') {
        state.vhsEnabled = !state.vhsEnabled;
        state.cutoutOutline = state.vhsEnabled;
        window.setCutoutAuraVisibility(state.cutoutOutline);
        const vhsEl = document.getElementById('vhs-filter-layer');
        if (vhsEl) vhsEl.style.display = state.vhsEnabled ? 'block' : 'none';
        updateLobbyButtonLabels();
    }
}

function collectFuse(fuseRecord) {
    if (!fuseRecord || fuseRecord.collected) return;
    fuseRecord.collected = true;
    const idx = interactables.indexOf(fuseRecord.hitMesh);
    if (idx >= 0) interactables.splice(idx, 1);
    scene.remove(fuseRecord.group);

    state.fusesCollected++;
    window.AudioManager.playSfx('fuse');
    triggerGlitchBurst(160);

    if (state.fusesCollected >= state.fusesRequired) {
        state.exitGateUnlocked = true;
        updateExitGateVisual();
        window.AudioManager.playSfx('gate');
        showCursorEventFeedback('3/3 FUSE TERKUMPUL! EXIT GATE DI UTARA TERBUKA!', '#39ff14');
    } else {
        showCursorEventFeedback(`FUSE #${fuseRecord.id} DIAMBIL (${state.fusesCollected}/${state.fusesRequired})`, '#ffd700');
    }
    updateTopDomReadouts();
}

function collectMysteryDrop(dropRecord) {
    if (!dropRecord) return;
    const idx = interactables.indexOf(dropRecord.hitMesh);
    if (idx >= 0) interactables.splice(idx, 1);
    scene.remove(dropRecord.group);
    const dIdx = dropNodes.indexOf(dropRecord);
    if (dIdx >= 0) dropNodes.splice(dIdx, 1);

    equipMysteryItem(dropRecord.dropType, 'Ambil');
}

function executeCursorSelectAction(obj, hitPoint) {
    if (!obj) return;
    const data = obj.userData || {};

    if (data.interactType === 'ui_button') {
        handleUIButtonAction(data.actionId);
        return;
    }

    if (state.gameStatus !== 'playing') return;
    window.AudioManager.init();

    if (data.interactType === 'walk_toggle') {
        state.autoWalk = !state.autoWalk;
        state.isMovingToTarget = false;
        window.AudioManager.playSfx('click');
        walkToggleRingMesh.material.color.setHex(state.autoWalk ? 0x39ff14 : 0x33f3ff);
        showCursorEventFeedback(state.autoWalk ? 'JALAN OTOMATIS: AKTIF' : 'JALAN OTOMATIS: BERHENTI', state.autoWalk ? '#4dff33' : '#33f3ff');
        return;
    }

    if (data.interactType === 'pause_menu') {
        togglePauseGame();
        return;
    }

    if (data.interactType === 'waypoint') {
        state.autoWalk = false;
        walkToggleRingMesh.material.color.setHex(0x33f3ff);
        state.playerTargetPos.set(data.targetPos.x, 2.2, data.targetPos.z);
        state.isMovingToTarget = true;
        state.waypointsVisited++;
        window.AudioManager.playSfx('click');
        showCursorEventFeedback(`Menuju Waypoint #${data.waypointIndex + 1}`, '#4dff33');
        return;
    }

    if (data.interactType === 'floor' && hitPoint) {
        const dir = new THREE.Vector3(hitPoint.x - state.playerPos.x, 0, hitPoint.z - state.playerPos.z);
        const dist = dir.length();
        if (dist > 1.0) {
            const stepDist = Math.min(dist, 14.0);
            dir.normalize().multiplyScalar(stepDist);
            const dest = new THREE.Vector3(state.playerPos.x + dir.x, 2.2, state.playerPos.z + dir.z);
            resolveCircleWorldCollision(dest, state.playerRadius);
            state.autoWalk = false;
            walkToggleRingMesh.material.color.setHex(0x33f3ff);
            state.playerTargetPos.copy(dest);
            state.isMovingToTarget = true;
            state.waypointsVisited++;
            showCursorEventFeedback(`Jalan (${stepDist.toFixed(1)}m)`, '#33f3ff');
        }
        return;
    }

    if (data.interactType === 'fuse') {
        collectFuse(data.fuseRecord || fuseNodes.find(f => f.id === data.fuseId));
        return;
    }

    if (data.interactType === 'mystery_drop') {
        collectMysteryDrop(data.dropRecord);
        return;
    }

    if (data.interactType === 'exit_gate') {
        if (state.exitGateUnlocked) {
            triggerWinSequence();
        } else {
            showCursorEventFeedback(`Butuh ${state.fusesRequired - state.fusesCollected} Fuse lagi!`, '#ff3b3b');
        }
    }
}

function damageChimera(amount, knockbackDist = 0, stunSec = 0, slowSec = 0) {
    if (state.monsterKoTimer > 0 || state.gameStatus !== 'playing') return;

    state.monsterHp = Math.max(0, state.monsterHp - amount);
    if (stunSec > 0) state.monsterStunTimer = Math.max(state.monsterStunTimer, stunSec);
    if (slowSec > 0) state.monsterSlowTimer = Math.max(state.monsterSlowTimer, slowSec);

    if (knockbackDist > 0) {
        const pushDir = new THREE.Vector3(
            state.monsterPos.x - state.playerPos.x,
            0,
            state.monsterPos.z - state.playerPos.z
        );
        if (pushDir.lengthSq() < 0.001) pushDir.set(0, 0, -1);
        pushDir.normalize();
        const steps = Math.ceil(knockbackDist / 0.5);
        for (let s = 0; s < steps; s++) {
            state.monsterPos.addScaledVector(pushDir, knockbackDist / steps);
            resolveCircleWorldCollision(state.monsterPos, state.monsterRadius);
        }
        state.monsterPos.y = 0;
    }

    if (state.monsterHp <= 0) {
        state.monsterKoTimer = 12.0;
        state.monsterStunTimer = 0;
        state.chimeraKOs++;
        if (monsterRoot) monsterRoot.visible = false;
        if (monsterHitboxMesh) monsterHitboxMesh.visible = false;
        window.AudioManager.playSfx('ko');
        triggerGlitchBurst(420);
        showCursorEventFeedback('CHIMERA KO! (Respawn dalam 12 detik)', '#33f3ff');
    }
}

function spawnBulletTracer(startPos, endPos) {
    const delta = new THREE.Vector3().subVectors(endPos, startPos);
    const dist = Math.max(0.2, delta.length());
    const mid = new THREE.Vector3().addVectors(startPos, endPos).multiplyScalar(0.5);

    const geo = new THREE.CylinderGeometry(0.016, 0.036, dist, 6);
    geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
        color: 0xffb833, transparent: true, opacity: 0.95,
        blending: THREE.AdditiveBlending, depthWrite: false
    });
    const bolt = new THREE.Mesh(geo, mat);
    bolt.position.copy(mid);
    bolt.lookAt(endPos);
    scene.add(bolt);
    bulletTracers.push({ mesh: bolt, life: 0.11, maxLife: 0.11 });
}

function spawnImpactSparks(hitPos) {
    const count = 10;
    for (let i = 0; i < count; i++) {
        const spark = new THREE.Mesh(
            new THREE.SphereGeometry(0.045, 5, 5),
            new THREE.MeshBasicMaterial({
                color: i % 2 === 0 ? 0xff7b1a : 0xffe066,
                transparent: true, opacity: 1.0,
                blending: THREE.AdditiveBlending, depthWrite: false
            })
        );
        spark.position.copy(hitPos);
        scene.add(spark);
        const vel = new THREE.Vector3(
            (Math.random() - 0.5) * 7.5,
            1.5 + Math.random() * 5.0,
            (Math.random() - 0.5) * 7.5
        );
        impactSparks.push({ mesh: spark, velocity: vel, life: 0.28, maxLife: 0.28 });
    }
}

function fireAK47AtMonster(hitPoint) {
    if (!state.heldItem || state.heldItem.type !== 'ak47' || state.akFireCooldown > 0) return;
    state.akFireCooldown = 0.13;
    state.akRecoilTimer = 0.11;
    state.muzzleFlashTimer = 0.065;
    state.heldItem.ammo--;

    window.AudioManager.playSfx('ak47');
    muzzleFlashLight.intensity = 10.5;
    if (muzzleFlashGroup) {
        muzzleFlashGroup.visible = true;
        muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
        muzzleFlashGroup.scale.setScalar(0.85 + Math.random() * 0.55);
    }
    state.cameraShake = Math.max(state.cameraShake, 0.055);

    const muzzleWorld = muzzleFlashGroup
        ? muzzleFlashGroup.getWorldPosition(new THREE.Vector3())
        : new THREE.Vector3(0.32, -0.22, -1.2).applyMatrix4(camera.matrixWorld);
    const targetPt = hitPoint ? hitPoint.clone() : state.monsterPos.clone().add(new THREE.Vector3(0, 2.2, 0));
    spawnBulletTracer(muzzleWorld, targetPt);
    spawnImpactSparks(targetPt);

    damageChimera(8, 0.55, 0, 1.2);
    showCursorEventFeedback(`AK-47 DOR! (${state.heldItem.ammo} Peluru)`, '#ff9933');

    if (state.heldItem.ammo <= 0) {
        showCursorEventFeedback('Peluru AK-47 Habis!', '#e8d878');
        clearHeldItem();
    } else {
        updateTopDomReadouts();
    }
}

function swingPanciAtMonster() {
    if (!state.heldItem || state.heldItem.type !== 'panci' || state.panciSwingCooldown > 0) return;
    state.panciSwingCooldown = 0.75;
    state.panciSwingAnimTimer = 0.35;
    state.heldItem.uses--;

    window.AudioManager.playSfx('bonk');
    state.cameraShake = 0.22;
    triggerGlitchBurst(220);

    damageChimera(50, 7.0, 5.0, 0);
    showCursorEventFeedback(`BONK!! PANCI GEBUK CHIMERA! (Sisa ${state.heldItem.uses}x)`, '#ffe600');

    if (state.heldItem.uses <= 0) {
        showCursorEventFeedback('Panci Penyok & Hancur!', '#e8d878');
        clearHeldItem();
    } else {
        updateTopDomReadouts();
    }
}

function throwHeldLanternAtMonster() {
    if (!state.heldItem || state.heldItem.type !== 'lantern') return;
    clearHeldItem();

    const camWorldPos = camera.getWorldPosition(new THREE.Vector3());
    const camWorldDir = camera.getWorldDirection(new THREE.Vector3());

    const lantern = createBlueLanternMesh(1.0);
    lantern.position.copy(camWorldPos).addScaledVector(camWorldDir, 0.8);
    scene.add(lantern);

    const vel = camWorldDir.clone().multiplyScalar(22.0);
    vel.y += 2.8;
    thrownLanterns.push({ group: lantern, velocity: vel, life: 4.5 });
    window.AudioManager.playSfx('throw');
    showCursorEventFeedback('LENTERA BIRU DILEMPAR!', '#00f0ff');
}

function updateCenterCursorRaycast(dt) {
    if (!state.vrEntryDone) return;
    const dwellCircle = document.getElementById('dwell-progress-circle');
    const circumference = 138.2;

    raycaster.setFromCamera(new THREE.Vector2(0, 0), camera);

    let targets;
    if (state.gameStatus === 'lobby') {
        targets = Object.values(lobbyButtons);
    } else if (state.gameStatus === 'gameover' || state.gameStatus === 'win' || state.gameStatus === 'paused') {
        targets = Object.values(resultButtons);
    } else if (state.gameStatus === 'playing') {
        targets = [...wallMeshes, ...interactables];
    } else {
        return;
    }

    const hits = raycaster.intersectObjects(targets, false);

    // Filter out anything behind a wall when playing
    let validHit = null;
    if (hits.length > 0 && hits[0].distance < 36) {
        if (state.gameStatus === 'playing') {
            if (!hits[0].object.userData.isWall) {
                validHit = hits[0];
            }
        } else {
            validHit = hits[0];
        }
    }

    if (validHit) {
        const hitObj = validHit.object;
        const data = hitObj.userData || {};

        if (floorWalkCursorMesh) {
            if (state.gameStatus === 'playing' && (data.isFloor || data.interactType === 'waypoint')) {
                floorWalkCursorMesh.visible = true;
                floorWalkCursorMesh.position.set(validHit.point.x, 0.05, validHit.point.z);
            } else {
                floorWalkCursorMesh.visible = false;
            }
        }

        // Auto-combat when Center Cursor aims directly at Chimera while holding weapon!
        if (state.gameStatus === 'playing' && data.interactType === 'monster' && state.heldItem) {
            if (state.heldItem.type === 'ak47' && validHit.distance <= 24.0) {
                fireAK47AtMonster(validHit.point);
            } else if (state.heldItem.type === 'panci' && validHit.distance <= 4.8) {
                swingPanciAtMonster();
            } else if (state.heldItem.type === 'lantern' && validHit.distance <= 20.0) {
                state.lanternAimDwell += dt;
                if (state.lanternAimDwell >= 0.25) {
                    state.lanternAimDwell = 0;
                    throwHeldLanternAtMonster();
                }
            }
        } else {
            state.lanternAimDwell = 0;
        }

        if (state.currentHoverObj !== hitObj) {
            if (state.currentHoverObj) onCursorHoverExit(state.currentHoverObj);
            state.currentHoverObj = hitObj;
            state.hoverHoldTime = 0;
            onCursorHoverEnter(hitObj);
        } else {
            const validFloorDwell = !data.isFloor || (validHit.distance > 1.3 && validHit.distance < 24.0);
            const canDwell = data.interactType !== 'monster' && validFloorDwell;

            if (canDwell) {
                const neededDwell =
                    data.interactType === 'walk_toggle' ? 0.35 :
                    (data.interactType === 'fuse' || data.interactType === 'mystery_drop') ? 0.30 :
                    state.dwellDuration;

                state.hoverHoldTime += dt;
                const progress = Math.min(1.0, state.hoverHoldTime / neededDwell);
                if (dwellCircle) dwellCircle.style.strokeDashoffset = String(circumference * (1 - progress));
                if (vrDwellRing3D) {
                    vrDwellRing3D.material.opacity = progress * 0.92;
                    vrDwellRing3D.scale.setScalar(0.6 + progress * 0.6);
                }
                if (state.hoverHoldTime >= neededDwell) {
                    state.hoverHoldTime = 0;
                    executeCursorSelectAction(hitObj, validHit.point);
                }
            } else {
                if (dwellCircle) dwellCircle.style.strokeDashoffset = String(circumference);
                if (vrDwellRing3D) vrDwellRing3D.material.opacity = 0;
            }
        }
    } else {
        if (floorWalkCursorMesh) floorWalkCursorMesh.visible = false;
        state.lanternAimDwell = 0;
        if (state.currentHoverObj) {
            onCursorHoverExit(state.currentHoverObj);
            state.currentHoverObj = null;
            state.hoverHoldTime = 0;
        }
    }

    // Proximity auto-pickup for Fuses, Mystery Drops, and active Exit Gate
    if (state.gameStatus === 'playing') {
        for (let i = fuseNodes.length - 1; i >= 0; i--) {
            const fn = fuseNodes[i];
            if (!fn.collected) {
                const d = Math.hypot(fn.group.position.x - state.playerPos.x, fn.group.position.z - state.playerPos.z);
                if (d < 2.2) collectFuse(fn);
            }
        }

        for (let i = dropNodes.length - 1; i >= 0; i--) {
            const dn = dropNodes[i];
            const d = Math.hypot(dn.group.position.x - state.playerPos.x, dn.group.position.z - state.playerPos.z);
            if (d < 1.95) collectMysteryDrop(dn);
        }

        if (state.exitGateUnlocked) {
            const dGate = Math.hypot(exitGateGroup.position.x - state.playerPos.x, exitGateGroup.position.z - state.playerPos.z);
            if (dGate < 2.6) triggerWinSequence();
        }
    }
}

// ============================================================================
// LOCOMOTION (HYBRID GAZE + OPTIONAL GAMEPAD/KEYBOARD)
// ============================================================================

function getConnectedGamepad() {
    if (navigator.getGamepads) {
        const pads = navigator.getGamepads();
        if (pads) {
            for (let i = 0; i < pads.length; i++) {
                if (pads[i] && pads[i].connected) return pads[i];
            }
        }
    }
    return null;
}

function getMovementDirections() {
    const forward = new THREE.Vector3();
    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 0.0001) {
        forward.set(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), state.camYaw);
    }
    forward.normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    return { forward, right };
}

function updatePlayerLocomotion(dt) {
    const { forward, right } = getMovementDirections();

    // 1. Optional keyboard / gamepad input
    let rawX = 0;
    let rawY = 0;
    let isSprinting = false;
    const pad = getConnectedGamepad();
    if (pad && pad.axes && pad.axes.length >= 2) {
        const dz = state.gamepadSettings.deadzone;
        const ax0 = Math.abs(pad.axes[0]) > dz ? pad.axes[0] : 0;
        const ax1 = Math.abs(pad.axes[1]) > dz ? pad.axes[1] : 0;
        rawX = ax0;
        rawY = state.gamepadSettings.invertJoystick ? ax1 : -ax1;
    }
    if (state.keysDown.KeyW || state.keysDown.ArrowUp) rawY += 1;
    if (state.keysDown.KeyS || state.keysDown.ArrowDown) rawY -= 1;
    if (state.keysDown.KeyD) rawX += 1;
    if (state.keysDown.KeyA) rawX -= 1;
    if (state.keysDown.ShiftLeft || state.keysDown.ShiftRight) isSprinting = true;

    const inputLen = Math.hypot(rawX, rawY);
    if (inputLen > 1) {
        rawX /= inputLen;
        rawY /= inputLen;
    }

    if (inputLen > 0.05) {
        state.isMovingToTarget = false;
        const speed = state.gamepadSettings.speed * (isSprinting ? state.gamepadSettings.sprintMultiplier : 1.0);
        const desired = new THREE.Vector3()
            .addScaledVector(right, rawX * speed)
            .addScaledVector(forward, rawY * speed);
        const blend = 1 - Math.exp(-state.gamepadSettings.acceleration * dt);
        state.velocityX += (desired.x - state.velocityX) * blend;
        state.velocityZ += (desired.z - state.velocityZ) * blend;
    } else if (state.autoWalk) {
        // 2. Hybrid Gaze Auto-Walk: walk smoothly toward head direction
        const desired = forward.clone().multiplyScalar(state.autoWalkSpeed);
        const blend = 1 - Math.exp(-10 * dt);
        state.velocityX += (desired.x - state.velocityX) * blend;
        state.velocityZ += (desired.z - state.velocityZ) * blend;
    } else if (state.isMovingToTarget) {
        // 3. Gaze Dwell Point-to-Point Move
        const toTarget = new THREE.Vector3().subVectors(state.playerTargetPos, state.playerPos);
        toTarget.y = 0;
        const remDist = toTarget.length();
        if (remDist < 0.2) {
            state.isMovingToTarget = false;
            state.velocityX = 0;
            state.velocityZ = 0;
        } else {
            toTarget.normalize();
            const speed = Math.min(state.moveSpeed, remDist / Math.max(dt, 0.016));
            state.velocityX = toTarget.x * speed;
            state.velocityZ = toTarget.z * speed;
        }
    } else {
        const damping = Math.exp(-state.gamepadSettings.friction * dt);
        state.velocityX *= damping;
        state.velocityZ *= damping;
        if (Math.abs(state.velocityX) < 0.01) state.velocityX = 0;
        if (Math.abs(state.velocityZ) < 0.01) state.velocityZ = 0;
    }

    // Apply movement through Circle-vs-AABB push-out resolver (smooth wall sliding, zero tunneling)
    if (Math.abs(state.velocityX) > 0.001 || Math.abs(state.velocityZ) > 0.001) {
        const nextPos = state.playerPos.clone();
        nextPos.x += state.velocityX * dt;
        nextPos.z += state.velocityZ * dt;
        resolveCircleWorldCollision(nextPos, state.playerRadius);
        state.playerPos.x = nextPos.x;
        state.playerPos.z = nextPos.z;
    }

    // WebXR physical roomscale head offset check
    if (renderer.xr.isPresenting) {
        const xrCamPos = new THREE.Vector3();
        camera.getWorldPosition(xrCamPos);
        const clampedHead = xrCamPos.clone();
        resolveCircleWorldCollision(clampedHead, 0.45);
        const corrX = clampedHead.x - xrCamPos.x;
        const corrZ = clampedHead.z - xrCamPos.z;
        if (Math.abs(corrX) > 0.001 || Math.abs(corrZ) > 0.001) {
            state.playerPos.x += corrX;
            state.playerPos.z += corrZ;
        }
    }

    // Keep look-down walk toggle ring and look-up pause ring centered on player
    if (walkToggleRingMesh) {
        walkToggleRingMesh.position.set(state.playerPos.x, 0.07, state.playerPos.z);
    }
    if (pauseLookUpRingMesh) {
        pauseLookUpRingMesh.position.set(state.playerPos.x, 5.8, state.playerPos.z);
    }
}

// ============================================================================
// MONSTER BFS CORRIDOR AI & PROJECTILES
// ============================================================================

function pickNewMonsterPatrolTarget() {
    if (waypointNodes.length === 0) return;
    const randomWP = waypointNodes[Math.floor(Math.random() * waypointNodes.length)];
    state.monsterPatrolTarget.copy(randomWP.pos);
}

function respawnChimeraFarFromPlayer() {
    let bestWp = waypointNodes[0];
    let bestDist = -1;
    waypointNodes.forEach(wp => {
        const d = Math.hypot(wp.pos.x - state.playerPos.x, wp.pos.z - state.playerPos.z);
        if (d > bestDist) {
            bestDist = d;
            bestWp = wp;
        }
    });
    if (bestWp) state.monsterPos.set(bestWp.pos.x, 0, bestWp.pos.z);
    else state.monsterPos.set(0, 0, -18);

    state.monsterHp = state.monsterMaxHp;
    state.monsterKoTimer = 0;
    state.monsterStunTimer = 0;
    state.monsterPath = [];
    if (monsterRoot) monsterRoot.visible = true;
    if (monsterHitboxMesh) monsterHitboxMesh.visible = true;
    showCursorEventFeedback('CHIMERA BANGKIT KEMBALI DI KORIDOR!', '#ff3b3b');
}

function updateMonsterAI(dt, t, distToPlayer) {
    let walkSpeed = 2.2;
    let walkAmplitude = 0.08;
    let targetScareMorph = 0.0;
    let targetRoarMorph = 0.0;

    if (state.monsterKoTimer > 0) {
        state.monsterKoTimer = Math.max(0, state.monsterKoTimer - dt);
        if (state.monsterKoTimer <= 0) {
            respawnChimeraFarFromPlayer();
        }
        return { walkSpeed, walkAmplitude, targetScareMorph, targetRoarMorph };
    }

    if (state.monsterSlowTimer > 0) {
        state.monsterSlowTimer = Math.max(0, state.monsterSlowTimer - dt);
    }

    const approachThreshold = 22.0;
    const catchThreshold = 2.65;

    if (state.monsterStunTimer > 0) {
        state.monsterStunTimer = Math.max(0, state.monsterStunTimer - dt);
        state.behavior = 'stunned';
        walkSpeed = 0.4;
        walkAmplitude = 0.12;
        targetScareMorph = 1.0;
        targetRoarMorph = 0.85;
        anomalyRimLight.color.setHex(0x00f0ff);
        return { walkSpeed, walkAmplitude, targetScareMorph, targetRoarMorph };
    }

    anomalyRimLight.color.setHex(0xdbe8ff);

    if (distToPlayer < catchThreshold && state.repellentShieldTimer <= 0) {
        triggerGameOverSequence();
        return { walkSpeed, walkAmplitude, targetScareMorph, targetRoarMorph };
    }

    const isChasing = distToPlayer < approachThreshold;
    const baseSpeed = state.monsterSlowTimer > 0 ? state.monsterSpeed * 0.45 : state.monsterSpeed;
    const effectiveSpeed = (state.repellentShieldTimer > 0 ? baseSpeed * 0.4 : baseSpeed) * (isChasing ? 1.0 : 0.68);
    const goalPos = isChasing ? state.playerPos : state.monsterPatrolTarget;

    if (isChasing) {
        state.behavior = 'chase';
        walkSpeed = 7.8;
        walkAmplitude = 0.38;
        window.AudioManager.triggerApproachFaaah();

        const alertBanner = document.getElementById('anomaly-alert');
        const alertText = document.getElementById('anomaly-alert-text');
        if (alertBanner && alertText) {
            alertText.textContent = `PERINGATAN: CHIMERA MENGEJAR (${distToPlayer.toFixed(1)}m)!`;
            alertBanner.style.opacity = '1';
        }

        const closeness = THREE.MathUtils.clamp(1.0 - (distToPlayer / approachThreshold), 0, 1);
        if (Math.sin(t * 2.2) > 0.25) {
            targetScareMorph = closeness * 0.95;
            targetRoarMorph = 0.0;
        } else {
            targetRoarMorph = closeness;
            targetScareMorph = 0.0;
        }
    } else {
        state.behavior = 'patrol';
        walkSpeed = 4.2;
        walkAmplitude = 0.22;
        const alertBanner = document.getElementById('anomaly-alert');
        if (alertBanner) alertBanner.style.opacity = '0';
        if (window.AudioManager.currentChannel === 'none') {
            window.AudioManager.startBGMCycle();
        }
        if (Math.hypot(goalPos.x - state.monsterPos.x, goalPos.z - state.monsterPos.z) < 2.2) {
            pickNewMonsterPatrolTarget();
        }
    }

    // Move along direct line-of-sight if clear, otherwise follow BFS corridor path
    let moveTarget = goalPos;
    if (!hasLineOfSight(state.monsterPos, goalPos, 0.58)) {
        state.monsterPathRefreshTimer -= dt;
        if (state.monsterPathRefreshTimer <= 0 || state.monsterPath.length === 0) {
            state.monsterPath = computeBFSPath(state.monsterPos, goalPos);
            state.monsterPathRefreshTimer = 0.32;
        }
        while (state.monsterPath.length > 0) {
            const wp = state.monsterPath[0];
            if (Math.hypot(wp.x - state.monsterPos.x, wp.z - state.monsterPos.z) < 1.1) {
                state.monsterPath.shift();
            } else {
                moveTarget = wp;
                break;
            }
        }
    } else {
        state.monsterPath = [];
    }

    const stepDir = new THREE.Vector3(moveTarget.x - state.monsterPos.x, 0, moveTarget.z - state.monsterPos.z);
    if (stepDir.lengthSq() > 0.001) {
        stepDir.normalize();
        state.monsterPos.addScaledVector(stepDir, effectiveSpeed * dt);
        resolveCircleWorldCollision(state.monsterPos, state.monsterRadius);
        state.monsterPos.y = 0;
        state.monsterYaw = Math.atan2(stepDir.x, stepDir.z);
    }

    return { walkSpeed, walkAmplitude, targetScareMorph, targetRoarMorph };
}

function updateProjectilesAndTracers(dt) {
    // Glowing 3D bullet tracers fade out
    for (let i = bulletTracers.length - 1; i >= 0; i--) {
        const bt = bulletTracers[i];
        bt.life -= dt;
        const alpha = Math.max(0, bt.life / bt.maxLife);
        bt.mesh.material.opacity = alpha;
        bt.mesh.scale.set(alpha, alpha, 1);
        if (bt.life <= 0) {
            scene.remove(bt.mesh);
            bt.mesh.geometry.dispose();
            bt.mesh.material.dispose();
            bulletTracers.splice(i, 1);
        }
    }

    // Impact fire sparks burst
    for (let i = impactSparks.length - 1; i >= 0; i--) {
        const sp = impactSparks[i];
        sp.life -= dt;
        sp.mesh.position.addScaledVector(sp.velocity, dt);
        sp.velocity.y -= 14.0 * dt;
        const alpha = Math.max(0, sp.life / sp.maxLife);
        sp.mesh.material.opacity = alpha;
        sp.mesh.scale.setScalar(0.5 + alpha * 0.9);
        if (sp.life <= 0) {
            scene.remove(sp.mesh);
            sp.mesh.geometry.dispose();
            sp.mesh.material.dispose();
            impactSparks.splice(i, 1);
        }
    }

    // Thrown Blue Lanterns
    for (let i = thrownLanterns.length - 1; i >= 0; i--) {
        const tl = thrownLanterns[i];
        tl.life -= dt;
        tl.group.position.addScaledVector(tl.velocity, dt);
        tl.velocity.y -= 13.5 * dt;

        if (state.monsterKoTimer <= 0) {
            const dMon = Math.hypot(
                tl.group.position.x - state.monsterPos.x,
                tl.group.position.z - state.monsterPos.z
            );
            if (dMon < 3.0) {
                window.AudioManager.playSfx('bonk');
                damageChimera(30, 6.5, 7.0, 0);
                state.repellentShieldTimer = 6.0;
                showCursorEventFeedback('HIT! CHIMERA TERSTUN 7 DETIK OLEH LENTERA!', '#00f0ff');
                scene.remove(tl.group);
                thrownLanterns.splice(i, 1);
                continue;
            }
        }

        if (checkWallCollision(tl.group.position, 0.35)) {
            tl.velocity.x *= -0.5;
            tl.velocity.z *= -0.5;
        }
        if (tl.group.position.y <= 0.35) {
            tl.group.position.y = 0.35;
            tl.velocity.y = Math.abs(tl.velocity.y) * 0.4;
            tl.velocity.x *= 0.7;
            tl.velocity.z *= 0.7;
        }
        if (tl.life <= 0) {
            scene.remove(tl.group);
            thrownLanterns.splice(i, 1);
        }
    }
}

// ============================================================================
// GAME STATE TRANSITIONS & FULL VR ENTRY
// ============================================================================

function updateTopDomReadouts() {
    const fuseEl = document.getElementById('fuse-readout');
    if (fuseEl) fuseEl.textContent = `${state.fusesCollected}/${state.fusesRequired}`;

    const grabEl = document.getElementById('grab-readout');
    if (grabEl) {
        if (!state.heldItem) grabEl.textContent = 'KOSONG';
        else if (state.heldItem.type === 'ak47') grabEl.textContent = `AK-47 (${state.heldItem.ammo})`;
        else if (state.heldItem.type === 'panci') grabEl.textContent = `PANCI (${state.heldItem.uses}x)`;
        else grabEl.textContent = 'LENTERA BIRU';
    }
}

function goToLobby() {
    window.AudioManager.stopAll();
    state.gameStatus = 'lobby';
    state.autoWalk = false;
    state.isMovingToTarget = false;
    state.playerPos.set(0, 2.2, 28);
    state.camYaw = 0;
    state.camPitch = 0;
    state.monsterPos.set(0, 0, -18);
    state.monsterKoTimer = 0;
    state.monsterStunTimer = 0;
    if (monsterRoot) monsterRoot.visible = true;
    if (monsterHitboxMesh) monsterHitboxMesh.visible = false;
    clearHeldItem();
    clearMysteryDrops();

    lobbyPanelGroup.visible = true;
    resultPanelGroup.visible = false;
    if (walkToggleRingMesh) walkToggleRingMesh.visible = false;
    if (pauseLookUpRingMesh) pauseLookUpRingMesh.visible = false;
    updateLobbyButtonLabels();

    const badge = document.getElementById('game-state-badge');
    if (badge) badge.textContent = 'LOBBY VR // SIAP';
}

function startGame() {
    window.AudioManager.init();
    const entryOverlay = document.getElementById('vr-entry-overlay');
    if (entryOverlay) entryOverlay.classList.add('hidden');

    state.playerPos.set(0, 2.2, 28);
    state.playerTargetPos.set(0, 2.2, 28);
    playerRig.position.copy(state.playerPos);
    state.isMovingToTarget = false;
    state.autoWalk = false;
    state.velocityX = 0;
    state.velocityZ = 0;
    state.camYaw = 0;
    state.camPitch = 0;

    state.monsterPos.set(0, 0, -18);
    state.monsterHp = state.monsterMaxHp;
    state.monsterKoTimer = 0;
    state.monsterStunTimer = 0;
    state.monsterSlowTimer = 0;
    state.monsterPath = [];
    state.behavior = 'patrol';
    state.scareMorph = 0;
    state.roarMorph = 0;

    if (monsterRoot) monsterRoot.visible = true;
    if (monsterHitboxMesh) monsterHitboxMesh.visible = true;

    state.survivalTime = 0;
    state.waypointsVisited = 0;
    state.chimeraKOs = 0;
    state.fusesCollected = 0;
    state.exitGateUnlocked = false;
    state.repellentShieldTimer = 0;
    state.mysterySpawnTimer = 10.0;

    clearHeldItem();
    clearMysteryDrops();
    spawnRoundFuses();
    for (let i = 0; i < 3; i++) spawnRandomMysteryDrop();
    updateExitGateVisual();
    pickNewMonsterPatrolTarget();
    updateTopDomReadouts();

    lobbyPanelGroup.visible = false;
    resultPanelGroup.visible = false;
    if (walkToggleRingMesh) {
        walkToggleRingMesh.visible = true;
        walkToggleRingMesh.material.color.setHex(0x33f3ff);
    }
    if (pauseLookUpRingMesh) pauseLookUpRingMesh.visible = true;

    state.gameStatus = 'playing';
    const badge = document.getElementById('game-state-badge');
    if (badge) badge.textContent = 'AKTIF // CARI 3 FUSE';
    window.AudioManager.startBGMCycle();
}

function restartGame() {
    startGame();
}

function togglePauseGame() {
    if (state.gameStatus === 'playing') {
        state.gameStatus = 'paused';
        state.autoWalk = false;
        state.isMovingToTarget = false;
        window.AudioManager.stopAll();
        showSpatialResultPanel('paused');
        const badge = document.getElementById('game-state-badge');
        if (badge) badge.textContent = 'DIJEDA // MENU 3D';
    } else if (state.gameStatus === 'paused') {
        resumeFromPause();
    }
}

function resumeFromPause() {
    resultPanelGroup.visible = false;
    state.gameStatus = 'playing';
    const badge = document.getElementById('game-state-badge');
    if (badge) badge.textContent = 'AKTIF // CARI 3 FUSE';
    window.AudioManager.startBGMCycle();
}

function triggerGameOverSequence() {
    if (state.gameStatus === 'scare' || state.gameStatus === 'gameover' || state.gameStatus === 'win') return;
    state.gameStatus = 'scare';
    state.autoWalk = false;
    state.isMovingToTarget = false;
    state.lungeTimer = 2.45;
    state.cameraShake = 0.36;

    window.AudioManager.triggerScareLutador();
    const alertBanner = document.getElementById('anomaly-alert');
    const alertText = document.getElementById('anomaly-alert-text');
    if (alertBanner && alertText) {
        alertText.textContent = 'TERTANGKAP ENTITAS CHIMERA!';
        alertBanner.style.opacity = '1';
    }
    triggerGlitchBurst(2200);
}

function showGameOverModal() {
    state.gameStatus = 'gameover';
    const alertBanner = document.getElementById('anomaly-alert');
    if (alertBanner) alertBanner.style.opacity = '0';
    const badge = document.getElementById('game-state-badge');
    if (badge) badge.textContent = 'KALAH // SINYAL PUTUS';
    showSpatialResultPanel('gameover');
}

function triggerWinSequence() {
    if (state.gameStatus === 'win' || state.gameStatus === 'scare' || state.gameStatus === 'gameover') return;
    state.gameStatus = 'win';
    state.autoWalk = false;
    state.isMovingToTarget = false;
    window.AudioManager.stopAll();
    window.AudioManager.playSfx('win');

    const alertBanner = document.getElementById('anomaly-alert');
    if (alertBanner) alertBanner.style.opacity = '0';
    const badge = document.getElementById('game-state-badge');
    if (badge) badge.textContent = 'MENANG // BERHASIL KABUR';
    showSpatialResultPanel('win');
}

function toggleStereoMode() {
    state.stereoEnabled = !state.stereoEnabled;
    document.body.classList.toggle('stereo-active', state.stereoEnabled);

    const labelEl = document.getElementById('btn-stereo-label');
    if (labelEl) labelEl.textContent = `STEREO: ${state.stereoEnabled ? 'ON' : 'OFF'}`;

    if (!state.stereoEnabled && renderer) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, w, h);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    }
    updateLobbyButtonLabels();
}

function requestSafePointerLock(el) {
    if (!el || !el.requestPointerLock || document.pointerLockElement) return;
    try {
        const res = el.requestPointerLock();
        if (res && typeof res.catch === 'function') res.catch(() => {});
    } catch (e) {}
}

function enterFullVR(preferStereo = true) {
    window.AudioManager.init();
    state.vrEntryDone = true;

    const entryOverlay = document.getElementById('vr-entry-overlay');
    if (entryOverlay) entryOverlay.classList.add('hidden');
    const exitBtn = document.getElementById('btn-nav-exit-vr');
    if (exitBtn) exitBtn.classList.remove('hidden');

    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().then(res => {
            if (res === 'granted') state.gyroActive = true;
        }).catch(() => {});
    }

    if (preferStereo && state.xrSupported && navigator.xr && !renderer.xr.isPresenting) {
        navigator.xr.requestSession('immersive-vr', {
            optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']
        }).then((session) => {
            renderer.xr.setSession(session);
            document.body.classList.add('vr-presenting');
            document.getElementById('vr-status-badge').textContent = 'WEBXR AKTIF';
            session.addEventListener('end', () => {
                document.body.classList.remove('vr-presenting');
                document.getElementById('vr-status-badge').textContent = 'WEBXR HEADSET SIAP';
            });
        }).catch(() => {
            if (!state.stereoEnabled) toggleStereoMode();
        });
        return;
    }

    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
    }

    if (preferStereo && !state.stereoEnabled) {
        toggleStereoMode();
    } else if (!preferStereo && state.stereoEnabled) {
        toggleStereoMode();
    }

    requestSafePointerLock(renderer.domElement);

    const vrBadge = document.getElementById('vr-status-badge');
    if (vrBadge) vrBadge.textContent = state.stereoEnabled ? 'STEREO VR AKTIF' : 'FULLSCREEN MONO GAZE';
}

async function exitFullVR() {
    if (renderer.xr.isPresenting) {
        const session = renderer.xr.getSession();
        if (session) await session.end();
    }
    if (state.stereoEnabled) toggleStereoMode();
    if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
    }
    if (document.pointerLockElement && document.exitPointerLock) {
        document.exitPointerLock();
    }
    const exitBtn = document.getElementById('btn-nav-exit-vr');
    if (exitBtn) exitBtn.classList.add('hidden');
}

function triggerGlitchBurst(duration = 350) {
    const container = document.getElementById('canvas-container');
    if (!container) return;
    container.classList.add('glitch-burst');
    setTimeout(() => container.classList.remove('glitch-burst'), duration);
}

// ============================================================================
// EVENTS (POINTER LOCK + DRAG + GYROSCOPE + KEYBOARD ACCESSIBILITY)
// ============================================================================

function setupEvents() {
    const canvasEl = renderer.domElement;

    canvasEl.addEventListener('mousedown', (e) => {
        if (state.vrEntryDone) requestSafePointerLock(canvasEl);
        state.isDraggingLook = true;
        state.isPointerDown = true;
        state.prevMouseX = e.clientX;
        state.prevMouseY = e.clientY;
    });

    window.addEventListener('mousemove', (e) => {
        if (document.pointerLockElement === canvasEl) {
            state.camYaw -= e.movementX * 0.0032;
            state.camPitch = THREE.MathUtils.clamp(state.camPitch - e.movementY * 0.0028, -1.25, 1.25);
            return;
        }
        if (state.isDraggingLook) {
            const dx = e.clientX - state.prevMouseX;
            const dy = e.clientY - state.prevMouseY;
            state.camYaw -= dx * 0.0085;
            state.camPitch = THREE.MathUtils.clamp(state.camPitch - dy * 0.007, -1.25, 1.25);
            state.prevMouseX = e.clientX;
            state.prevMouseY = e.clientY;
        }
    });

    window.addEventListener('mouseup', () => {
        state.isDraggingLook = false;
        state.isPointerDown = false;
    });

    canvasEl.addEventListener('touchstart', (e) => {
        if (e.touches.length > 0) {
            state.isDraggingLook = true;
            state.prevMouseX = e.touches[0].clientX;
            state.prevMouseY = e.touches[0].clientY;
        }
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
        if (e.touches.length > 0 && state.isDraggingLook) {
            const dx = e.touches[0].clientX - state.prevMouseX;
            const dy = e.touches[0].clientY - state.prevMouseY;
            state.camYaw -= dx * 0.011;
            state.camPitch = THREE.MathUtils.clamp(state.camPitch - dy * 0.008, -1.25, 1.25);
            state.prevMouseX = e.touches[0].clientX;
            state.prevMouseY = e.touches[0].clientY;
        }
    }, { passive: true });

    window.addEventListener('touchend', () => {
        state.isDraggingLook = false;
    });

    window.addEventListener('deviceorientation', (e) => {
        if (renderer.xr.isPresenting || e.alpha === null || e.beta === null) return;
        if (state.gyroBaselineAlpha === null) state.gyroBaselineAlpha = e.alpha;
        const relAlpha = THREE.MathUtils.degToRad(e.alpha - state.gyroBaselineAlpha);
        const pitchRad = THREE.MathUtils.degToRad((e.beta || 90) - 90);
        state.camYaw = relAlpha;
        state.camPitch = THREE.MathUtils.clamp(pitchRad, -1.25, 1.25);
    });

    window.addEventListener('keydown', (e) => {
        if (e.code in state.keysDown) state.keysDown[e.code] = true;
        if (e.code === 'Escape') {
            if (state.gameStatus === 'playing' || state.gameStatus === 'paused') {
                togglePauseGame();
            }
        }
    });

    window.addEventListener('keyup', (e) => {
        if (e.code in state.keysDown) state.keysDown[e.code] = false;
    });

    window.addEventListener('resize', () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        camera.aspect = state.stereoEnabled ? (w * 0.5) / h : w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
    });
}

// ============================================================================
// MAIN RENDER LOOP
// ============================================================================

function renderFrame() {
    const dt = Math.min(clock.getDelta(), 0.1);
    state.time += dt;
    const t = state.time;

    // Flicker ceiling fluorescent panels
    ceilingLights.forEach((cl, idx) => {
        const noise = Math.sin(t * 28 + cl.flickerSeed) * Math.cos(t * 63 + idx);
        if (noise > 0.86) {
            cl.light.intensity = cl.baseIntensity * 0.2;
            cl.mesh.material.color.setHex(0x555032);
        } else {
            cl.light.intensity = cl.baseIntensity;
            cl.mesh.material.color.setHex(0xfef9d0);
        }
    });

    waypointNodes.forEach((wp, i) => {
        wp.beaconMesh.rotation.y = t * 1.8 + i;
        wp.beaconMesh.position.y = 1.05 + Math.sin(t * 2.5 + i) * 0.12;
    });

    fuseNodes.forEach((fn, i) => {
        if (!fn.collected) {
            fn.group.rotation.y = t * 2.2 + i;
            fn.group.position.y = 1.2 + Math.sin(t * 3.0 + i) * 0.16;
        }
    });

    dropNodes.forEach((dn, i) => {
        dn.visual.rotation.y = t * 1.6 + i;
        dn.group.position.y = 1.05 + Math.sin(t * 2.6 + i) * 0.12;
    });

    if (state.akFireCooldown > 0) state.akFireCooldown = Math.max(0, state.akFireCooldown - dt);
    if (state.panciSwingCooldown > 0) state.panciSwingCooldown = Math.max(0, state.panciSwingCooldown - dt);
    if (state.muzzleFlashTimer > 0) {
        state.muzzleFlashTimer = Math.max(0, state.muzzleFlashTimer - dt);
        if (muzzleFlashGroup) {
            muzzleFlashGroup.visible = state.muzzleFlashTimer > 0;
        }
    }
    if (muzzleFlashLight && muzzleFlashLight.intensity > 0) {
        muzzleFlashLight.intensity = Math.max(0, muzzleFlashLight.intensity - dt * 110);
    }

    // Animate held weapon swing / recoil / idle bob
    if (heldViewGroup) {
        if (state.panciSwingAnimTimer > 0) {
            state.panciSwingAnimTimer = Math.max(0, state.panciSwingAnimTimer - dt);
            const swingPhase = 1.0 - (state.panciSwingAnimTimer / 0.35);
            heldViewGroup.position.set(0.18 - Math.sin(swingPhase * Math.PI) * 0.35, -0.25, -0.72 - Math.sin(swingPhase * Math.PI) * 0.35);
            heldViewGroup.rotation.set(-Math.sin(swingPhase * Math.PI) * 1.2, 0.35, 0.4);
        } else if (state.akRecoilTimer > 0) {
            state.akRecoilTimer = Math.max(0, state.akRecoilTimer - dt);
            const kick = Math.sin((state.akRecoilTimer / 0.11) * Math.PI);
            heldViewGroup.position.set(0.36, -0.32 + kick * 0.025, -0.72 + kick * 0.09);
            heldViewGroup.rotation.set(kick * 0.14, 0, 0);
        } else {
            heldViewGroup.position.set(0.36, -0.32 + Math.sin(t * 2.4) * 0.012, -0.72);
            heldViewGroup.rotation.set(0, 0, 0);
        }
    }

    const distToPlayer = Math.hypot(
        state.monsterPos.x - state.playerPos.x,
        state.monsterPos.z - state.playerPos.z
    );

    let animParams = { walkSpeed: 2.2, walkAmplitude: 0.08, targetScareMorph: 0.0, targetRoarMorph: 0.0 };

    updateCenterCursorRaycast(dt);

    if (state.gameStatus === 'playing') {
        state.survivalTime += dt;
        if (state.repellentShieldTimer > 0) state.repellentShieldTimer = Math.max(0, state.repellentShieldTimer - dt);

        state.mysterySpawnTimer -= dt;
        if (state.mysterySpawnTimer <= 0) {
            spawnRandomMysteryDrop();
            state.mysterySpawnTimer = 12.0 + Math.random() * 3.0;
        }

        updatePlayerLocomotion(dt);
        updateProjectilesAndTracers(dt);
        animParams = updateMonsterAI(dt, t, distToPlayer);

        if (monsterHitboxMesh && state.monsterKoTimer <= 0) {
            monsterHitboxMesh.position.set(state.monsterPos.x, 2.1, state.monsterPos.z);
        }
    }

    if (!renderer.xr.isPresenting) {
        if (state.keysDown.ArrowLeft) state.camYaw += 2.2 * dt;
        if (state.keysDown.ArrowRight) state.camYaw -= 2.2 * dt;
    }

    const isCloseScare = state.gameStatus === 'scare';
    const isMoving = state.isMovingToTarget || state.autoWalk || Math.hypot(state.velocityX, state.velocityZ) > 0.35;
    const moveBob = isMoving ? Math.sin(t * 10.5) * 0.055 : Math.sin(t * 1.8) * 0.012;
    const shakeX = (Math.random() - 0.5) * state.cameraShake;
    const shakeY = (Math.random() - 0.5) * state.cameraShake;
    state.cameraShake = THREE.MathUtils.lerp(state.cameraShake, 0, dt * 7);

    const rigBaseY = renderer.xr.isPresenting ? 0.0 : state.playerPos.y;
    playerRig.position.set(state.playerPos.x + shakeX, rigBaseY + moveBob + shakeY, state.playerPos.z);

    if (!renderer.xr.isPresenting) {
        camera.rotation.order = 'YXZ';
        camera.rotation.y = state.camYaw;
        camera.rotation.x = isCloseScare ? 0.0 : state.camPitch;
    }

    playerRig.updateMatrixWorld(true);
    const camWorldPos = camera.getWorldPosition(new THREE.Vector3());
    const camWorldDir = camera.getWorldDirection(new THREE.Vector3());

    if (isCloseScare) {
        animParams.walkSpeed = 20.0;
        animParams.walkAmplitude = 0.62;
        state.lungeTimer -= dt;
        state.cameraShake = 0.24;

        const scareWave = Math.sin(t * 8.5);
        animParams.targetRoarMorph = scareWave >= -0.2 ? 1.0 : 0.0;
        animParams.targetScareMorph = scareWave < -0.2 ? 1.0 : 0.0;

        const horizDir = new THREE.Vector3(camWorldDir.x, 0, camWorldDir.z);
        if (horizDir.lengthSq() < 0.001) horizDir.set(0, 0, -1);
        horizDir.normalize();

        const scareDist = 2.35;
        const headLocalY = (2.05 + 0.64 + 0.44) * 1.35;
        state.monsterPos.set(
            camWorldPos.x + horizDir.x * scareDist,
            (camWorldPos.y + camWorldDir.y * 1.4 - 0.06 + Math.sin(t * 42) * 0.02) - headLocalY,
            camWorldPos.z + horizDir.z * scareDist
        );
        state.monsterYaw = Math.atan2(-horizDir.x, -horizDir.z);
        state.scareHeadPitch = THREE.MathUtils.clamp(-Math.asin(camWorldDir.y) * 0.6, -0.35, 0.35);

        if (state.lungeTimer <= 0) {
            showGameOverModal();
        }
    }

    if (state.monsterKoTimer <= 0) {
        window.animateChimeraMonster(
            state, dt,
            animParams.walkSpeed,
            animParams.walkAmplitude,
            animParams.targetScareMorph,
            animParams.targetRoarMorph
        );
    }
    updateMonsterHpBar();

    flashlight.position.copy(camWorldPos);
    flashlightTarget.position.copy(camWorldPos).addScaledVector(camWorldDir, 12.0);
    anomalyRimLight.position.set(state.monsterPos.x, 3.8, state.monsterPos.z);

    const proxEl = document.getElementById('proximity-readout');
    if (proxEl) {
        proxEl.textContent = state.monsterKoTimer > 0
            ? `KO (${state.monsterKoTimer.toFixed(1)}s)`
            : `${distToPlayer.toFixed(1)}m`;
    }
    updateSpatialVRHud(distToPlayer);

    if (!renderer.xr.isPresenting && state.stereoEnabled) {
        const w = window.innerWidth;
        const h = window.innerHeight;
        const halfW = Math.floor(w * 0.5);
        camera.aspect = halfW / h;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        stereoCamera.update(camera);

        renderer.setScissorTest(true);
        renderer.setViewport(0, 0, halfW, h);
        renderer.setScissor(0, 0, halfW, h);
        renderer.render(scene, stereoCamera.cameraL);

        renderer.setViewport(halfW, 0, w - halfW, h);
        renderer.setScissor(halfW, 0, w - halfW, h);
        renderer.render(scene, stereoCamera.cameraR);
        renderer.setScissorTest(false);
    } else {
        renderer.render(scene, camera);
    }
}

window.enterFullVR = enterFullVR;
window.exitFullVR = exitFullVR;
window.toggleStereoMode = toggleStereoMode;
window.startGame = startGame;
window.restartGame = restartGame;
window.togglePauseGame = togglePauseGame;
window.goToLobby = goToLobby;

window.addEventListener('DOMContentLoaded', () => {
    initScene();
    renderer.setAnimationLoop(renderFrame);
});
