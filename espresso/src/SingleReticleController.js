import * as THREE from 'three';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { STATION_HOTSPOTS } from './WorldBuilder.js';

export class SingleReticleController {
  constructor(camera, playerRig, renderer, world, equip, ingredients, recipes, audio, puddingSys, floatingHud = null) {
    this.camera = camera;
    this.rig = playerRig;
    this.renderer = renderer;
    this.world = world;
    this.scene = world.scene;
    this.equip = equip;
    this.ingredients = ingredients;
    this.recipes = recipes;
    this.audio = audio;
    this.puddingSys = puddingSys;
    this.hud = floatingHud;

    this.raycaster = new THREE.Raycaster();
    this.raycaster.far = 4.6;
    this.centerNDC = new THREE.Vector2(0, 0);

    // Camera look, walking & keyboard state
    this.yaw = 0.0;
    this.pitch = -0.22;
    this.activeHotspot = 0;
    this.teleportAnim = null;
    this.walkTargetPos = null;
    this.autoWalk = false;
    this.cursorMode = 'fps'; // 'fps' (Center Cursor Lock like LabirinMimir) | 'free'
    this.keys = new Set();
    this.uiModalOpen = true;
    this.notifiedFlags = new Set();

    // Input state
    this.pointerDown = false;
    this.downTime = 0;
    this.isHolding = false;
    this.dragDist = 0;
    this.lastTouch = null;
    this.lastMouse = null;
    this.pointerLocked = false;

    // Smart Point-to-Act / Gaze-Dwell (0.45s default so aiming alone drives the whole flow)
    this.gazeDwellEnabled = true;
    this.dwellDelay = 0.45;
    this.dwellTargetKey = null;
    this.dwellCompletedKey = null;
    this.justPlacedEntityId = null;
    this.dwellTimer = 0;
    this.autoHoldLocked = false;
    this.autoHoldTargetKey = null;
    this.cursorNDC = new THREE.Vector2(0, 0);
    this.cursorActive = false;
    this.dragButton = -1;

    // POV Socket (Single Right-Hand Anchor)
    this.povSocket = new THREE.Group();
    this.povSocket.position.set(0.19, -0.15, -0.34);
    this.camera.add(this.povSocket);
    this.held = null;

    // Cup-Focus Soft Lock (Etching)
    this.softLockActive = false;
    this.softLockBaseFov = 58;

    // Bell Orbit Showcase
    this.orbitActive = false;
    this.orbitAngle = 0;

    // Active continuous states
    this.activeHoldAction = null;
    this.activeHover = null;
    this.holdTarget = null;
    this.pourTilt = 0;
    this.pickupAnim = null;
    this.handLagX = 0;
    this.handLagY = 0;
    this.prevYaw = this.yaw;
    this.prevPitch = this.pitch;
    this.etchModes = ['pull', 'espresso', 'cream'];
    this.etchModeIdx = 0;

    // DOM HUD Refs
    this.reticleEl = document.getElementById('reticle');
    this.reticleRingEl = document.getElementById('reticle-arc');
    this.reticlePillEl = document.getElementById('reticle-pill');
    this.reticleLabelEl = document.getElementById('reticle-label');
    this.reticleMetaEl = document.getElementById('reticle-meta');
    this.reticleBarEl = document.getElementById('reticle-bar');
    this.reticleBarFillEl = document.getElementById('reticle-bar-fill');
    this.keyActionTextEl = document.getElementById('key-action-text');
    this.telemetryPillEl = document.getElementById('telemetry-pill');
    this.slotHandEl = document.getElementById('slot-hand');
    this.slotHotspotEls = Array.from(document.querySelectorAll('#slot-strip .slot-box[data-hs]'));
    this.slotHotspotEls.forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = Number(el.dataset.hs);
        if (!Number.isNaN(idx)) this.teleportToHotspot(idx);
      });
    });

    // 3D VR Reticle & Full WebXR Motion Controllers + Wrist Ticket + Haptics
    this.vrControllers = [];
    this.vrLaserDots = [];
    this.vrLaserLines = [];
    this.vrControllersConnected = false;
    this.vrActiveCtrlIndex = 1; // Default right hand
    this.vrSnapReady = true;
    this.vrPrevBtns = new Map();
    this._buildVRReticle();
    this._buildVRControllers();
    this._bindEvents();
    this.teleportToHotspot(0, true);
  }

  _buildVRReticle() {
    const grp = new THREE.Group();
    grp.position.set(0, 0, -0.85);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.008, 0.011, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthTest: false })
    );
    const dot = new THREE.Mesh(
      new THREE.CircleGeometry(0.0025, 16),
      new THREE.MeshBasicMaterial({ color: 0xf4c87a, transparent: true, opacity: 0.95, depthTest: false })
    );
    grp.add(ring, dot);
    grp.renderOrder = 999;
    grp.visible = false;
    this.camera.add(grp);
    this.vrReticle = grp;
    this.vrRingMat = ring.material;
  }

  _buildVRControllers() {
    const modelFactory = new XRControllerModelFactory();
    const beamGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, -2.5),
    ]);

    for (let i = 0; i < 2; i++) {
      const ctrl = this.renderer.xr.getController(i);
      const grip = this.renderer.xr.getControllerGrip(i);
      grip.add(modelFactory.createControllerModel(grip));

      // Ergonomic barista wrist ring + laser pointer
      const beamMat = new THREE.LineBasicMaterial({ color: 0x73f0ff, transparent: true, opacity: 0.72 });
      const beam = new THREE.Line(beamGeo, beamMat);
      beam.visible = false;
      ctrl.add(beam);

      const dot = new THREE.Mesh(
        new THREE.SphereGeometry(0.011, 12, 10),
        new THREE.MeshBasicMaterial({ color: 0xffd87a, transparent: true, opacity: 0.92 })
      );
      dot.visible = false;
      this.scene.add(dot);

      ctrl.addEventListener('connected', (e) => {
        ctrl.userData.inputSource = e.data;
        ctrl.userData.handedness = e.data.handedness;
        this.vrControllersConnected = true;
        if (e.data.handedness === 'right') this.vrActiveCtrlIndex = i;
        if (e.data.handedness === 'left' && this.vrWristTicket) {
          ctrl.add(this.vrWristTicket);
          this.vrWristTicket.visible = true;
        }
        if (e.data.handedness === 'right' && this.vrHandSocket) {
          ctrl.add(this.vrHandSocket);
          if (this.held) this.vrHandSocket.add(this.held.mesh);
        }
      });

      ctrl.addEventListener('disconnected', () => {
        beam.visible = false;
        dot.visible = false;
        const anyConn = this.vrControllers.some((c) => !!c.userData.inputSource && c !== ctrl);
        ctrl.userData.inputSource = null;
        this.vrControllersConnected = anyConn;
        if (!anyConn && this.held) {
          this.povSocket.add(this.held.mesh);
          this.held.mesh.position.set(0, 0, 0);
          this.held.mesh.rotation.set(0, 0, 0);
        }
      });

      this.rig.add(ctrl);
      this.rig.add(grip);
      this.vrControllers.push(ctrl);
      this.vrLaserLines.push(beam);
      this.vrLaserDots.push(dot);
    }

    // Physical Right-Hand Socket inside VR controller (for natural pouring, etching, scooping)
    this.vrHandSocket = new THREE.Group();
    this.vrHandSocket.position.set(0, -0.02, -0.055);
    this.vrControllers[1]?.add(this.vrHandSocket);

    // Left-Wrist Floating Thermal Order Ticket for in-VR reading anywhere behind bar
    const ticketTex = this.world.animatedParts?.ticketCard?.tex;
    if (ticketTex) {
      const wristCard = new THREE.Mesh(
        new THREE.PlaneGeometry(0.14, 0.175),
        new THREE.MeshBasicMaterial({ map: ticketTex, side: THREE.DoubleSide })
      );
      wristCard.position.set(0.06, 0.055, -0.04);
      wristCard.rotation.set(-0.55, 0.35, -0.18);
      wristCard.visible = false;
      this.vrControllers[0]?.add(wristCard);
      this.vrWristTicket = wristCard;
    }
  }

  onXRSessionStart() {
    this.uiModalOpen = false;
    this.vrPrevBtns.clear();
    if (this.vrWristTicket) this.vrWristTicket.visible = this.vrControllersConnected;
    if (this.held && this.vrControllersConnected && this.vrHandSocket) {
      this.vrHandSocket.add(this.held.mesh);
      this.held.mesh.position.set(0, 0, 0);
      this.held.mesh.rotation.set(0, 0, 0);
    }
  }

  onXRSessionEnd() {
    this.rig.rotation.set(0, 0, 0);
    this.vrPrevBtns.clear();
    for (const l of this.vrLaserLines) l.visible = false;
    for (const d of this.vrLaserDots) d.visible = false;
    if (this.vrWristTicket) this.vrWristTicket.visible = false;
    if (this.held) {
      this.povSocket.add(this.held.mesh);
      this.held.mesh.position.set(0, 0, 0);
      this.held.mesh.rotation.set(0, 0, 0);
    }
  }

  _pulseHaptic(intensity = 0.35, durationMs = 28, ctrlIdx = this.vrActiveCtrlIndex) {
    if (!this.renderer.xr.isPresenting) return;
    const src = this.vrControllers[ctrlIdx]?.userData?.inputSource;
    const act = src?.gamepad?.hapticActuators?.[0];
    if (act?.pulse) {
      try { act.pulse(Math.min(1, Math.max(0, intensity)), durationMs); } catch {}
    }
  }

  _pollWebXRInput(dt) {
    const session = this.renderer.xr.getSession?.();
    if (!session) return;

    for (const src of session.inputSources) {
      const gp = src.gamepad;
      if (!gp) continue;
      const handed = src.handedness || 'right';

      // 1. Left Thumbstick -> Smooth Barista Walking relative to HMD facing direction
      if (handed === 'left' && gp.axes.length >= 2) {
        const ax = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0];
        const ay = gp.axes.length >= 4 ? gp.axes[3] : gp.axes[1];
        if (Math.abs(ax) > 0.16 || Math.abs(ay) > 0.16) {
          const camFwd = new THREE.Vector3();
          this.camera.getWorldDirection(camFwd);
          camFwd.y = 0;
          if (camFwd.lengthSq() > 1e-4) camFwd.normalize();
          const camRight = new THREE.Vector3(-camFwd.z, 0, camFwd.x);
          const speed = 1.65;
          const stepX = (camRight.x * ax - camFwd.x * ay) * speed * dt;
          const stepZ = (camRight.z * ax - camFwd.z * ay) * speed * dt;
          this.rig.position.x = Math.max(-2.95, Math.min(3.15, this.rig.position.x + stepX));
          this.rig.position.z = Math.max(0.62, Math.min(1.52, this.rig.position.z + stepZ));
        }
      }

      // 2. Right Thumbstick X -> Comfort ±30° Snap Turn
      if (handed === 'right' && gp.axes.length >= 2) {
        const rx = gp.axes.length >= 4 ? gp.axes[2] : gp.axes[0];
        if (this.vrSnapReady && Math.abs(rx) > 0.65) {
          this.rig.rotation.y += rx > 0 ? -Math.PI / 6 : Math.PI / 6;
          this.vrSnapReady = false;
          this._pulseHaptic(0.22, 18);
        } else if (Math.abs(rx) < 0.30) {
          this.vrSnapReady = true;
        }
      }

      // 3. Edge-Triggered Controller Buttons (A/X station jump, B/Y arrow pulse / etch mode)
      const prev = this.vrPrevBtns.get(handed) || { b4: false, b5: false };
      const b4 = !!gp.buttons[4]?.pressed;
      const b5 = !!gp.buttons[5]?.pressed;
      if (b4 && !prev.b4) {
        const nextHs = (this.activeHotspot + 1) % STATION_HOTSPOTS.length;
        this.teleportToHotspot(nextHs);
        this._pulseHaptic(0.3, 24);
      }
      if (b5 && !prev.b5) {
        if (this.held?.id === 'etch_pen') {
          this._cycleEtchMode();
        } else {
          this.hud?.pulseGuidance(4.2);
        }
        this._pulseHaptic(0.25, 20);
      }
      this.vrPrevBtns.set(handed, { b4, b5 });
    }
  }

  toggleCursorMode(mode = null) {
    this.cursorMode = mode || (this.cursorMode === 'fps' ? 'free' : 'fps');
    if (this.cursorMode === 'free') {
      if (document.pointerLockElement) document.exitPointerLock?.();
      document.body.classList.add('cursor-free');
    } else {
      document.body.classList.remove('cursor-free');
      this.cursorActive = false;
      if (this.reticleEl) {
        this.reticleEl.style.left = '50%';
        this.reticleEl.style.top = '50%';
      }
      this.requestSafePointerLock();
    }
    this.onCursorModeChange?.();
    this.hud?.notify(
      this.cursorMode === 'fps' ? 'Center Cursor (FPS Lock)' : 'Free Cursor Mode',
      this.cursorMode === 'fps' ? 'Klik bar untuk kunci kursor & putar pandangan; Esc lepas' : 'Gerakkan kursor bebas; klik kanan tahan untuk menoleh',
      'info',
      3.0
    );
  }

  requestSafePointerLock() {
    if (this.uiModalOpen || this.orbitActive || this.renderer.xr.isPresenting || this.cursorMode !== 'fps') return;
    const dom = this.renderer.domElement;
    if (!dom?.requestPointerLock || document.pointerLockElement === dom) return;
    try {
      const p = dom.requestPointerLock();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
  }

  _bindEvents() {
    const dom = this.renderer.domElement;

    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === dom;
      document.body.classList.toggle('cursor-locked', this.pointerLocked);
      if (this.pointerLocked && this.reticleEl) {
        this.cursorActive = false;
        this.reticleEl.style.left = '50%';
        this.reticleEl.style.top = '50%';
      }
      this.onCursorModeChange?.();
    });

    dom.addEventListener('contextmenu', (e) => e.preventDefault());

    dom.addEventListener('mousedown', (e) => {
      if ((e.button !== 0 && e.button !== 2) || this.uiModalOpen) return;
      this.audio.unlock();
      if (this.cursorMode === 'fps' && !this.pointerLocked && e.button === 0) {
        this.requestSafePointerLock();
        // If empty air or holding a tool, don't drop tool on initial pointer-lock click
        const probe = this._raycastInteractive();
        if (!probe && this.held?.isTool) return;
      }
      this.lastMouse = { x: e.clientX, y: e.clientY };
      this.dragButton = e.button;
      if (e.button === 2) {
        this.pointerDown = true;
        this.dragDist = 0;
        return;
      }
      this._onTriggerDown();
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button !== 0 && e.button !== 2) return;
      this.lastMouse = null;
      if (e.button === 2) {
        this.pointerDown = false;
        this.dragButton = -1;
        if (this.dragDist < 8 && this.held?.id === 'etch_pen' && !this.uiModalOpen && !this.orbitActive) {
          this._cycleEtchMode();
        }
        return;
      }
      this.dragButton = -1;
      this._onTriggerUp();
    });

    window.addEventListener('mousemove', (e) => {
      if (this.orbitActive || this.uiModalOpen) return;
      if (this.pointerLocked) {
        const sens = this.softLockActive ? 0.00085 : 0.0022;
        this.yaw -= e.movementX * sens;
        this.pitch = Math.max(-1.28, Math.min(1.05, this.pitch - e.movementY * sens));
      } else if (this.pointerDown && !this.isHolding && this.lastMouse) {
        const dx = e.clientX - this.lastMouse.x;
        const dy = e.clientY - this.lastMouse.y;
        this.lastMouse = { x: e.clientX, y: e.clientY };
        const sens = this.softLockActive ? 0.0014 : 0.0038;
        this.yaw -= dx * sens;
        this.pitch = Math.max(-1.28, Math.min(1.05, this.pitch - dy * sens));
        this.dragDist += Math.hypot(dx, dy);
      } else if (this.cursorMode === 'free' && !this.renderer.xr.isPresenting) {
        // Free-aim cursor mode: reticle follows pointer across viewport
        const w = window.innerWidth || 1;
        const h = window.innerHeight || 1;
        this.cursorNDC.set((e.clientX / w) * 2 - 1, -(e.clientY / h) * 2 + 1);
        this.cursorActive = true;
        if (this.reticleEl) {
          this.reticleEl.style.left = `${e.clientX}px`;
          this.reticleEl.style.top = `${e.clientY}px`;
        }
      } else {
        // Center-Cursor FPS mode (before lock or after Esc): keep reticle locked centered like LabirinMimir
        this.cursorActive = false;
        if (this.reticleEl) {
          this.reticleEl.style.left = '50%';
          this.reticleEl.style.top = '50%';
        }
      }
    });

    // Mobile Touch Look + Single Tap/Hold
    dom.addEventListener('touchstart', (e) => {
      this.audio.unlock();
      this.cursorActive = false;
      if (this.reticleEl) {
        this.reticleEl.style.left = '50%';
        this.reticleEl.style.top = '50%';
      }
      if (e.touches.length === 1) {
        const t = e.touches[0];
        this.lastTouch = { x: t.clientX, y: t.clientY };
        this.dragDist = 0;
        this._onTriggerDown();
      }
    }, { passive: true });

    dom.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1 && this.lastTouch) {
        const t = e.touches[0];
        const dx = t.clientX - this.lastTouch.x;
        const dy = t.clientY - this.lastTouch.y;
        this.dragDist += Math.hypot(dx, dy);
        const sens = this.softLockActive ? 0.0014 : 0.0032;
        this.yaw -= dx * sens;
        this.pitch = Math.max(-1.28, Math.min(1.05, this.pitch - dy * sens));
        this.lastTouch = { x: t.clientX, y: t.clientY };
      }
    }, { passive: true });

    dom.addEventListener('touchend', () => {
      this.lastTouch = null;
      this._onTriggerUp();
    });

    // WebXR Controller Full Trigger + Grip/Squeeze Support
    for (let i = 0; i < this.vrControllers.length; i++) {
      const ctrl = this.vrControllers[i];
      ctrl.addEventListener('selectstart', () => {
        this.audio.unlock();
        this.vrActiveCtrlIndex = i;
        this._pulseHaptic(0.32, 22, i);
        this._onTriggerDown();
      });
      ctrl.addEventListener('selectend', () => {
        this._onTriggerUp();
      });
      ctrl.addEventListener('squeezestart', () => {
        this.audio.unlock();
        this.vrActiveCtrlIndex = i;
        if (this.held?.isTool) {
          this._returnHeldToolHome();
          this.audio.playPlace('metal');
          this._pulseHaptic(0.4, 30, i);
          this.hud?.notify('Tool Returned', 'Returned tool to Home Socket', 'info', 1.8);
        } else {
          // Physical grip reach fallback -> grab/interact closest hovered or nearby object
          this.triggerOnTap();
          this._pulseHaptic(0.4, 30, i);
        }
      });
    }

    // Keyboard Support: WASD move, Arrow keys look, Space Tap/Hold, 1-4 stations, R put away
    window.addEventListener('keydown', (e) => {
      if (this.uiModalOpen) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) {
          this.audio.unlock();
          this._onTriggerDown();
        }
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);

      if (!e.repeat) {
        if (e.code === 'Digit1') this.teleportToHotspot(0);
        else if (e.code === 'Digit2') this.teleportToHotspot(1);
        else if (e.code === 'Digit3') this.teleportToHotspot(2);
        else if (e.code === 'Digit4') this.teleportToHotspot(3);
        else if (e.code === 'KeyR' && this.held?.isTool) {
          this._returnHeldToolHome();
          this.audio.playPlace('metal');
          this.hud?.notify('Tool Returned', 'Returned tool to Home Socket', 'info', 2.0);
        } else if (e.code === 'KeyH') {
          document.getElementById('bottom-hud')?.classList.toggle('hidden');
        } else if (e.code === 'KeyF') {
          this.toggleCursorMode();
        } else if (e.code === 'KeyV') {
          this.onToggleStereo?.();
        } else if (e.code === 'KeyC' && this.held?.id === 'etch_pen') {
          this._cycleEtchMode();
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'Space' && !this.uiModalOpen) {
        e.preventDefault();
        this._onTriggerUp();
      }
    });
  }

  _onTriggerDown() {
    if (this.orbitActive) {
      this.exitOrbit();
      return;
    }
    this.pointerDown = true;
    this.downTime = performance.now();
    this.isHolding = false;
    this.dragDist = 0;
    this.autoHoldLocked = false;
  }

  _onTriggerUp() {
    if (!this.pointerDown) return;
    const heldMs = performance.now() - this.downTime;
    this.pointerDown = false;
    // Allow deliberate taps up to 900ms on tap-only targets (glass grab, trash bin, drawer) whenever no hold action or drag occurred
    if (!this.isHolding && heldMs < 900 && this.dragDist < 14) {
      this.triggerOnTap();
    }
    this._stopHoldActions();
  }

  _stopHoldActions() {
    this.isHolding = false;
    this.activeHoldAction = null;
    this.holdTarget = null;
    this.softLockActive = false;
    this.ingredients.hidePourStream();
    for (const v of this.ingredients.vessels) v.foamCanvas.endEtchStroke();
    this.audio.setLoop('grind', false);
    this.audio.setLoop('steam', false);
    this.audio.setLoop('frother', false);
    this.audio.setLoop('pour', false);
    this.audio.setLoop('rinser', false);
  }

  _syncSlotHotspotUI() {
    if (this.slotHotspotEls?.length) {
      this.slotHotspotEls.forEach((el) => {
        el.classList.toggle('active', Number(el.dataset.hs) === this.activeHotspot);
      });
    }
  }

  teleportToHotspot(index, instant = false) {
    const hs = STATION_HOTSPOTS[index];
    if (!hs) return;
    this.activeHotspot = index;
    this._syncSlotHotspotUI();
    const isXR = this.renderer.xr.isPresenting;
    if (instant) {
      this.rig.position.set(hs.pos.x, 0, hs.pos.z);
      this.yaw = hs.lookYaw;
      this.pitch = hs.lookPitch;
      this.teleportAnim = null;
      return;
    }
    this.teleportAnim = {
      startPos: this.rig.position.clone(),
      endPos: new THREE.Vector3(hs.pos.x, 0, hs.pos.z),
      duration: isXR ? 0.15 : 0.35,
      elapsed: 0,
    };
    this.audio.playGrab();
  }

  enterOrbit() {
    this.orbitActive = true;
    this.orbitAngle = 0.2;
    this.uiModalOpen = false;
    document.getElementById('finish-screen')?.classList.add('hidden');
    this.reticleEl?.classList.remove('hidden');
    this.audio.playServiceBell();
    if (document.pointerLockElement) document.exitPointerLock?.();
  }

  exitOrbit() {
    this.orbitActive = false;
    const hs = STATION_HOTSPOTS[this.activeHotspot];
    this.rig.position.set(hs.pos.x, 0, hs.pos.z);
    this.camera.position.set(0, this.renderer.xr.isPresenting ? 0 : 1.62, 0);
  }

  _attachToPOV(item) {
    this.held = item;
    if (item.kind === 'vessel' && item.inCryoDrawer) {
      item.inCryoDrawer = false;
    }
    if (item.currentSocket) {
      this.justPickedFromSocket = {
        socketId: item.currentSocket.id,
        until: performance.now() + 2600,
      };
      item.currentSocket.occupant = null;
      item.currentSocket = null;
    } else {
      this.justPickedFromSocket = null;
    }
    if (item.id === 'pudding_garnish') item.mesh.visible = true;

    const activeSocket = (this.renderer.xr.isPresenting && this.vrControllersConnected && this.vrHandSocket)
      ? this.vrHandSocket
      : this.povSocket;

    // Capture world position before parenting so pickup smoothly arcs into hand
    activeSocket.updateMatrixWorld(true);
    const startWorld = new THREE.Vector3();
    item.mesh.getWorldPosition(startWorld);
    const startLocal = activeSocket.worldToLocal(startWorld.clone());
    if (startLocal.length() > 1.8) startLocal.normalize().multiplyScalar(0.55);

    activeSocket.add(item.mesh);
    item.mesh.position.copy(startLocal);
    item.mesh.rotation.set(0.22, -0.35, 0.15);
    this.pickupAnim = { elapsed: 0, duration: 0.18, startPos: startLocal };
    if (item.kind === 'vessel') {
      this.ingredients.addLiquidImpulse(item, 0.12, -0.14, 0.15);
    }
    this._pulseHaptic(0.45, 32);
    this.audio.playGrab();
  }

  _returnHeldToolHome() {
    if (this.isHolding || this.autoHoldLocked) {
      this.autoHoldLocked = false;
      this._stopHoldActions();
    }
    if (!this.held || !this.held.isTool) return;
    const t = this.held;
    this.scene.add(t.mesh);
    t.mesh.position.copy(t.homePos);
    t.mesh.rotation.copy(t.homeRot);
    if (t.id === 'pudding_garnish') t.mesh.visible = false;
    this.held = null;
  }

  _placeHeldOnSocket(socket) {
    if (this.isHolding || this.autoHoldLocked) {
      this.autoHoldLocked = false;
      this._stopHoldActions();
    }
    if (!this.held || socket.occupant) return;
    const item = this.held;
    this.scene.add(item.mesh);
    item.mesh.position.copy(socket.pos);
    item.mesh.rotation.set(0, 0, 0);
    socket.occupant = item;
    item.currentSocket = socket;
    this.justPlacedEntityId = item.id ?? null;
    this.justPlacedLock = { entityId: item.id ?? null, until: performance.now() + 2400 };
    this.held = null;

    if (item.kind === 'vessel') {
      if (item.contents.hasPudding) {
        this.puddingSys.impulse(item.puddingMesh, 1.1, 0.7, -1.6);
      }
      if (socket.isServingTray) {
        this.recipes.onVesselServed(item, socket.slotIndex);
      } else {
        this.audio.playPlace(item.style);
      }
    } else {
      this.audio.playPlace('metal');
    }
    this._updateScaleReadout();
  }

  _updateScaleReadout() {
    const drip0 = this.world.workSockets.find((s) => s.id === 'drip_0');
    const occ = drip0?.occupant;
    if (!occ) {
      this.equip.drawScale(0.0);
    } else {
      const g = (occ.contents.espressoGrams || 0) + (occ.contents.milkAmount || 0) * 180 + (occ.contents.baseAmount || 0) * 60;
      this.equip.drawScale(Math.max(0, g - this.equip.scale.tareOffset));
    }
  }

  _setupRaycaster() {
    const isXR = this.renderer.xr.isPresenting;
    if (isXR && this.vrControllersConnected) {
      const ctrl = this.vrControllers[this.vrActiveCtrlIndex] || this.vrControllers[1] || this.vrControllers[0];
      if (ctrl) {
        const origin = new THREE.Vector3();
        const dir = new THREE.Vector3(0, 0, -1);
        ctrl.updateMatrixWorld(true);
        origin.setFromMatrixPosition(ctrl.matrixWorld);
        dir.transformDirection(ctrl.matrixWorld).normalize();
        this.raycaster.set(origin, dir);
        return { origin, dir, ctrlIdx: this.vrActiveCtrlIndex };
      }
    }
    const ndc = (!this.pointerLocked && this.cursorActive) ? this.cursorNDC : this.centerNDC;
    this.raycaster.setFromCamera(ndc, this.camera);
    return null;
  }

  _raycastInteractive() {
    const xrRay = this._setupRaycaster();
    const hits = this.raycaster.intersectObjects(this.world.interactives, true);
    let chosen = null;

    for (const h of hits) {
      let obj = h.object;
      while (obj && !obj.userData?.interactive) obj = obj.parent;
      if (!obj) continue;
      const data = obj.userData.interactive;

      // Skip items currently in our own hand
      if (this.held && (data.entity === this.held || data.tool === this.held)) continue;

      // Filter work sockets by what we are holding!
      if (data.kind === 'work_socket') {
        if (!this.held) continue;
        if (data.socket.occupant) continue;
        if (!data.socket.accepts.includes(this.held.kind)) continue;
      }

      // Skip foam surface unless holding etching pen or cocoa shaker
      if (data.kind === 'foam_surface') {
        if (!this.held || (this.held.id !== 'etch_pen' && this.held.id !== 'cocoa_shaker')) continue;
      }

      chosen = { hit: h, data };
      break;
    }

    // Physical close-range hand touch fallback in VR (< 18cm from controller tip!)
    if (!chosen && xrRay) {
      let bestDist = 0.18;
      const objPos = new THREE.Vector3();
      for (const root of this.world.interactives) {
        const data = root.userData?.interactive;
        if (!data) continue;
        if (this.held && (data.entity === this.held || data.tool === this.held)) continue;
        if (data.kind === 'work_socket' && (!this.held || data.socket.occupant || !data.socket.accepts.includes(this.held.kind))) continue;
        if (data.kind === 'foam_surface' && (!this.held || (this.held.id !== 'etch_pen' && this.held.id !== 'cocoa_shaker'))) continue;
        root.getWorldPosition(objPos);
        const d = objPos.distanceTo(xrRay.origin);
        if (d < bestDist) {
          bestDist = d;
          chosen = { hit: { point: objPos.clone(), distance: d, object: root, uv: new THREE.Vector2(0.5, 0.5) }, data };
        }
      }
    }

    // Update VR controller laser line & endpoint dot cleanly
    for (let i = 0; i < this.vrLaserLines.length; i++) {
      const show = !!xrRay && i === xrRay.ctrlIdx;
      this.vrLaserLines[i].visible = show;
      this.vrLaserDots[i].visible = show && !!chosen;
      if (show && chosen) {
        this.vrLaserDots[i].position.copy(chosen.hit.point);
      }
    }

    return chosen;
  }

  _cycleEtchMode() {
    this.etchModeIdx = (this.etchModeIdx + 1) % this.etchModes.length;
    const names = { pull: 'Pull-Through Swirl', espresso: 'Fine Espresso Line', cream: 'White Microfoam Highlight' };
    this.audio.playGrab();
    this.hud?.notify('Etch Mode Changed', names[this.etchModes[this.etchModeIdx]], 'info', 2.0);
  }

  _resolveContextPrompt(hover) {
    if (!hover) {
      if (this.held?.isTool) {
        if (this.held.id === 'etch_pen') {
          const mName = this.etchModes[this.etchModeIdx].toUpperCase();
          return {
            label: `ETCH PEN (${mName})`,
            meta: '[C] / R-Click: ink • Tap empty: drop',
            color: '#ffd89b',
            holdKind: null
          };
        }
        if (this.held.id === 'cocoa_shaker') {
          return {
            label: `COCOA SHAKER (${this.equip.activeStencil.toUpperCase()})`,
            meta: 'Tap disc: stencil • Tap empty: drop',
            color: '#ffd89b',
            holdKind: null
          };
        }
        if (this.held.pourIngredient || this.held.useAction?.startsWith('drizzle_') || this.held.useAction === 'spoon_mascarpone' || this.held.useAction === 'pour_pandan') {
          const rawLabel = this.held.grabLabel?.replace(/^TAP:\s*GRAB\s*/i, '') || this.held.id;
          const itemLabel = rawLabel.length > 22 ? `${rawLabel.slice(0, 21)}…` : rawLabel.toUpperCase();
          return {
            label: `HOLDING ${itemLabel}`,
            meta: 'Aim cup & hold • Tap empty: drop',
            color: '#ffd89b',
            holdKind: null
          };
        }
        return {
          label: `HOLDING ${this.held.id.toUpperCase()}`,
          meta: 'Tap empty: put away',
          color: '#ffd89b',
          holdKind: null
        };
      }
      if (this.held) return { label: `CARRYING ${this.held.label.toUpperCase()}`, meta: 'Tap highlighted socket', color: '#73f0ff', holdKind: null };
      return { label: '', color: '#ffffff', holdKind: null };
    }

    const { data } = hover;

    // Context-sensitive combinations when holding something!
    if (this.held) {
      if (data.kind === 'work_socket') {
        return { label: data.label, color: '#6effa0', holdKind: null, tapOnly: true };
      }

      // Holding tool aimed at portafilter
      if (data.kind === 'portafilter') {
        const pf = data.entity;
        if (this.held.id === 'funnel') return { label: 'POINT/TAP: ATTACH/REMOVE DOSING FUNNEL', color: '#ffd89b', holdKind: null, tapOnly: true };
        if (this.held.id === 'wdt') return { label: 'POINT/HOLD: WDT STIR GROUNDS', color: '#73f0ff', holdKind: 'wdt' };
        if (this.held.id === 'leveler') return { label: 'POINT/HOLD: SPIN GRAVITY LEVELER', color: '#73f0ff', holdKind: 'level' };
        if (this.held.id === 'tamper') {
          if (pf.tampProgress >= 1) return { label: 'POINT/TAP: AMBIL PORTAFILTER (SIAP BREW)', color: '#6effa0', holdKind: null, tapOnly: true };
          return { label: 'POINT/HOLD: TAMP COFFEE PUCK', color: '#73f0ff', holdKind: 'tamp' };
        }
        if (this.held.id === 'cloth_dark') return { label: 'POINT/TAP: WIPE PORTAFILTER BASKET', color: '#6effa0', holdKind: null, tapOnly: true };
      }

      // Holding white towel aimed at machine / steam
      if (this.held.id === 'towel_white' && data.kind === 'steam_valve') {
        return { label: 'TAP: WIPE STEAM WAND CLEAN (+HYGIENE)', color: '#6effa0', holdKind: null, tapOnly: true };
      }
      if (this.held.id === 'group_brush' && data.kind === 'toggle_brew') {
        return { label: 'TAP: BRUSH GROUP HEAD SCREEN (+HYGIENE)', color: '#6effa0', holdKind: null, tapOnly: true };
      }

      // Holding knock-able portafilter aimed at knock-bar
      if (this.held.kind === 'portafilter' && data.kind === 'knock_puck') {
        return { label: 'TAP: KNOCK SPENT PUCK INTO DRAWER', color: '#ffd89b', holdKind: null, tapOnly: true };
      }

      // Holding vessel or pitcher aimed at Pitcher Rinser
      if ((this.held.kind === 'pitcher' || this.held.kind === 'vessel') && data.kind === 'rinser') {
        return { label: 'HOLD: WASH / EMPTY VESSEL ON RINSER', color: '#73f0ff', holdKind: 'rinser' };
      }

      // Holding any vessel, pitcher, portafilter, or garnish/tool aimed at Trash Bin
      if (data.kind === 'trash_bin') {
        if (this.held.kind === 'vessel') {
          return { label: 'TAP: BUANG ISI GELAS KE TONG SAMPAH (RESET BERSIH)', color: '#ff8a73', holdKind: null, tapOnly: true };
        }
        if (this.held.kind === 'pitcher') {
          return { label: 'TAP: BUANG ISI SUSU PITCHER KE TONG SAMPAH', color: '#ff8a73', holdKind: null, tapOnly: true };
        }
        if (this.held.kind === 'portafilter') {
          return { label: 'TAP: BUANG BUBUK / AMPAS KOPI KE TONG SAMPAH', color: '#ff8a73', holdKind: null, tapOnly: true };
        }
        if (this.held.isTool) {
          return { label: 'TAP: BUANG GARNISH / KEMBALIKAN ALAT', color: '#ffd89b', holdKind: null, tapOnly: true };
        }
      }

      // Holding frother aimed at pitcher
      if (this.held.id === 'frother' && data.kind === 'pitcher') {
        return { label: 'HOLD: WHIP COLD FOAM IN PITCHER', color: '#73f0ff', holdKind: 'froth' };
      }

      // Holding milk carton/bottle aimed at pitcher
      if (this.held.pourIngredient && data.kind === 'pitcher') {
        return { label: `HOLD: POUR ${this.held.pourIngredient.toUpperCase()} INTO PITCHER`, color: '#73f0ff', holdKind: 'pour_to_pitcher' };
      }

      // Holding pourable / drizzle / garnish aimed at vessel
      if (data.kind === 'vessel' || data.kind === 'foam_surface') {
        const vTarget = data.vessel ?? data.entity;
        if (this.held.id === 'etch_pen') {
          if (vTarget?.foamCap?.visible) {
            const mName = this.etchModes[this.etchModeIdx].toUpperCase();
            return { label: `HOLD + MOVE: ETCH LATTE ART (${mName}) • [C] / R-CLICK: GANTI`, color: '#ffbe76', holdKind: 'etch' };
          }
          return { label: 'HOLD: STIR & SWIRL DRINK', color: '#73f0ff', holdKind: 'etch' };
        }
        if (this.held.id === 'cocoa_shaker') return { label: `TAP: DUST COCOA STENCIL (${this.equip.activeStencil.toUpperCase()})`, color: '#ffd89b', holdKind: null, tapOnly: true };
        if (this.held.id === 'ice_scoop') return { label: 'TAP: ADD CRYSTAL SQUARE ICE', color: '#73f0ff', holdKind: null, tapOnly: true };
        if (this.held.useAction?.startsWith('garnish_') || this.held.useAction?.startsWith('sprinkle_')) {
          return { label: `TAP: ADD ${this.held.id.replace('_', ' ').toUpperCase()}`, color: '#6effa0', holdKind: null, tapOnly: true };
        }
        if (this.held.kind === 'pitcher' || this.held.useAction?.startsWith('pour_') || this.held.useAction?.startsWith('drizzle_') || this.held.useAction === 'spoon_mascarpone') {
          return { label: 'HOLD: POUR / DRIZZLE INTO GLASS', color: '#73f0ff', holdKind: 'pour_to_vessel' };
        }
      }
    }

    if (data.kind === 'cycle_stencil') {
      return { label: `TAP: CYCLE STENCIL (NOW: ${this.equip.activeStencil.toUpperCase()})`, color: '#ffd89b', holdKind: null, tapOnly: true };
    }
    if (data.kind === 'cycle_etch_mode') {
      const mName = this.etchModes[this.etchModeIdx].toUpperCase();
      return { label: `TAP: GANTI TINTA ETCH PEN (NOW: ${mName})`, color: '#ffd89b', holdKind: null, tapOnly: true };
    }

    // Dynamic Steam Valve label based on pitcher presence & live temp
    if (data.kind === 'steam_valve') {
      const occ = this.equip.machine.steamSocket.occupant;
      if (occ) {
        return {
          label: occ.tempC >= 62 ? `HOLD: STEAM MILK (${occ.tempC.toFixed(0)}°C READY)` : `HOLD: STEAM MILK (${occ.tempC.toFixed(0)}°C → 63°C)`,
          color: occ.tempC >= 62 ? '#6effa0' : '#73f0ff',
          holdKind: 'steam',
        };
      }
      return { label: 'HOLD: STEAM MILK (PLACE PITCHER FIRST)', color: '#ffd89b', holdKind: 'steam' };
    }

    // Default direct target prompts
    if (data.kind === 'trash_bin') {
      return { label: 'TONG SAMPAH • PEGANG GELAS / ALAT UNTUK MEMBUANG', color: '#ff8a73', holdKind: null, tapOnly: true };
    }
    if (data.kind === 'walk_floor') {
      return { label: 'KLIK / TAP LANTAI: JALAN KE TITIK INI', color: '#33f3ff', holdKind: null, tapOnly: true };
    }
    if (data.kind === 'walk_toggle') {
      return {
        label: this.autoWalk ? 'TATAP / KLIK: BERHENTI JALAN' : 'TATAP / KLIK: JALAN OTOMATIS',
        color: this.autoWalk ? '#4dff33' : '#33f3ff',
        holdKind: null,
        tapOnly: true,
      };
    }
    if (data.holdAction) {
      return { label: data.label, color: '#73f0ff', holdKind: data.holdAction };
    }
    return { label: data.label, color: '#ffe3a8', holdKind: null, tapOnly: true };
  }

  triggerOnTap() {
    const hover = this._raycastInteractive();
    if (!hover) {
      if (this.held?.isTool) {
        this._returnHeldToolHome();
        this.audio.playPlace('metal');
      }
      return;
    }

    const { data } = hover;

    // 1. Place held entity into Work Socket
    if (data.kind === 'work_socket' && this.held) {
      this._placeHeldOnSocket(data.socket);
      return;
    }

    // 2. Context-specific Tap interactions while holding a tool/portafilter
    if (this.held) {
      if (this.held.kind === 'portafilter' && data.kind === 'knock_puck') {
        const pf = this.held;
        if (pf.doseGrams > 0 || pf.spent) {
          pf.doseGrams = 0;
          pf.tampProgress = 0;
          pf.wdtQuality = 0;
          pf.levelQuality = 0;
          pf.spent = false;
          pf.dirtyBasket = true;
          this.equip.updatePortafilterBed(pf);
          this.audio.playKnock();
          this.recipes.recordHygiene(10);
          this.hud?.notify('Spent Puck Knocked!', 'Basket ready (+10 Hygiene)', 'success', 2.4);
          // Add spent puck cylinder inside knock box
          const puck = new THREE.Mesh(
            new THREE.CylinderGeometry(0.026, 0.026, 0.015, 16),
            new THREE.MeshStandardMaterial({ color: 0x261208, roughness: 0.78 })
          );
          puck.position.set((Math.random() - 0.5) * 0.14, -0.02 + Math.random() * 0.02, (Math.random() - 0.5) * 0.10);
          puck.rotation.set(Math.random(), Math.random(), Math.random());
          this.world.spentPuckGroup.add(puck);
        }
        return;
      }

      if (this.held.id === 'funnel' && data.kind === 'portafilter') {
        const pf = data.entity;
        pf.hasFunnel = !pf.hasFunnel;
        pf.funnelVisual.visible = pf.hasFunnel;
        this.audio.playPlace('metal');
        return;
      }

      if (this.held.id === 'tamper' && data.kind === 'portafilter' && data.entity.tampProgress >= 1) {
        this._returnHeldToolHome();
        this._attachToPOV(data.entity);
        this._updateScaleReadout();
        return;
      }

      if (this.held.id === 'cloth_dark' && data.kind === 'portafilter') {
        data.entity.dirtyBasket = false;
        this.audio.playGrab();
        this.recipes.recordHygiene(10);
        return;
      }

      if (this.held.id === 'towel_white' && data.kind === 'steam_valve') {
        this.equip.machine.steamDirty = false;
        this.audio.playGrab();
        this.recipes.recordHygiene(10);
        return;
      }

      if (this.held.id === 'group_brush' && data.kind === 'toggle_brew') {
        this.audio.playGrab();
        this.recipes.recordHygiene(10);
        return;
      }

      if ((data.kind === 'vessel' || data.kind === 'foam_surface') && this.held.isTool) {
        const v = data.vessel ?? data.entity;
        const c = v.contents;
        if (this.held.id === 'ice_scoop') {
          c.hasIce = true;
          this.audio.playIceClink();
          this._returnHeldToolHome();
          this.recipes.refreshDisplays();
          return;
        }
        if (this.held.id === 'cocoa_shaker') {
          c.hasStencil = this.equip.activeStencil;
          if (c.foamAmount < 0.05 && c.espressoGrams <= 0) c.foamAmount = 0.1;
          v.foamCanvas.applyStencil(this.equip.activeStencil);
          this.audio.playGrab();
          this.recipes.refreshDisplays();
          return;
        }
        if (this.held.id === 'bear_sculpture') {
          c.hasBear = true;
          this.audio.playPlace('ceramic');
          this._returnHeldToolHome();
          this.recipes.refreshDisplays();
          return;
        }
        if (this.held.id === 'pudding_garnish') {
          c.hasPudding = true;
          this.puddingSys.impulse(v.puddingMesh, 1.6, 1.0, -2.2);
          this.audio.playPlace('ceramic');
          this._returnHeldToolHome();
          this.recipes.refreshDisplays();
          return;
        }
        if (this.held.id === 'ladyfinger') {
          c.hasLadyfinger = true;
          this.audio.playPlace('ceramic');
          this._returnHeldToolHome();
          this.recipes.refreshDisplays();
          return;
        }
        if (this.held.id === 'citrus_slice') {
          c.hasCitrus = true;
          this.audio.playPlace('ceramic');
          this._returnHeldToolHome();
          this.recipes.refreshDisplays();
          return;
        }
        if (this.held.id === 'top_salt') {
          c.toppings.add('salt');
          v.foamCanvas.sprinkleTopping('salt');
          this.audio.playGrab();
          this.recipes.refreshDisplays();
          return;
        }
        if (this.held.id === 'top_pistachio') {
          c.toppings.add('pistachio');
          v.foamCanvas.sprinkleTopping('pistachio');
          this.audio.playGrab();
          this.recipes.refreshDisplays();
          return;
        }
        if (this.held.id === 'top_biscoff') {
          c.toppings.add('biscoff');
          c.hasBiscoff = true;
          v.foamCanvas.sprinkleTopping('biscoff');
          this.audio.playGrab();
          this.recipes.refreshDisplays();
          return;
        }
      }
    }

    // 3. Direct World / Device Interactions
    if (data.kind === 'walk_floor' && hover.hit?.point) {
      const p = hover.hit.point;
      this.autoWalk = false;
      this.walkTargetPos = new THREE.Vector3(
        Math.max(-2.95, Math.min(3.15, p.x)),
        0,
        Math.max(0.62, Math.min(1.52, p.z))
      );
      if (this.world.walkToggleRingMesh) this.world.walkToggleRingMesh.material.color.setHex(0x33f3ff);
      this.audio.playGrab();
      return;
    }
    if (data.kind === 'walk_toggle') {
      this.autoWalk = !this.autoWalk;
      this.walkTargetPos = null;
      if (this.world.walkToggleRingMesh) {
        this.world.walkToggleRingMesh.material.color.setHex(this.autoWalk ? 0x39ff14 : 0x33f3ff);
      }
      this.audio.playGrab();
      this.hud?.notify(
        this.autoWalk ? 'Auto-Walk Aktif' : 'Auto-Walk Berhenti',
        this.autoWalk ? 'Hadap ke kiri/kanan bar untuk jalan mengikuti pandangan' : 'Berhenti berjalan otomatis',
        'info',
        2.2
      );
      return;
    }
    if (data.kind === 'teleport') {
      this.autoWalk = false;
      this.walkTargetPos = null;
      this.teleportToHotspot(data.hotspotIndex);
      return;
    }
    if (data.kind === 'toggle_fridge') {
      this.world.animatedParts.fridge.open = !this.world.animatedParts.fridge.open;
      this.audio.playDrawer(this.world.animatedParts.fridge.open);
      return;
    }
    if (data.kind === 'toggle_cryo') {
      this.world.animatedParts.cryoDrawer.open = !this.world.animatedParts.cryoDrawer.open;
      this.audio.playDrawer(this.world.animatedParts.cryoDrawer.open);
      return;
    }
    if (data.kind === 'trash_bin') {
      this.world.animatedParts.trashBin?.triggerOpen?.(1.35);
      if (!this.held) {
        this.audio.playDrawer(true);
        this.hud?.notify('Tong Sampah Pembuangan', 'Pegang gelas, pitcher, atau portafilter lalu Tap untuk membuang isinya', 'info', 2.4);
        return;
      }
      if (this.held.kind === 'vessel') {
        this.ingredients.resetVessel(this.held);
        this.audio.playTrashDispose();
        this.recipes.refreshDisplays(true);
        this.hud?.notify('Isi Gelas Dibuang', `${this.held.label} sudah bersih dan siap diracik ulang`, 'warn', 2.6);
        return;
      }
      if (this.held.kind === 'pitcher') {
        this.held.fill = 0;
        this.held.foamAmount = 0;
        this.held.milkType = null;
        this.held.tempC = 6;
        this.audio.playTrashDispose();
        this.recipes.refreshDisplays(true);
        this.hud?.notify('Susu Dibuang', 'Pitcher dikosongkan ke tong sampah', 'warn', 2.2);
        return;
      }
      if (this.held.kind === 'portafilter') {
        this.held.doseGrams = 0;
        this.held.tampProgress = 0;
        this.held.spent = false;
        if (this.held.puckMesh) this.held.puckMesh.visible = false;
        this.audio.playTrashDispose();
        this.recipes.refreshDisplays(true);
        this.hud?.notify('Ampas Kopi Dibuang', 'Basket portafilter bersih kembali', 'warn', 2.2);
        return;
      }
      if (this.held.isTool) {
        this._returnHeldToolHome();
        this.audio.playTrashDispose();
        this.hud?.notify('Alat Dikembalikan', 'Garnish dibersihkan & alat dikembalikan ke rak', 'info', 2.0);
        return;
      }
    }
    if (data.kind === 'toggle_knockbox') {
      const kb = this.world.animatedParts.knockBox;
      kb.open = !kb.open;
      this.audio.playDrawer(kb.open);
      return;
    }
    if (data.kind === 'toggle_ice_lid') {
      const lid = this.world.animatedParts.iceWellLid;
      lid.open = !lid.open;
      lid.mesh.position.z = lid.open ? lid.openZ : lid.closedZ;
      this.audio.playPlace('metal');
      return;
    }
    if (data.kind === 'select_bean') {
      this.equip.activeBeanId = data.beanId;
      this.equip.activeBeanName = data.beanName;
      this.equip.drawGrinderDisplay(0.0, data.beanName);
      this.audio.playGrab();
      return;
    }
    if (data.kind === 'cycle_stencil') {
      const order = ['cat', 'heart', 'diamond', 'rosette'];
      const idx = (order.indexOf(this.equip.activeStencil) + 1) % order.length;
      this.equip.activeStencil = order[idx];
      this.audio.playPlace('metal');
      this.hud?.notify('Stencil Changed', `Cocoa Stencil: ${this.equip.activeStencil.toUpperCase()}`, 'info', 2.0);
      return;
    }
    if (data.kind === 'cycle_etch_mode') {
      this._cycleEtchMode();
      return;
    }
    if (data.kind === 'tare_scale') {
      const drip0 = this.world.workSockets.find((s) => s.id === 'drip_0')?.occupant;
      const g = drip0 ? (drip0.contents.espressoGrams + drip0.contents.milkAmount * 180 + drip0.contents.baseAmount * 60) : 0;
      this.equip.scale.tareOffset = g;
      this._updateScaleReadout();
      this.audio.playGrab();
      return;
    }
    if (data.kind === 'toggle_brew') {
      const grp = this.equip.machine.groups[data.groupIndex];
      const pf = grp.groupSocket.occupant;
      if (!grp.brewing) {
        if (!pf) {
          this.audio.playPlace('metal');
          this.hud?.notify('No Portafilter Locked', 'Lock a dosed portafilter into Group Head first', 'warn', 2.6);
          return;
        }
        if (pf.doseGrams < 2) {
          this.audio.playPlace('metal');
          this.hud?.notify('Portafilter Empty', 'Grind ~18.5g coffee beans and tamp first', 'warn', 2.6);
          return;
        }
        if (pf.spent) {
          this.audio.playPlace('metal');
          this.hud?.notify('Spent Puck Inside', 'Knock spent puck into Knock-Box before re-brewing', 'warn', 2.8);
          return;
        }
        grp.brewing = true;
        grp.brewTime = 0;
        grp.yieldGrams = 0;
        this.notifiedFlags.delete(`shot_${data.groupIndex}`);
        this.audio.setLoop('brew', true, 0.5);
        this.hud?.notify(`Brewing Group ${data.groupIndex + 1}`, '9.0 Bar extraction started — tap again around 36g to stop', 'info', 2.8);
      } else {
        grp.brewing = false;
        this.audio.setLoop('brew', false);
        this.ingredients.hidePourStream();
        pf.spent = true;
        this.equip.updatePortafilterBed(pf);
        this.hud?.notify('Shot Stopped', `Yield: ${grp.yieldGrams.toFixed(1)}g in ${grp.brewTime.toFixed(1)}s`, 'success', 2.6);
      }
      return;
    }
    if (data.kind === 'pos_accept') {
      this.recipes.acceptOrder();
      return;
    }
    if (data.kind === 'pos_mode') {
      this.recipes.toggleMode();
      return;
    }
    if (data.kind === 'pos_ticket') {
      this.recipes.nextTicket();
      return;
    }
    if (data.kind === 'pos_clear') {
      this.recipes.clearTray();
      return;
    }
    if (data.kind === 'ring_bell') {
      this.enterOrbit();
      return;
    }

    // 4. Pick Up Tool (Smart Tool Swap) or Vessel/Portafilter (requires empty hand)
    if (data.kind === 'grab_tool') {
      if (this.held && !this.held.isTool) return; // Protect vessel/portafilter!
      if (this.held?.isTool) this._returnHeldToolHome();
      const tool = this.equip.tools.get(data.toolId);
      if (tool) this._attachToPOV(tool);
      return;
    }

    if (data.kind === 'portafilter' || data.kind === 'pitcher' || data.kind === 'vessel') {
      if (this.held) {
        if (this.held.isTool) this._returnHeldToolHome();
        else return; // Must place vessel/portafilter into a socket first!
      }
      this._attachToPOV(data.entity);
      this._updateScaleReadout();
    }
  }

  _beginHold(ctxPrompt, hover) {
    if (!ctxPrompt.holdKind) return;
    this.isHolding = true;
    this.activeHoldAction = ctxPrompt.holdKind;
    this.holdTarget = hover;

    if (ctxPrompt.holdKind === 'etch') {
      this.softLockActive = true;
    }
  }

  _tickHold(dt, time) {
    if (!this.isHolding || !this.activeHoldAction) return;
    const hover = this._raycastInteractive();
    if (!hover && this.activeHoldAction !== 'rinser') {
      this._stopHoldActions();
      return;
    }

    const action = this.activeHoldAction;
    if (!this.held && action !== 'grind' && action !== 'steam') {
      this.autoHoldLocked = false;
      this._stopHoldActions();
      return;
    }

    if (action === 'grind') {
      const pf = this.equip.grinder.forkSocket.occupant;
      if (!pf) {
        this._stopHoldActions();
        this.hud?.notify('Place Portafilter First', 'Grab a 58mm portafilter and place it on Grinder Fork', 'warn', 2.6);
        return;
      }
      if (pf.spent) {
        this._stopHoldActions();
        this.hud?.notify('Spent Puck Inside', 'Knock spent puck into Knock-Box drawer before grinding', 'warn', 2.8);
        return;
      }
      if (pf.doseGrams >= 22.0) {
        this._stopHoldActions();
        if (this.autoHoldLocked) this.autoHoldLocked = false;
        return;
      }
      const prevDose = pf.doseGrams;
      pf.doseGrams = Math.min(22.0, pf.doseGrams + dt * 5.2);
      pf.beanId = this.equip.activeBeanId;
      this.equip.updatePortafilterBed(pf);
      this.equip.drawGrinderDisplay(pf.doseGrams, this.equip.activeBeanName);
      this.audio.setLoop('grind', true, pf.doseGrams / 20);
      if (prevDose < 18.0 && pf.doseGrams >= 18.0) {
        this.hud?.notify('~18.5g Dose Reached!', 'Release hold, then WDT stir & Tamp puck', 'success', 2.6);
      }
      if (this.autoHoldLocked && pf.doseGrams >= 18.5) {
        this._stopHoldActions();
        this.autoHoldLocked = false;
      }
    }

    if (action === 'wdt' && hover?.data.kind === 'portafilter') {
      const pf = hover.data.entity;
      if (pf.doseGrams > 0 && !pf.spent) {
        pf.wdtQuality = Math.min(1, pf.wdtQuality + dt * 0.8);
        this.equip.updatePortafilterBed(pf);
        this.held.mesh.rotation.y += dt * 18.0;
        this.held.mesh.position.set(0.018 * Math.cos(time * 16), 0.006 * Math.sin(time * 24), 0.018 * Math.sin(time * 16));
        if (this.autoHoldLocked && pf.wdtQuality >= 1) {
          this.dwellCompletedKey = this._hoverKey(hover);
          this._stopHoldActions();
          this.autoHoldLocked = false;
          this.hud?.notify('WDT Ready (100%)', 'Arahkan Tamper ke Portafilter untuk padatkan', 'success', 2.0);
        }
      }
    }

    if (action === 'level' && hover?.data.kind === 'portafilter') {
      const pf = hover.data.entity;
      if (pf.doseGrams > 0 && !pf.spent) {
        pf.levelQuality = Math.min(1, pf.levelQuality + dt * 0.9);
        this.equip.updatePortafilterBed(pf);
        this.held.mesh.rotation.y += dt * 14.0;
        if (this.autoHoldLocked && pf.levelQuality >= 1) {
          this.dwellCompletedKey = this._hoverKey(hover);
          this._stopHoldActions();
          this.autoHoldLocked = false;
        }
      }
    }

    if (action === 'tamp' && hover?.data.kind === 'portafilter') {
      const pf = hover.data.entity;
      if (pf.doseGrams > 0 && !pf.spent) {
        const prev = pf.tampProgress;
        pf.tampProgress = Math.min(1, pf.tampProgress + dt * 1.15);
        this.equip.updatePortafilterBed(pf);
        this.held.mesh.position.y = -0.022 * pf.tampProgress;
        if (prev < 1 && pf.tampProgress >= 1) {
          this.audio.playTamp();
          this.hud?.notify('Puck Tamped (100%)', 'Lock portafilter into Group Head 1 or 2', 'success', 2.4);
          if (this.autoHoldLocked) {
            this._stopHoldActions();
            this.autoHoldLocked = false;
            this._returnHeldToolHome();
            this._attachToPOV(pf);
            this._updateScaleReadout();
            this.dwellTimer = 0;
            this.dwellTargetKey = null;
          }
        }
      }
    }

    if (action === 'steam') {
      const p = this.equip.machine.steamSocket.occupant;
      if (!p || p.fill <= 0.05) {
        this._stopHoldActions();
        this.hud?.notify('Milk Pitcher Needed', 'Fill a pitcher with milk and place it under Steam Wand', 'warn', 2.6);
        return;
      }
      const prevT = p.tempC;
      p.tempC = Math.min(74, p.tempC + dt * 12.5);
      p.foamAmount = Math.min(1.0, p.foamAmount + dt * 0.24);
      this.equip.machine.steamDirty = true;
      this.audio.setLoop('steam', true, Math.min(1, p.tempC / 70));
      if (prevT < 62 && p.tempC >= 62) {
        this.hud?.notify('Silky Microfoam Ready (62°C)', 'Grab pitcher to pour latte art or milk layer', 'success', 2.6);
      }
      if (this.autoHoldLocked && p.tempC >= 63.0) {
        this._stopHoldActions();
        this.autoHoldLocked = false;
      }
    }

    if (action === 'froth' && hover?.data.kind === 'pitcher') {
      const p = hover.data.entity;
      if (p.fill > 0.05) {
        p.foamAmount = Math.min(1.0, p.foamAmount + dt * 0.42);
        this.audio.setLoop('frother', true, 0.8);
        if (this.autoHoldLocked && p.foamAmount >= 0.92) {
          this.dwellCompletedKey = this._hoverKey(hover);
          this._stopHoldActions();
          this.autoHoldLocked = false;
        }
      }
    }

    if (action === 'pour_to_pitcher' && hover?.data.kind === 'pitcher') {
      const p = hover.data.entity;
      if (p.fill < 0.88) {
        p.fill = Math.min(0.88, p.fill + dt * 0.38);
        p.milkType = this.held.pourIngredient;
        p.tempC = 6.0;
        const from = new THREE.Vector3();
        this.held.mesh.getWorldPosition(from);
        const to = new THREE.Vector3();
        p.mesh.getWorldPosition(to);
        to.y += 0.08;
        this.ingredients.showPourStream(from, to, p.milkType === 'pandan' ? 0x9de68a : 0xf7f2e7, 0.0045);
        this.audio.setLoop('pour', true, 0.6);
        if (this.autoHoldLocked && p.fill >= 0.72) {
          this.dwellCompletedKey = this._hoverKey(hover);
          this._stopHoldActions();
          this.autoHoldLocked = false;
        }
      }
    }

    if (action === 'pour_to_vessel' && (hover?.data.kind === 'vessel' || hover?.data.kind === 'foam_surface')) {
      const v = hover.data.vessel ?? hover.data.entity;
      const c = v.contents;
      // Compute physical spout tip offset on tilted handheld vessel
      const spoutLocal = new THREE.Vector3(0, 0.045, -0.075);
      const from = this.held.mesh.localToWorld(spoutLocal);
      const to = new THREE.Vector3();
      v.mesh.getWorldPosition(to);
      const fillH = Math.min(0.9, (c.baseAmount + c.milkAmount + c.espressoGrams / 45 + c.foamAmount));
      to.y += v.height * (0.14 + fillH * 0.72);

      // Tilt held vessel dynamically
      this.pourTilt = Math.min(0.92, this.pourTilt + dt * 2.8);
      let streamHex = 0xf7f2e7;

      if (this.held.kind === 'pitcher') {
        const p = this.held;
        if (p.fill > 0.01) {
          const flow = Math.min(p.fill, dt * (0.20 + this.pourTilt * 0.14));
          p.fill -= flow;
          p.dirty = true;
          c.milkType = c.milkType || p.milkType || 'whole';
          c.milkAmount = Math.min(0.65, c.milkAmount + flow * 0.85);
          if (p.foamAmount > 0.15) {
            c.foamAmount = Math.min(0.32, c.foamAmount + flow * 0.55);
            c.foamType = p.milkType === 'seasalt' ? 'seasalt' : (p.milkType === 'pandan' ? 'pandan' : 'microfoam');
            if (hover.hit?.uv && c.espressoGrams > 6 && c.foamType === 'microfoam') {
              v.foamCanvas.bloomPourArt(hover.hit.uv.x, hover.hit.uv.y, flow * 1.6);
            } else {
              v.foamCanvas.renderBase(c.foamType === 'pandan' ? 'pandan' : (c.espressoGrams > 10 ? 'latte_heart' : 'microfoam'));
            }
          }
          streamHex = p.milkType === 'pandan' ? 0xb4ee9e : 0xfbf7ee;
          this.audio.setLoop('pour', true, 0.5);
        }
      } else if (this.held.id === 'kettle') {
        c.milkType = 'water';
        c.milkAmount = Math.min(0.55, c.milkAmount + dt * 0.25);
        streamHex = 0xe8f6ff;
        this.audio.setLoop('pour', true, 0.7);
      } else if (this.held.id === 'bottle_tonic') {
        c.milkType = 'tonic';
        c.milkAmount = Math.min(0.62, c.milkAmount + dt * 0.30);
        streamHex = 0xdff8f5;
        this.audio.playFizz();
        this.audio.setLoop('pour', true, 0.4);
      } else if (this.held.pourIngredient) {
        c.milkType = this.held.pourIngredient;
        c.milkAmount = Math.min(0.60, c.milkAmount + dt * 0.26);
        streamHex = 0xf7f3ea;
        this.audio.setLoop('pour', true, 0.5);
      } else if (this.held.useAction === 'drizzle_pistachio') {
        c.baseSauce = 'pistachio';
        c.baseAmount = Math.min(0.24, c.baseAmount + dt * 0.18);
        streamHex = 0x2a944a;
      } else if (this.held.useAction === 'drizzle_ganache') {
        c.baseSauce = 'ganache';
        c.baseAmount = Math.min(0.20, c.baseAmount + dt * 0.16);
        c.hasGanacheNet = true;
        streamHex = 0x220e05;
      } else if (this.held.useAction === 'drizzle_ube') {
        c.baseSauce = 'ube';
        c.baseAmount = Math.min(0.24, c.baseAmount + dt * 0.18);
        streamHex = 0x7136ab;
      } else if (this.held.useAction === 'drizzle_vanilla') {
        c.baseSauce = 'vanilla';
        c.baseAmount = Math.min(0.24, c.baseAmount + dt * 0.18);
        streamHex = 0xdca446;
      } else if (this.held.useAction === 'spoon_mascarpone') {
        c.foamType = 'mascarpone';
        c.foamAmount = Math.min(0.28, c.foamAmount + dt * 0.20);
        v.foamCanvas.renderBase('mascarpone');
        streamHex = 0xfaf0d2;
      } else if (this.held.useAction === 'pour_pandan') {
        c.foamType = 'pandan';
        c.foamAmount = Math.min(0.24, c.foamAmount + dt * 0.20);
        v.foamCanvas.renderBase('pandan');
        streamHex = 0x9de086;
      }

      this.ingredients.showPourStream(from, to, streamHex, 0.0042, this.pourTilt);
      this.ingredients.addLiquidImpulse(v, Math.sin(time * 9) * dt * 1.4, Math.cos(time * 8) * dt * 1.4, dt * 2.2);
      this._updateScaleReadout();
      this.recipes.refreshDisplays();

      if (this.autoHoldLocked) {
        const donePitcher = this.held.kind === 'pitcher' && (this.held.fill <= 0.02 || c.milkAmount >= 0.56);
        const doneLiquid = (this.held.id === 'kettle' || this.held.id === 'bottle_tonic' || !!this.held.pourIngredient) && c.milkAmount >= 0.46;
        const doneBase = (this.held.useAction?.startsWith('drizzle_')) && c.baseAmount >= 0.16;
        const doneFoam = (this.held.useAction === 'spoon_mascarpone' || this.held.useAction === 'pour_pandan') && c.foamAmount >= 0.24;
        if (donePitcher || doneLiquid || doneBase || doneFoam) {
          this.dwellCompletedKey = this._hoverKey(hover);
          this._stopHoldActions();
          this.autoHoldLocked = false;
        }
      }
    }

    if (action === 'etch' && (hover?.data.kind === 'foam_surface' || hover?.data.kind === 'vessel')) {
      const v = hover.data.vessel ?? hover.data.entity;
      if (!v.foamCap.visible || hover.data.kind === 'vessel' && v.contents.hasIce) {
        // Stir iced/water/layered drinks physically with spoon/stick vortex!
        this.ingredients.stirVessel(v, dt);
        this.held.mesh.position.set(Math.cos(time * 12) * 0.016, -0.02, Math.sin(time * 12) * 0.016);
      } else {
        let uv = hover.data.kind === 'foam_surface' ? hover.hit.uv : null;
        if (!uv && v.foamCap.visible) {
          const fHits = this.raycaster.intersectObject(v.foamCap, false);
          if (fHits.length > 0) uv = fHits[0].uv;
        }
        if (uv) {
          const mode = this.etchModes[this.etchModeIdx];
          v.foamCanvas.etchAtUV(uv.x, uv.y, '#3a1a0a', 10, mode);
          v.contents.hasEtching = true;
          this.ingredients.addLiquidImpulse(v, 0, 0, dt * 0.6);
          this.recipes.refreshDisplays();
        }
      }
    }

    if (action === 'rinser') {
      this.audio.setLoop('rinser', true, 0.9);
      this.world.animatedParts.rinserStar.position.y = 0.007;
      if (this.held?.kind === 'pitcher') {
        this.held.fill = 0;
        this.held.foamAmount = 0;
        this.held.dirty = false;
        this.held.tempC = 6;
      } else if (this.held?.kind === 'vessel') {
        this.ingredients.resetVessel(this.held);
      }
      this.recipes.refreshDisplays();
    }
  }

  _tickBrewGroups(dt, time) {
    let anyBrew = false;
    for (const grp of this.equip.machine.groups) {
      if (!grp.brewing) continue;
      anyBrew = true;
      grp.brewTime += dt;
      const pf = grp.groupSocket.occupant;
      const targetVessel = grp.dripSocket.occupant;

      // Extraction rate modulated by tamp & dose
      const tampFactor = pf ? (0.7 + 0.3 * pf.tampProgress) : 1.0;
      const flowGs = 1.65 * tampFactor;
      const dg = flowGs * dt;
      grp.yieldGrams += dg;

      if (targetVessel) {
        const c = targetVessel.contents;
        c.espressoGrams += dg;
        c.beanId = pf?.beanId ?? 'house';
        if (!c.foamType) {
          targetVessel.foamCanvas.renderBase('crema');
        }
        // Show extraction stream from portafilter spout down to cup
        const toPos = new THREE.Vector3();
        targetVessel.mesh.getWorldPosition(toPos);
        toPos.y += targetVessel.height * 0.72;
        this.ingredients.showPourStream(grp.spoutPos, toPos, 0x5c2c0e, pf?.bottomless ? 0.0038 : 0.0026, 0.45);
        this.ingredients.addLiquidImpulse(targetVessel, 0, 0, dt * 1.4);
        this._updateScaleReadout();
        this.recipes.refreshDisplays();
      }

      if (grp.brewTime >= 22.0 || grp.yieldGrams >= 36.0) {
        grp.brewing = false;
        if (pf) {
          pf.spent = true;
          this.equip.updatePortafilterBed(pf);
        }
        this.ingredients.hidePourStream();
        this.hud?.notify('Double Shot Ready (36.0g)', 'Volumetric stop complete — siap disajikan!', 'success', 2.4);
      }
    }
    if (!anyBrew && !this.isHolding) {
      this.audio.setLoop('brew', false);
    }
  }

  _buildToolCardInfo(hover, ctxPrompt) {
    if (!hover || this.orbitActive || this.uiModalOpen) return null;
    const { data, hit } = hover;
    const worldPos = hit.point.clone();

    if (data.kind === 'portafilter') {
      const pf = data.entity;
      const stateText = pf.spent ? 'Spent wet puck (Knock out)' : (pf.doseGrams > 0 ? `Dose: ${pf.doseGrams.toFixed(1)}g • Tamp: ${Math.round(pf.tampProgress * 100)}%` : 'Empty 58mm basket');
      return {
        title: pf.label,
        status: stateText,
        action: ctxPrompt.label,
        progress: pf.tampProgress > 0 ? pf.tampProgress : Math.min(1, pf.doseGrams / 18.5),
        tone: pf.spent ? 'warn' : (pf.tampProgress >= 1 ? 'success' : 'info'),
        yOffset: 0.14,
      };
    }
    if (data.kind === 'grinder_hold') {
      const pf = this.equip.grinder.forkSocket.occupant;
      const g = pf ? pf.doseGrams : 0;
      return {
        title: 'Hopper Burr Grinder',
        status: pf ? `${this.equip.activeBeanName} • ${g.toFixed(1)}g / 18.5g` : 'No portafilter on fork',
        action: ctxPrompt.label,
        progress: Math.min(1, g / 18.5),
        tone: g >= 17.8 && g <= 19.5 ? 'success' : 'hold',
        yOffset: 0.18,
      };
    }
    if (data.kind === 'pitcher') {
      const p = data.entity;
      return {
        title: p.label,
        status: p.fill > 0.02 ? `${(p.milkType || 'milk').toUpperCase()} • ${p.tempC.toFixed(0)}°C • Foam ${Math.round(p.foamAmount * 100)}%` : 'Empty stainless pitcher',
        action: ctxPrompt.label,
        progress: p.foamAmount > 0 ? p.foamAmount : p.fill,
        tone: p.tempC >= 60 ? 'success' : 'info',
        yOffset: 0.16,
      };
    }
    if (data.kind === 'steam_valve') {
      const p = this.equip.machine.steamSocket.occupant;
      return {
        title: 'Articulated Steam Wand',
        status: p ? `Pitcher: ${p.tempC.toFixed(0)}°C • Foam ${Math.round(p.foamAmount * 100)}%` : 'Place pitcher on Steam Pad below',
        action: ctxPrompt.label,
        progress: p ? Math.min(1, (p.tempC - 6) / 58) : 0,
        tone: p && p.tempC >= 60 ? 'success' : 'hold',
        yOffset: 0.14,
      };
    }
    if (data.kind === 'vessel' || data.kind === 'foam_surface') {
      const v = data.vessel ?? data.entity;
      const c = v.contents;
      const parts = [];
      if (c.baseSauce) parts.push(c.baseSauce);
      if (c.hasIce) parts.push('ice');
      if (c.milkType) parts.push(c.milkType);
      if (c.espressoGrams > 1) parts.push(`${c.espressoGrams.toFixed(0)}g esp`);
      if (c.foamAmount > 0.04) parts.push(c.foamType || 'foam');
      return {
        title: v.label,
        status: parts.length ? parts.join(' • ') : 'Clean vessel',
        action: ctxPrompt.label,
        progress: Math.min(1, (c.espressoGrams / 36 + c.milkAmount) * 0.6),
        tone: 'info',
        yOffset: 0.16,
      };
    }
    if (data.kind === 'toggle_brew') {
      const grp = this.equip.machine.groups[data.groupIndex];
      return {
        title: `Group Head ${data.groupIndex + 1} (93.5°C)`,
        status: grp.brewing ? `Extracting: ${grp.yieldGrams.toFixed(1)}g (${grp.brewTime.toFixed(1)}s)` : (grp.groupSocket.occupant ? 'Portafilter locked — Ready' : 'Lock portafilter to brew'),
        action: ctxPrompt.label,
        progress: grp.brewing ? Math.min(1, grp.yieldGrams / 36) : 0,
        tone: grp.brewing ? 'hold' : 'info',
        yOffset: 0.14,
      };
    }
    if (data.kind === 'pos_accept') {
      const t = this.recipes.activeTicket;
      return {
        title: this.recipes.orderAccepted ? `Active Order: ${t.name}` : `Pesanan Masuk: ${t.name}`,
        status: this.recipes.orderAccepted ? t.subtitle : 'Tap layar POS Tablet untuk terima & cetak tiket',
        action: this.recipes.orderAccepted ? 'Order Printed' : 'TAP: TERIMA PESANAN',
        progress: this.recipes.orderAccepted ? 1 : 0,
        tone: this.recipes.orderAccepted ? 'info' : 'success',
        yOffset: 0.14,
      };
    }
    if (data.kind === 'grab_tool' || data.kind === 'select_bean' || data.kind === 'ring_bell' || data.kind === 'toggle_cryo' || data.kind === 'toggle_fridge') {
      return {
        title: data.beanName || (data.toolId ? data.toolId.replace(/_/g, ' ').toUpperCase() : 'Station Control'),
        status: ctxPrompt.holdKind ? 'Continuous Hold Action' : 'Interactive Equipment',
        action: ctxPrompt.label,
        progress: 0,
        tone: 'info',
        yOffset: 0.14,
      };
    }
    return null;
  }

  _hoverKey(hover) {
    if (!hover) return null;
    const d = hover.data;
    return `${d.kind}:${d.toolId ?? d.entity?.id ?? d.socket?.id ?? d.hotspotIndex ?? d.groupIndex ?? ''}:${d.beanId ?? ''}:${this.held?.id ?? ''}`;
  }

  update(dt, time) {
    const isXR = this.renderer.xr.isPresenting;
    if (isXR && this.cursorActive) {
      this.cursorActive = false;
      if (this.reticleEl) {
        this.reticleEl.style.left = '50%';
        this.reticleEl.style.top = '50%';
      }
    }
    this.vrReticle.visible = isXR && !this.vrControllersConnected && !this.uiModalOpen;
    if (isXR && !this.uiModalOpen) {
      this._pollWebXRInput(dt);
    }

    // 1. Handle Bell Cinematic Showcase Orbit
    if (this.orbitActive) {
      this.orbitAngle += dt * 0.45;
      const center = new THREE.Vector3(2.26, 1.04, 0.16);
      const r = 0.72;
      this.rig.position.set(0, 0, 0);
      this.camera.position.set(
        center.x + Math.sin(this.orbitAngle) * r,
        center.y + 0.32 + Math.sin(this.orbitAngle * 1.5) * 0.06,
        center.z + Math.cos(this.orbitAngle) * r
      );
      this.camera.lookAt(center);
      this.reticleLabelEl.textContent = '2026 SHOWCASE ORBIT • TAP / SPACE TO RETURN';
      this.hud?.hideToolCard();
      return;
    }

    // Smooth Station Hotspot Teleportation, WASD, Floor Walk-Target & Auto-Walk Navigation
    if (this.teleportAnim) {
      const ta = this.teleportAnim;
      ta.elapsed += dt;
      const t = Math.min(1, ta.elapsed / ta.duration);
      const ease = t * (2 - t);
      this.rig.position.lerpVectors(ta.startPos, ta.endPos, ease);
      if (t >= 1) this.teleportAnim = null;
    } else if (!this.uiModalOpen) {
      // Arrow keys rotate camera smoothly
      const lookSpeed = this.softLockActive ? 0.85 : 1.85;
      if (this.keys.has('ArrowLeft')) this.yaw += lookSpeed * dt;
      if (this.keys.has('ArrowRight')) this.yaw -= lookSpeed * dt;
      if (this.keys.has('ArrowUp')) this.pitch = Math.min(1.05, this.pitch + lookSpeed * 0.75 * dt);
      if (this.keys.has('ArrowDown')) this.pitch = Math.max(-1.28, this.pitch - lookSpeed * 0.75 * dt);

      // WASD / Virtual D-Pad behind-bar walking clamped safely inside bar corridor
      let moveF = 0;
      let moveR = 0;
      if (this.keys.has('KeyW')) moveF += 1;
      if (this.keys.has('KeyS')) moveF -= 1;
      if (this.keys.has('KeyD')) moveR += 1;
      if (this.keys.has('KeyA')) moveR -= 1;
      if ((moveF !== 0 || moveR !== 0) && !this.softLockActive) {
        this.walkTargetPos = null;
        this.autoWalk = false;
        const len = Math.hypot(moveF, moveR);
        moveF /= len;
        moveR /= len;
        const speed = 1.75;
        const sinY = Math.sin(this.yaw);
        const cosY = Math.cos(this.yaw);
        const dx = (-sinY * moveF + cosY * moveR) * speed * dt;
        const dz = (-cosY * moveF - sinY * moveR) * speed * dt;
        this.rig.position.x = Math.max(-2.95, Math.min(3.15, this.rig.position.x + dx));
        this.rig.position.z = Math.max(0.62, Math.min(1.52, this.rig.position.z + dz));
      } else if (this.autoWalk && !this.softLockActive) {
        // Hybrid Gaze Auto-Walk (like LabirinMimir!)
        const speed = 1.25;
        const sinY = Math.sin(this.yaw);
        const cosY = Math.cos(this.yaw);
        this.rig.position.x = Math.max(-2.95, Math.min(3.15, this.rig.position.x - sinY * speed * dt));
        this.rig.position.z = Math.max(0.62, Math.min(1.52, this.rig.position.z - cosY * speed * dt));
      } else if (this.walkTargetPos && !this.softLockActive) {
        // Floor Click / Gaze Target Glide Walk
        const dx = this.walkTargetPos.x - this.rig.position.x;
        const dz = this.walkTargetPos.z - this.rig.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.06) {
          this.walkTargetPos = null;
        } else {
          const step = Math.min(dist, 1.95 * dt);
          this.rig.position.x = Math.max(-2.95, Math.min(3.15, this.rig.position.x + (dx / dist) * step));
          this.rig.position.z = Math.max(0.62, Math.min(1.52, this.rig.position.z + (dz / dist) * step));
        }
      }
    }

    // Keep underfoot Auto-Walk ring centered on player's feet
    if (this.world.walkToggleRingMesh) {
      this.world.walkToggleRingMesh.position.set(this.rig.position.x, 0.018, this.rig.position.z);
    }

    // 3. Apply Desktop/Mobile Camera Look & Cup-Focus Soft Lock
    if (!isXR) {
      this.camera.position.set(0, 1.62, 0);
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.yaw;
      this.camera.rotation.x = this.pitch;
      const targetFov = this.softLockActive ? 36 : this.softLockBaseFov;
      if (Math.abs(this.camera.fov - targetFov) > 0.1) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 10);
        this.camera.updateProjectionMatrix();
      }
    }

    // 4. Held Item Spring Pickup, Wrist Inertia Sway, & Pour Tilt
    const dYaw = this.yaw - this.prevYaw;
    const dPitch = this.pitch - this.prevPitch;
    this.prevYaw = this.yaw;
    this.prevPitch = this.pitch;
    this.handLagX = this.handLagX * 0.84 - Math.max(-0.08, Math.min(0.08, dYaw)) * 0.35;
    this.handLagY = this.handLagY * 0.84 - Math.max(-0.08, Math.min(0.08, dPitch)) * 0.35;

    if (this.held) {
      if (this.held.kind === 'vessel' && (Math.abs(dYaw) > 0.002 || Math.abs(dPitch) > 0.002)) {
        this.ingredients.addLiquidImpulse(this.held, -dYaw * 2.5, dPitch * 2.5, 0);
      }
      if (this.activeHoldAction !== 'pour_to_vessel' && this.activeHoldAction !== 'pour_to_pitcher') {
        this.pourTilt = Math.max(0, this.pourTilt - dt * 4.5);
      }
      if (this.pickupAnim) {
        this.pickupAnim.elapsed += dt;
        const p = Math.min(1, this.pickupAnim.elapsed / this.pickupAnim.duration);
        const s = 1 - Math.pow(1 - p, 3);
        this.held.mesh.position.lerpVectors(this.pickupAnim.startPos, new THREE.Vector3(0, 0, 0), s);
        this.held.mesh.rotation.set((1 - s) * 0.22, (1 - s) * -0.35, (1 - s) * 0.15);
        if (p >= 1) this.pickupAnim = null;
      } else if (!this.isHolding || (this.activeHoldAction !== 'wdt' && this.activeHoldAction !== 'etch')) {
        this.held.mesh.position.x = Math.sin(time * 1.6) * 0.003 + this.handLagX;
        this.held.mesh.position.y = Math.cos(time * 2.2) * 0.003 + this.handLagY;
        this.held.mesh.rotation.x = -this.pourTilt * 0.9 + this.handLagY * 1.8;
        this.held.mesh.rotation.y = this.handLagX * 2.2;
        this.held.mesh.rotation.z = this.pourTilt * 0.35;
      }
    } else {
      this.pickupAnim = null;
    }

    // 5. Highlight valid Work Sockets when carrying a vessel/portafilter
    for (const sock of this.world.workSockets) {
      const valid = this.held && !sock.occupant && sock.accepts.includes(this.held.kind);
      sock.ringMat.opacity = valid ? (0.48 + 0.3 * Math.sin(time * 5)) : 0.0;
    }

    // 6. Raycast & Context Reticle HUD
    const hover = this._raycastInteractive();
    this.activeHover = hover;
    if (this.world.floorWalkCursorMesh) {
      if (hover?.data?.kind === 'walk_floor' && hover.hit?.point && !this.uiModalOpen) {
        this.world.floorWalkCursorMesh.visible = true;
        this.world.floorWalkCursorMesh.position.set(
          Math.max(-2.95, Math.min(3.15, hover.hit.point.x)),
          0.015,
          Math.max(0.62, Math.min(1.52, hover.hit.point.z))
        );
      } else {
        this.world.floorWalkCursorMesh.visible = false;
      }
    }
    const ctxPrompt = this._resolveContextPrompt(hover);

    // Check OnHold threshold (> 0.25s), avoiding accidental hold while drag-looking
    if (this.pointerDown && !this.isHolding && (performance.now() - this.downTime) >= 250 && (this.pointerLocked || this.dragDist < 10)) {
      this._beginHold(ctxPrompt, hover);
    }

    // Smart Point-to-Act / Gaze-Dwell (default ON, 0.45s) — point directly without clicking or tapping!
    let dwellPct = 0;
    const hoverKey = this._hoverKey(hover);
    const hoveredEntity = hover?.data?.entity ?? null;
    const hoveredEntityId = hoveredEntity?.id ?? null;
    const nowMs = performance.now();
    if (this.justPlacedEntityId && hoveredEntityId !== this.justPlacedEntityId) {
      this.justPlacedEntityId = null;
    }
    if (this.justPlacedLock && (nowMs >= this.justPlacedLock.until || (hoveredEntityId && hoveredEntityId !== this.justPlacedLock.entityId))) {
      this.justPlacedLock = null;
    }
    if (this.justPickedFromSocket && nowMs >= this.justPickedFromSocket.until) {
      this.justPickedFromSocket = null;
    }
    if (this.dwellCompletedKey && hoverKey !== this.dwellCompletedKey) {
      this.dwellCompletedKey = null;
    }
    // Guard against accidentally re-lifting a freshly placed vessel/PF, re-dropping onto same socket, or lifting mid-brew
    const activelyBrewingIntoHover = !!(
      hoveredEntity?.kind === 'vessel' &&
      this.equip?.machine?.groups?.some((g) => g.brewing && g.dripSocket?.occupant === hoveredEntity)
    );
    const inJustPlacedWindow = !!(
      !ctxPrompt.holdKind &&
      !(this.held?.isTool) &&
      hoveredEntityId &&
      this.justPlacedLock &&
      hoveredEntityId === this.justPlacedLock.entityId &&
      nowMs < this.justPlacedLock.until
    );
    const inJustPickedSocketWindow = !!(
      this.held &&
      hover?.data?.kind === 'work_socket' &&
      this.justPickedFromSocket &&
      hover.data.socket.id === this.justPickedFromSocket.socketId &&
      nowMs < this.justPickedFromSocket.until
    );
    const skipJustPlaced = inJustPlacedWindow || inJustPickedSocketWindow || activelyBrewingIntoHover;
    const skipCompleted = !!(this.dwellCompletedKey && hoverKey === this.dwellCompletedKey);
    const skipFloorDwell = hover?.data?.kind === 'walk_floor' || hover?.data?.kind === 'trash_bin';

    if (this.gazeDwellEnabled && hover && !this.pointerDown && !this.uiModalOpen && !skipJustPlaced && !skipCompleted && !skipFloorDwell) {
      if (this.autoHoldLocked && hoverKey === this.autoHoldTargetKey) {
        dwellPct = 1;
      } else {
        if (this.autoHoldLocked && hoverKey !== this.autoHoldTargetKey) {
          this.autoHoldLocked = false;
          this._stopHoldActions();
        }
        // Slower deliberate dwell when lifting an entity already docked on a machine/grinder socket
        const dockedInMachine = !!(
          !this.held &&
          hoveredEntity?.currentSocket &&
          /^(drip|group|grinder)_/.test(hoveredEntity.currentSocket.id)
        );
        const effectiveDwellDelay = dockedInMachine ? 0.72 : this.dwellDelay;
        if (hoverKey === this.dwellTargetKey) {
          this.dwellTimer += dt;
          dwellPct = Math.min(1, this.dwellTimer / effectiveDwellDelay);
          if (this.dwellTimer >= effectiveDwellDelay) {
            this.dwellTimer = 0;
            if (ctxPrompt.holdKind) {
              this.autoHoldLocked = true;
              this.autoHoldTargetKey = hoverKey;
              this._beginHold(ctxPrompt, hover);
            } else {
              this.dwellCompletedKey = hoverKey;
              this.triggerOnTap();
            }
          }
        } else {
          this.dwellTargetKey = hoverKey;
          this.dwellTimer = 0;
        }
      }
    } else {
      if (this.autoHoldLocked && hoverKey !== this.autoHoldTargetKey) {
        this.autoHoldLocked = false;
        this._stopHoldActions();
      }
      this.dwellTargetKey = null;
      this.dwellTimer = 0;
    }

    // Reset rinser star height if not rinsing
    if (this.activeHoldAction !== 'rinser' && this.world.animatedParts.rinserStar) {
      this.world.animatedParts.rinserStar.position.y = 0.014;
    }

    // Tick Continuous Holds & Espresso Machine Brewing
    if (this.isHolding) this._tickHold(dt, time);
    this._tickBrewGroups(dt, time);

    const cardInfo = this._buildToolCardInfo(hover, ctxPrompt);

    // Update Center Reticle Visuals & Unified Non-Blocking Context Pill (Mono)
    this.hud?.setHoverActive(!!hover);
    this.reticleLabelEl.textContent = ctxPrompt.label;
    const pillColor = this.autoHoldLocked ? '#72d4ff' : ctxPrompt.color;
    this.reticleEl.style.setProperty('--reticle-color', pillColor);
    const arcOffset = 100 - Math.round((this.isHolding ? 1 : dwellPct) * 100);
    this.reticleRingEl.style.strokeDashoffset = String(arcOffset);
    this.vrRingMat.color.set(this.autoHoldLocked ? 0x72d4ff : ctxPrompt.color);

    if (this.reticleMetaEl) {
      const showMeta = cardInfo && cardInfo.status && cardInfo.status !== 'Interactive Equipment' && cardInfo.status !== 'Continuous Hold Action';
      this.reticleMetaEl.textContent = ctxPrompt.meta || (showMeta ? cardInfo.status : '');
    }
    if (this.reticleBarEl && this.reticleBarFillEl) {
      const prog = cardInfo?.progress ?? 0;
      const showBar = prog > 0.01;
      this.reticleBarEl.classList.toggle('hidden', !showBar);
      if (showBar) this.reticleBarFillEl.style.width = `${Math.round(Math.min(1, prog) * 100)}%`;
    }
    if (this.reticlePillEl) {
      const hasText = Boolean(ctxPrompt.label || this.reticleMetaEl?.textContent);
      this.reticlePillEl.classList.toggle('empty', !hasText);
    }

    // Update Bottom Anti-Slop HUD Strip & Telemetry
    if (this.keyActionTextEl) {
      this.keyActionTextEl.textContent = ctxPrompt.label || 'Aim at bar tool';
    }
    if (this.slotHandEl) {
      const heldName = this.held ? (this.held.label || this.held.id || 'Item') : 'Empty';
      const shortName = heldName.length > 13 ? `${heldName.slice(0, 12)}…` : heldName;
      this.slotHandEl.innerHTML = `Hand<br/>${shortName}`;
    }
    this._syncSlotHotspotUI();
    if (this.telemetryPillEl) {
      const pf = this.equip.grinder?.forkSocket?.occupant || this.equip.machine?.groups?.[0]?.groupSocket?.occupant;
      const pitcher = this.equip.machine?.steamSocket?.occupant || (this.held?.kind === 'pitcher' ? this.held : null);
      const scaleOccupant = this.equip.machine?.groups?.[0]?.dripSocket?.occupant
        || this.world.workSockets.find((s) => s.id === 'drip_0')?.occupant;
      if (this.activeHoldAction === 'grind' || pf) {
        const g = (pf?.doseGrams || 0).toFixed(1);
        this.telemetryPillEl.textContent = `Grinder: ${g}g / 18.5g • ${pf?.tamped ? 'Tamped' : pf?.wdtMixed ? 'WDT Ready' : 'Needs WDT & Tamp'}`;
      } else if (this.activeHoldAction === 'steam' || pitcher) {
        const temp = Math.round(pitcher?.tempC ?? 8);
        const zone = temp >= 58 && temp <= 66 ? 'Ideal Silky' : temp > 66 ? 'Too hot' : 'Cold';
        this.telemetryPillEl.textContent = `Pitcher: ${temp}°C (${zone}) • Foam ${Math.round((pitcher?.foamRatio || 0) * 100)}%`;
      } else if (scaleOccupant?.layers) {
        const l = scaleOccupant.layers;
        this.telemetryPillEl.textContent = `Scale ${scaleOccupant.label}: Espresso ${l.espresso.toFixed(2)} • Milk ${l.milk.toFixed(2)} • Ice ${l.ice ? 'Yes' : 'No'}`;
      } else {
        const hs = STATION_HOTSPOTS[this.activeHotspot];
        this.telemetryPillEl.textContent = `93.5°C · 9.0 bar · ${hs?.name || 'Espresso bar'}`;
      }
    }

    if (isXR && cardInfo && hover) {
      this.hud?.showToolCard(hover.hit.point, cardInfo);
    } else {
      this.hud?.hideToolCard();
    }
  }
}
