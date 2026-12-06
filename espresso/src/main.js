import 'aframe';
import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { registerBaristaAFrameComponents } from './aframe-components.js';
import { TexturesPBR } from './TexturesPBR.js';
import { AdaptiveMaterialRegistry, PuddingWobbleSystem } from './FluidAndFoamShaders.js';
import { AudioEngine } from './AudioEngine.js';
import { WorldBuilder } from './WorldBuilder.js';
import { EquipmentManager } from './EquipmentManager.js';
import { IngredientsSystem } from './IngredientsSystem.js';
import { RecipeOrderSystem } from './RecipeOrderSystem.js';
import { SingleReticleController } from './SingleReticleController.js';
import { FloatingHUD3D } from './FloatingHUD3D.js';

function mountBaristaEngine({ sceneEl, scene, renderer, playerRig, camera }) {
const isCoarseOrMobile = window.matchMedia?.('(pointer: coarse)')?.matches || window.innerWidth <= 768;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isCoarseOrMobile ? 1.15 : 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = !isCoarseOrMobile;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.xr.enabled = true;

camera.fov = 58;
camera.near = 0.04;
camera.far = 40;
camera.aspect = window.innerWidth / window.innerHeight;
camera.position.set(0, 1.62, 0);
camera.updateProjectionMatrix();

const stereoCamera = new THREE.StereoCamera();
stereoCamera.eyeSep = 0.064;
let stereoEnabled = false;
let qualityLevel = isCoarseOrMobile ? 'lite' : 'balanced';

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
const stepBeaconEl = sceneEl.querySelector('#barista-step-beacon');

recipes.refreshDisplays(true);

// WebXR VRButton & Adaptive Material Quality hooks
const vrBtn = VRButton.createButton(renderer);
vrBtn.id = 'vr-btn-host';
document.getElementById('utility-bar').appendChild(vrBtn);

const startScreen = document.getElementById('start-screen');
const finishScreen = document.getElementById('finish-screen');
const reticleEl = document.getElementById('reticle');
const navDockEl = document.getElementById('nav-dock');

function setQuality(level) {
  qualityLevel = level;
  const sun = world.sunLight;
  if (level === 'lite') {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0));
    renderer.shadowMap.enabled = false;
    if (sun) sun.castShadow = false;
    matRegistry.setLowPassMode(true);
  } else if (level === 'balanced') {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    if (sun) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    matRegistry.setLowPassMode(true);
  } else {
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2.0));
    renderer.shadowMap.enabled = true;
    if (sun) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
    }
    matRegistry.setLowPassMode(false);
  }
  renderer.setSize(window.innerWidth, window.innerHeight);
  syncUtilityUI();
}

function toggleStereoMode() {
  stereoEnabled = !stereoEnabled;
  document.body.classList.toggle('stereo-active', stereoEnabled);
  if (stereoEnabled) {
    matRegistry.setLowPassMode(true);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.15));
  } else {
    setQuality(qualityLevel);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  }
  syncUtilityUI();
}
reticle.onToggleStereo = toggleStereoMode;
reticle.onCursorModeChange = () => syncUtilityUI();

function beginPlay(mode) {
  audio.unlock();
  if (recipes.mode !== mode) recipes.toggleMode();
  startScreen.classList.add('hidden');
  finishScreen.classList.add('hidden');
  reticleEl.classList.remove('hidden');
  navDockEl?.classList.remove('hidden');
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
      ? 'Klik bar untuk kunci kursor • Gunakan WASD / D-Pad / klik lantai untuk berjalan!'
      : 'All syrups, -86°C chiller, & tools unlocked!',
    'info',
    4.6
  );
}

recipes.onAllCompleted = ({ completed, hygiene }) => {
  if (renderer.xr.isPresenting) return;
  if (document.pointerLockElement) document.exitPointerLock?.();
  reticle.uiModalOpen = true;
  reticleEl.classList.add('hidden');
  navDockEl?.classList.add('hidden');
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
  navDockEl?.classList.remove('hidden');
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
  navDockEl?.classList.add('hidden');
  reticle.onXRSessionStart();
  if (!recipes.orderAccepted) {
    reticle.teleportToHotspot(3, true);
  }
  camera.position.set(0, 0, 0);
});
renderer.xr.addEventListener('sessionend', () => {
  setQuality(qualityLevel);
  if (!reticle.uiModalOpen) navDockEl?.classList.remove('hidden');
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
const btnCursorMode = document.getElementById('btn-cursor-mode');
const btnCursorLock = document.getElementById('btn-cursor-lock');
const btnQuality = document.getElementById('btn-quality');
const btnStereo = document.getElementById('btn-stereo');
const btnStereoModal = document.getElementById('btn-stereo-modal');
const btnMute = document.getElementById('btn-mute');
const btnBottomHud = document.getElementById('btn-bottom-hud');
const btnGuideArrow = document.getElementById('btn-guide-arrow');

const syncUtilityUI = () => {
  btnMode.textContent = recipes.mode === 'showcase' ? 'Showcase' : 'Sandbox';
  btnDwell?.classList.toggle('active', reticle.gazeDwellEnabled);
  const lblDwell = document.getElementById('lbl-dwell');
  if (lblDwell) lblDwell.textContent = reticle.gazeDwellEnabled ? 'ON' : 'OFF';

  const isFps = reticle.cursorMode === 'fps';
  btnCursorMode?.classList.toggle('active', isFps);
  const lblCursor = document.getElementById('lbl-cursor-mode');
  if (lblCursor) lblCursor.textContent = isFps ? 'CENTER FPS' : 'FREE AIM';
  if (btnCursorLock) {
    btnCursorLock.classList.toggle('active', isFps);
    btnCursorLock.textContent = isFps ? (reticle.pointerLocked ? 'Cursor: LOCKED' : 'Cursor: Center FPS') : 'Cursor: Free Aim';
  }

  btnQuality?.classList.toggle('active', qualityLevel !== 'balanced');
  const lblQuality = document.getElementById('lbl-quality');
  if (lblQuality) lblQuality.textContent = qualityLevel.toUpperCase();

  btnStereoModal?.classList.toggle('active', stereoEnabled);
  if (btnStereo) btnStereo.textContent = `Stereo: ${stereoEnabled ? 'ON' : 'OFF'}`;
  const lblStereo = document.getElementById('lbl-stereo');
  if (lblStereo) lblStereo.textContent = stereoEnabled ? 'ON' : 'OFF';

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

  document.querySelectorAll('#nav-dock [data-jump-hs]').forEach((b) => {
    b.classList.toggle('active', Number(b.dataset.jumpHs) === reticle.activeHotspot);
  });
};

const openSettings = () => {
  if (document.pointerLockElement) document.exitPointerLock?.();
  reticle.uiModalOpen = true;
  reticleEl.classList.add('hidden');
  navDockEl?.classList.add('hidden');
  syncUtilityUI();
  settingsScreen?.classList.remove('hidden');
};

const closeSettings = () => {
  settingsScreen?.classList.add('hidden');
  reticleEl.classList.remove('hidden');
  navDockEl?.classList.remove('hidden');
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
btnCursorMode?.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  reticle.toggleCursorMode();
  syncUtilityUI();
});
btnCursorLock?.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  reticle.toggleCursorMode();
  syncUtilityUI();
});
btnQuality?.addEventListener('click', (e) => {
  e.stopPropagation();
  const order = ['lite', 'balanced', 'ultra'];
  const next = order[(order.indexOf(qualityLevel) + 1) % order.length];
  setQuality(next);
  floatingHud.notify('Graphics Quality', `Mode ${next.toUpperCase()} aktif`, 'info', 2.0);
});
btnStereo?.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  toggleStereoMode();
});
btnStereoModal?.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  toggleStereoMode();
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
    if (!settingsScreen?.classList.contains('hidden')) closeSettings();
    if (!Number.isNaN(idx)) {
      reticle.teleportToHotspot(idx);
      syncUtilityUI();
    }
  });
});

// Virtual D-Pad / Look & Action buttons for pure mouse/touch play
document.querySelectorAll('[data-hold-key]').forEach((btn) => {
  const code = btn.dataset.holdKey;
  const startHold = (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio.unlock();
    reticle.keys.add(code);
    btn.classList.add('active');
  };
  const endHold = (e) => {
    e?.stopPropagation?.();
    reticle.keys.delete(code);
    btn.classList.remove('active');
  };
  btn.addEventListener('pointerdown', startHold);
  btn.addEventListener('pointerup', endHold);
  btn.addEventListener('pointerleave', endHold);
  btn.addEventListener('pointercancel', endHold);
});
const dockActBtn = document.getElementById('dock-act');
if (dockActBtn) {
  dockActBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    audio.unlock();
    reticle._onTriggerDown();
  });
  const endAct = (e) => {
    e.stopPropagation();
    reticle._onTriggerUp();
  };
  dockActBtn.addEventListener('pointerup', endAct);
  dockActBtn.addEventListener('pointercancel', endAct);
}
document.getElementById('dock-return')?.addEventListener('click', (e) => {
  e.stopPropagation();
  audio.unlock();
  if (reticle.held?.isTool) {
    reticle._returnHeldToolHome();
    audio.playPlace('metal');
    floatingHud.notify('Tool Returned', 'Returned tool to Home Socket', 'info', 1.8);
  }
});

setQuality(qualityLevel);
syncUtilityUI();

window.addEventListener('resize', () => {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = stereoEnabled ? (w * 0.5) / h : w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
});

let slowFrames = 0;

function tick(dt, time) {
  if (!renderer.xr.isPresenting && qualityLevel === 'balanced') {
    if (dt > 0.04) slowFrames++;
    else slowFrames = Math.max(0, slowFrames - 1);
    if (slowFrames > 55) setQuality('lite');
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
    floatingHud.setGuidance(guide?.pos ?? null, guide?.text ?? '', guide);
    stepBeaconEl?.components?.['barista-step-beacon']?.syncGuidance(guide);
  } else {
    floatingHud.setGuidance(null, '', null);
    stepBeaconEl?.components?.['barista-step-beacon']?.syncGuidance(null);
  }
  floatingHud.update(dt, renderer.xr.isPresenting);
}

function renderStereoIfActive(origRender) {
  if (!(stereoEnabled && !renderer.xr.isPresenting)) return false;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const halfW = Math.floor(w * 0.5);
  camera.aspect = halfW / h;
  camera.updateProjectionMatrix();
  scene.updateMatrixWorld();
  stereoCamera.update(camera);

  renderer.setScissorTest(true);
  renderer.setViewport(0, 0, halfW, h);
  renderer.setScissor(0, 0, halfW, h);
  origRender(scene, stereoCamera.cameraL);

  renderer.setViewport(halfW, 0, w - halfW, h);
  renderer.setScissor(halfW, 0, w - halfW, h);
  origRender(scene, stereoCamera.cameraR);
  renderer.setScissorTest(false);
  return true;
}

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
      aframeActive: !!sceneEl?.hasLoaded,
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
      guideStep: g?.step ?? null,
      guideTotalSteps: g?.totalSteps ?? null,
      guideStepBadge: g?.stepBadge ?? null,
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
  openCryoDrawer: (open = true) => {
    world.animatedParts.cryoDrawer.open = !!open;
    return world.animatedParts.cryoDrawer.open;
  },
};

window.__bootDone?.();

return {
  sceneEl,
  scene,
  renderer,
  camera,
  world,
  equip,
  ingredients,
  recipes,
  reticle,
  audio,
  floatingHud,
  tick,
  renderStereoIfActive,
};
}

registerBaristaAFrameComponents({ onMountEngine: mountBaristaEngine });
const baristaSceneEl = document.getElementById('barista-scene');
if (baristaSceneEl && !baristaSceneEl.hasAttribute('barista-engine')) {
  baristaSceneEl.setAttribute('barista-engine', '');
}
