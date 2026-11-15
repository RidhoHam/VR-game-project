import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { TexturesPBR } from './TexturesPBR.js';
import { AdaptiveMaterialRegistry, PuddingWobbleSystem } from './FluidAndFoamShaders.js';
import { AudioEngine } from './AudioEngine.js';
import { WorldBuilder } from './WorldBuilder.js';
import { EquipmentManager } from './EquipmentManager.js';
import { IngredientsSystem } from './IngredientsSystem.js';
import { RecipeOrderSystem } from './RecipeOrderSystem.js';
import { SingleReticleController } from './SingleReticleController.js';
import { FloatingHUD3D } from './FloatingHUD3D.js';

const container = document.getElementById('app');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.xr.enabled = true;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const playerRig = new THREE.Group();
scene.add(playerRig);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.04, 40);
camera.position.set(0, 1.62, 0);
playerRig.add(camera);

const textures = new TexturesPBR();
const matRegistry = new AdaptiveMaterialRegistry();
const puddingSys = new PuddingWobbleSystem();
const audio = new AudioEngine();
const floatingHud = new FloatingHUD3D(scene, camera);
const world = new WorldBuilder(scene, renderer, textures, matRegistry);
const equip = new EquipmentManager(world, textures, matRegistry);
const ingredients = new IngredientsSystem(world, equip, textures, matRegistry, puddingSys);
const recipes = new RecipeOrderSystem(world, ingredients, audio, floatingHud);
const reticle = new SingleReticleController(camera, playerRig, renderer, world, equip, ingredients, recipes, audio, puddingSys, floatingHud);

recipes.refreshDisplays(true);

// WebXR VRButton & Adaptive Material Quality hooks
const vrBtn = VRButton.createButton(renderer);
vrBtn.id = 'vr-btn-host';
document.getElementById('utility-bar').appendChild(vrBtn);

const startScreen = document.getElementById('start-screen');
const finishScreen = document.getElementById('finish-screen');
const reticleEl = document.getElementById('reticle');

function beginPlay(mode) {
  audio.unlock();
  if (recipes.mode !== mode) recipes.toggleMode();
  startScreen.classList.add('hidden');
  finishScreen.classList.add('hidden');
  reticleEl.classList.remove('hidden');
  reticle.uiModalOpen = false;
  if (!recipes.orderAccepted) {
    reticle.teleportToHotspot(3, true);
    reticle.yaw = -0.36;
    reticle.pitch = -0.32;
  }
  floatingHud.pulseGuidance(4.5);
  syncUtilityUI();
  floatingHud.notify(
    mode === 'showcase' ? 'Shift Kasir & Barista Dimulai' : 'Free-Play Sandbox Ready',
    mode === 'showcase'
      ? 'Lihat Tablet POS di kasir & tap untuk terima pesanan #01!'
      : 'All syrups, -86°C chiller, & tools unlocked!',
    'info',
    4.2
  );
}

recipes.onAllCompleted = ({ completed, hygiene }) => {
  if (renderer.xr.isPresenting) return;
  if (document.pointerLockElement) document.exitPointerLock?.();
  reticle.uiModalOpen = true;
  reticleEl.classList.add('hidden');
  const txt = document.getElementById('finish-summary-text');
  if (txt) {
    txt.textContent = `Completed ${completed}/5 Signature 2026 Drinks with +${hygiene} Hygiene & Craft bonus. Ring the Brass Bell to orbit your Oak Serving Tray or switch to Free-Play Sandbox!`;
  }
  finishScreen.classList.remove('hidden');
};

document.getElementById('start-showcase')?.addEventListener('click', () => beginPlay('showcase'));
document.getElementById('start-sandbox')?.addEventListener('click', () => beginPlay('sandbox'));

document.getElementById('finish-orbit')?.addEventListener('click', () => {
  finishScreen.classList.add('hidden');
  reticleEl.classList.remove('hidden');
  reticle.uiModalOpen = false;
  reticle.enterOrbit();
});
document.getElementById('finish-sandbox')?.addEventListener('click', () => {
  beginPlay('sandbox');
});
document.getElementById('finish-restart')?.addEventListener('click', () => {
  recipes.clearTray();
  beginPlay('showcase');
});

renderer.xr.addEventListener('sessionstart', () => {
  matRegistry.setLowPassMode(true);
  startScreen.classList.add('hidden');
  finishScreen.classList.add('hidden');
  settingsScreen?.classList.add('hidden');
  reticle.onXRSessionStart();
  if (!recipes.orderAccepted) {
    reticle.teleportToHotspot(3, true);
  }
  camera.position.set(0, 0, 0);
});
renderer.xr.addEventListener('sessionend', () => {
  matRegistry.setLowPassMode(false);
  reticle.onXRSessionEnd();
  camera.position.set(0, 1.62, 0);
});

// Minimal Utility Bar & Settings Modal Bindings
const ticketPanel = document.getElementById('ticket-panel');
const ticketToggle = document.getElementById('ticket-toggle');
ticketToggle?.addEventListener('click', (e) => {
  e.stopPropagation();
  const collapsed = ticketPanel?.classList.toggle('collapsed');
  if (ticketToggle) ticketToggle.textContent = collapsed ? '+' : '−';
});

const settingsScreen = document.getElementById('settings-screen');
const bottomHud = document.getElementById('bottom-hud');
const btnSettings = document.getElementById('btn-settings');
const btnMode = document.getElementById('btn-mode');
const btnDwell = document.getElementById('btn-dwell');
const btnMute = document.getElementById('btn-mute');
const btnBottomHud = document.getElementById('btn-bottom-hud');
const btnGuideArrow = document.getElementById('btn-guide-arrow');

const syncUtilityUI = () => {
  btnMode.textContent = recipes.mode === 'showcase' ? 'Showcase' : 'Sandbox';
  btnDwell?.classList.toggle('active', reticle.gazeDwellEnabled);
  const lblDwell = document.getElementById('lbl-dwell');
  if (lblDwell) lblDwell.textContent = reticle.gazeDwellEnabled ? 'ON' : 'OFF';

  btnMute?.classList.toggle('active', !audio.muted);
  const lblMute = document.getElementById('lbl-mute');
  if (lblMute) lblMute.textContent = audio.muted ? 'MUTED' : 'ON';

  const hudShown = !bottomHud?.classList.contains('hidden');
  btnBottomHud?.classList.toggle('active', hudShown);
  const lblHud = document.getElementById('lbl-bottom-hud');
  if (lblHud) lblHud.textContent = hudShown ? 'SHOWN' : 'HIDDEN';

  btnGuideArrow?.classList.toggle('active', floatingHud.guidanceEnabled);
  const lblArrow = document.getElementById('lbl-guide-arrow');
  if (lblArrow) lblArrow.textContent = floatingHud.guidanceEnabled ? 'ON' : 'OFF';
};

const openSettings = () => {
  if (document.pointerLockElement) document.exitPointerLock?.();
  reticle.uiModalOpen = true;
  reticleEl.classList.add('hidden');
  syncUtilityUI();
  settingsScreen?.classList.remove('hidden');
};

const closeSettings = () => {
  settingsScreen?.classList.add('hidden');
  reticleEl.classList.remove('hidden');
  reticle.uiModalOpen = false;
  syncUtilityUI();
};

btnSettings?.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  openSettings();
});
document.getElementById('settings-close')?.addEventListener('click', (e) => {
  e.stopPropagation();
  closeSettings();
});
document.getElementById('settings-restart')?.addEventListener('click', (e) => {
  e.stopPropagation();
  recipes.clearTray();
  closeSettings();
});

btnMode?.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  recipes.toggleMode();
  syncUtilityUI();
});
btnDwell?.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  reticle.gazeDwellEnabled = !reticle.gazeDwellEnabled;
  syncUtilityUI();
});
btnMute?.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  audio.setMuted(!audio.muted);
  syncUtilityUI();
});
btnBottomHud?.addEventListener('click', (e) => {
  e.stopPropagation();
  bottomHud?.classList.toggle('hidden');
  syncUtilityUI();
});
btnGuideArrow?.addEventListener('click', (e) => {
  e.stopPropagation();
  floatingHud.guidanceEnabled = !floatingHud.guidanceEnabled;
  if (floatingHud.guidanceEnabled) floatingHud.pulseGuidance(4.2);
  syncUtilityUI();
});
document.querySelectorAll('[data-jump-hs]').forEach((btn) => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const idx = Number(btn.dataset.jumpHs);
    closeSettings();
    if (!Number.isNaN(idx)) reticle.teleportToHotspot(idx);
  });
});
syncUtilityUI();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let slowFrames = 0;

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  if (!renderer.xr.isPresenting && !matRegistry.isLowPassMode) {
    if (dt > 0.036) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames > 45) matRegistry.setLowPassMode(true);
  }

  reticle.update(dt, time);
  world.update(time, reticle.activeHotspot);

  const activePitcher = equip.machine.steamSocket.occupant || (reticle.held?.kind === 'pitcher' ? reticle.held : null);
  equip.update(dt, time, {
    isGrinding: reticle.isHolding && reticle.activeHoldAction === 'grind',
    isSteaming: reticle.isHolding && reticle.activeHoldAction === 'steam',
    isFrothing: reticle.isHolding && reticle.activeHoldAction === 'froth',
    activePitcher,
  });

  ingredients.update(
    dt,
    time,
    reticle.isHolding && reticle.activeHoldAction === 'grind',
    equip.grinder.chutePos
  );
  puddingSys.update(dt, time);

  if (!reticle.uiModalOpen && !reticle.orbitActive) {
    const guide = recipes.computeGuidanceTarget(equip, reticle.held);
    floatingHud.setGuidance(guide?.pos ?? null, guide?.text ?? '');
  } else {
    floatingHud.setGuidance(null, '');
  }
  floatingHud.update(dt, renderer.xr.isPresenting);

  renderer.render(scene, camera);
});

window.__baristaDebug = {
  getState: () => {
    const g = recipes.computeGuidanceTarget(equip, reticle.held);
    let screen = null;
    if (g?.pos) {
      const p = g.pos.clone().project(camera);
      screen = {
        x: Math.round((p.x * 0.5 + 0.5) * window.innerWidth),
        y: Math.round((-p.y * 0.5 + 0.5) * window.innerHeight),
        inView: p.z < 1 && Math.abs(p.x) <= 0.92 && Math.abs(p.y) <= 0.92,
        worldPos: { x: g.pos.x, y: g.pos.y, z: g.pos.z },
      };
    }
    return {
      orderAccepted: recipes.orderAccepted,
      ticketIndex: recipes.ticketIndex,
      ticketName: recipes.activeTicket?.name,
      completed: recipes.completedTicketIds.size,
      held: reticle.held?.id || null,
      isHolding: reticle.isHolding,
      holdAction: reticle.activeHoldAction,
      brewing0: equip.machine.groups[0].brewing,
      yield0: equip.machine.groups[0].yieldGrams,
      hotspot: reticle.activeHotspot,
      yaw: reticle.yaw,
      pitch: reticle.pitch,
      guideText: g?.text || null,
      guideScreen: screen,
    };
  },
  aimCameraAtGuide: () => {
    const g = recipes.computeGuidanceTarget(equip, reticle.held);
    if (!g?.pos) return null;
    const camPos = new THREE.Vector3();
    camera.getWorldPosition(camPos);
    const dx = g.pos.x - camPos.x;
    const dy = g.pos.y - camPos.y;
    const dz = g.pos.z - camPos.z;
    reticle.yaw = Math.atan2(-dx, -dz);
    reticle.pitch = Math.max(-1.2, Math.min(1.0, Math.atan2(dy, Math.hypot(dx, dz))));
    return true;
  },
  findBestAimXY: () => {
    const g = recipes.computeGuidanceTarget(equip, reticle.held);
    if (!g?.pos) return null;
    const rc = new THREE.Raycaster();
    rc.far = 4.6;
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Sample small offsets around guidance pos to find an actual hit on world.interactives
    const guideText = (g.text || '').toUpperCase();
    const wantActionHit = guideText.includes('BREW') || guideText.includes('GRIND') || guideText.includes('STEAM');
    const wantSocketHit = !!reticle.held && (guideText.includes('LOCK') || guideText.includes('PLACE') || guideText.includes('SERVE'));
    const offsets = wantActionHit
      ? [-0.06, -0.045, -0.075, -0.03, 0]
      : wantSocketHit
        ? [-0.035, 0, -0.055, 0.025, -0.075]
        : [0, -0.045, -0.065, -0.085, -0.12, 0.03];
    for (const oy of offsets) {
      const wp = g.pos.clone();
      wp.y += oy;
      const p = wp.project(camera);
      if (p.z >= 1 || Math.abs(p.x) > 0.94 || Math.abs(p.y) > 0.94) continue;
      rc.setFromCamera(new THREE.Vector2(p.x, p.y), camera);
      const hits = rc.intersectObjects(world.interactives, true);
      for (const hit of hits) {
        let obj = hit.object;
        while (obj && !obj.userData?.interactive) obj = obj.parent;
        if (!obj) continue;
        const d = obj.userData.interactive;
        if (reticle.held && (d.entity === reticle.held || d.tool === reticle.held)) continue;
        if (wantActionHit && d.entity) continue;
        if (wantSocketHit && d.kind !== 'work_socket') continue;
        if (d.kind === 'work_socket' && (!reticle.held || d.socket.occupant || !d.socket.accepts.includes(reticle.held.kind))) continue;
        if (d.kind === 'foam_surface' && (!reticle.held || (reticle.held.id !== 'etch_pen' && reticle.held.id !== 'cocoa_shaker'))) continue;
        return {
          x: Math.round((p.x * 0.5 + 0.5) * w),
          y: Math.round((-p.y * 0.5 + 0.5) * h),
          kind: d.kind,
          label: d.label || g.text,
          distance: hit.distance,
        };
      }
    }
    return null;
  },
  listInteractives: () => {
    const wp = new THREE.Vector3();
    return world.interactives.map((mesh, idx) => {
      const d = mesh.userData.interactive;
      mesh.getWorldPosition(wp);
      return {
        idx,
        kind: d.kind,
        label: d.label,
        toolId: d.toolId || null,
        entityId: d.entity?.id || null,
        socketId: d.socket?.id || null,
        beanId: d.beanId || null,
        groupIndex: d.groupIndex ?? null,
        x: +wp.x.toFixed(3),
        y: +wp.y.toFixed(3),
        z: +wp.z.toFixed(3),
      };
    });
  },
  aimAt: (match) => {
    const wp = new THREE.Vector3();
    for (const mesh of world.interactives) {
      const d = mesh.userData.interactive;
      const ok =
        (!match.kind || d.kind === match.kind) &&
        (!match.toolId || d.toolId === match.toolId) &&
        (!match.entityId || d.entity?.id === match.entityId) &&
        (!match.socketId || d.socket?.id === match.socketId) &&
        (!match.beanId || d.beanId === match.beanId) &&
        (match.groupIndex === undefined || d.groupIndex === match.groupIndex) &&
        (!match.labelIncludes || (d.label || '').toLowerCase().includes(match.labelIncludes.toLowerCase()));
      if (!ok) continue;
      mesh.getWorldPosition(wp);
      const camPos = new THREE.Vector3();
      camera.getWorldPosition(camPos);
      const dx = wp.x - camPos.x;
      const dy = wp.y - camPos.y;
      const dz = wp.z - camPos.z;
      reticle.yaw = Math.atan2(-dx, -dz);
      reticle.pitch = Math.max(-1.2, Math.min(1.0, Math.atan2(dy, Math.hypot(dx, dz))));
      camera.rotation.order = 'YXZ';
      camera.rotation.y = reticle.yaw;
      camera.rotation.x = reticle.pitch;
      camera.updateMatrixWorld(true);
      const p = wp.clone().project(camera);
      const sx = Math.round((p.x * 0.5 + 0.5) * window.innerWidth);
      const sy = Math.round((-p.y * 0.5 + 0.5) * window.innerHeight);
      return { x: sx, y: sy, world: { x: wp.x, y: wp.y, z: wp.z }, d: d.label };
    }
    return null;
  },
  inspectVessel: (id) => {
    const v = ingredients.vessels.find((x) => x.id === id) || ingredients.vessels[0];
    return v ? { id: v.id, socket: v.currentSocket?.id || null, ...v.contents, toppings: [...v.contents.toppings] } : null;
  },
};

window.__bootDone?.();
