import AFRAME from 'aframe';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

let registered = false;

function createTrashSignTexture(topMode = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = topMode ? 128 : 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#18191c';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#e0644a';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);

  if (topMode) {
    ctx.fillStyle = '#ff987c';
    ctx.font = 'bold 34px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TRASH / BUANG', 128, 58);
    ctx.fillStyle = '#d4d6dc';
    ctx.font = '600 22px Inter, system-ui, sans-serif';
    ctx.fillText('TAP UNTUK RESET', 128, 96);
  } else {
    // Simple crisp waste bin icon
    ctx.strokeStyle = '#ff987c';
    ctx.fillStyle = '#ff987c';
    ctx.lineWidth = 5;
    ctx.fillRect(102, 22, 52, 7);
    ctx.fillRect(118, 14, 20, 8);
    ctx.beginPath();
    ctx.moveTo(106, 33);
    ctx.lineTo(112, 76);
    ctx.lineTo(144, 76);
    ctx.lineTo(150, 33);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(120, 42);
    ctx.lineTo(122, 68);
    ctx.moveTo(136, 42);
    ctx.lineTo(134, 68);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TRASH', 128, 114);
    ctx.fillStyle = '#f2b95c';
    ctx.font = 'bold 20px Inter, system-ui, sans-serif';
    ctx.fillText('BUANG / RESET', 128, 142);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function registerBaristaAFrameComponents({ onMountEngine }) {
  if (registered) return;
  registered = true;

  // 1. Main A-Frame ECS host component wrapping the Three.js Barista Simulator
  AFRAME.registerComponent('barista-engine', {
    init() {
      this.mounted = false;
      this.runtime = null;
      const sceneEl = this.el;

      const tryMount = () => {
        if (this.mounted) return;
        const renderer = sceneEl.renderer;
        const playerEl = sceneEl.querySelector('#player');
        const cameraEl = sceneEl.querySelector('#camera');
        const camera = cameraEl?.getObject3D('camera') || sceneEl.camera;
        if (!renderer || !camera || !playerEl) return;

        this.mounted = true;
        const scene = sceneEl.object3D;
        const origRender = renderer.render.bind(renderer);

        this.runtime = onMountEngine({
          sceneEl,
          scene,
          renderer,
          playerRig: playerEl.object3D,
          camera,
          playerEl,
          cameraEl,
          origRender,
        });

        // Attach trash bin A-Frame entity to WorldBuilder interactives once mounted
        const trashEl = sceneEl.querySelector('#barista-trash-bin');
        if (trashEl?.components?.['barista-trash-bin'] && this.runtime?.world) {
          trashEl.components['barista-trash-bin'].attachToWorld(this.runtime.world);
        }

        // Intercept A-Frame's main scene pass only when Split-Screen Stereo VR is enabled
        renderer.render = (sc, cam) => {
          if (sc === scene && cam === camera && this.runtime?.renderStereoIfActive?.(origRender)) {
            return;
          }
          return origRender(sc, cam);
        };
      };

      if (sceneEl.hasLoaded && sceneEl.camera && sceneEl.renderer) {
        tryMount();
      } else {
        sceneEl.addEventListener('loaded', tryMount, { once: true });
        sceneEl.addEventListener('camera-set-active', tryMount, { once: true });
      }
    },

    tick(timeMs, timeDeltaMs) {
      if (!this.runtime) return;
      const dt = Math.min((timeDeltaMs || 16.67) / 1000, 0.05);
      this.runtime.tick(dt, (timeMs || 0) / 1000);
    },
  });

  // 2. SHINECON / Standard Bluetooth Gamepad A-Frame Component (adapted from kampus A-Frame Controller)
  AFRAME.registerComponent('shinecon-controller', {
    schema: {
      speed: { type: 'number', default: 1.85 },
      acceleration: { type: 'number', default: 10 },
      friction: { type: 'number', default: 8 },
      deadzone: { type: 'number', default: 0.18 },
    },

    init() {
      this.velocityX = 0;
      this.velocityZ = 0;
      this.previousButtons = [];
      this.triggerHeld = false;
      this._onConnected = (e) => console.info('[A-Frame SHINECON] Controller connected:', e.gamepad?.id);
      this._onDisconnected = () => {
        this.previousButtons = [];
        this.triggerHeld = false;
      };
      window.addEventListener('gamepadconnected', this._onConnected);
      window.addEventListener('gamepaddisconnected', this._onDisconnected);
    },

    remove() {
      window.removeEventListener('gamepadconnected', this._onConnected);
      window.removeEventListener('gamepaddisconnected', this._onDisconnected);
    },

    _getController() {
      const pads = navigator.getGamepads?.() || [];
      for (const pad of pads) {
        if (pad && pad.connected) return pad;
      }
      return null;
    },

    tick(timeMs, timeDeltaMs) {
      const engine = this.el.sceneEl?.components?.['barista-engine']?.runtime;
      if (!engine || engine.renderer?.xr?.isPresenting) return;
      const reticle = engine.reticle;
      if (!reticle || reticle.uiModalOpen || reticle.orbitActive) return;

      const dt = Math.min((timeDeltaMs || 16.67) / 1000, 0.05);
      const pad = this._getController();
      const s = this.data;

      if (!pad) {
        const damp = Math.exp(-s.friction * dt);
        this.velocityX *= damp;
        this.velocityZ *= damp;
        return;
      }

      // Left stick movement with SHINECON inverted-axis correction & deadzone
      let x = -(pad.axes[0] || 0);
      let y = -(pad.axes[1] || 0);
      if (Math.abs(x) < s.deadzone) x = 0;
      if (Math.abs(y) < s.deadzone) y = 0;
      const mag = Math.hypot(x, y);
      if (mag > 1) {
        x /= mag;
        y /= mag;
      }

      if ((x !== 0 || y !== 0) && !reticle.softLockActive) {
        reticle.walkTargetPos = null;
        reticle.autoWalk = false;
        const sinY = Math.sin(reticle.yaw);
        const cosY = Math.cos(reticle.yaw);
        const desiredX = (-sinY * y - cosY * x) * s.speed;
        const desiredZ = (-cosY * y + sinY * x) * s.speed;
        const blend = 1 - Math.exp(-s.acceleration * dt);
        this.velocityX += (desiredX - this.velocityX) * blend;
        this.velocityZ += (desiredZ - this.velocityZ) * blend;
      } else {
        const damp = Math.exp(-s.friction * dt);
        this.velocityX *= damp;
        this.velocityZ *= damp;
      }

      if (Math.abs(this.velocityX) > 0.001 || Math.abs(this.velocityZ) > 0.001) {
        const pos = this.el.object3D.position;
        pos.x = Math.max(-2.95, Math.min(3.15, pos.x + this.velocityX * dt));
        pos.z = Math.max(0.62, Math.min(1.52, pos.z + this.velocityZ * dt));
      }

      // Optional right stick camera look
      const rx = Math.abs(pad.axes[2] || 0) >= s.deadzone ? pad.axes[2] : 0;
      const ry = Math.abs(pad.axes[3] || 0) >= s.deadzone ? pad.axes[3] : 0;
      if (rx !== 0 || ry !== 0) {
        reticle.yaw -= rx * 1.9 * dt;
        reticle.pitch = Math.max(-1.28, Math.min(1.05, reticle.pitch - ry * 1.45 * dt));
      }

      const isPressed = (idx) => !!(pad.buttons[idx]?.pressed);
      const justPressed = (idx) => isPressed(idx) && !this.previousButtons[idx];

      // Button 0 (A / OK / Trigger): Tap or Hold interaction
      const actNow = isPressed(0) || isPressed(7);
      if (actNow && !this.triggerHeld) {
        this.triggerHeld = true;
        engine.audio?.unlock();
        reticle._onTriggerDown();
      } else if (!actNow && this.triggerHeld) {
        this.triggerHeld = false;
        reticle._onTriggerUp();
      }

      // Button 1 (B): Return held tool home
      if (justPressed(1) && reticle.held?.isTool) {
        reticle._returnHeldToolHome();
        engine.audio?.playPlace('metal');
      }
      // Button 2 (X): Cycle station hotspot (1..4)
      if (justPressed(2)) {
        reticle.teleportToHotspot((reticle.activeHotspot + 1) % 4);
      }
      // Button 3 (Y): Toggle Split-Screen Stereo VR
      if (justPressed(3)) {
        reticle.onToggleStereo?.();
      }

      this.previousButtons = pad.buttons.map((b) => !!b.pressed);
    },
  });

  // 3. A-Frame Interactive Floor Pedal Trash / Waste Disposal Bin
  AFRAME.registerComponent('barista-trash-bin', {
    schema: {
      x: { type: 'number', default: 0.68 },
      y: { type: 'number', default: 0.0 },
      z: { type: 'number', default: 0.53 },
    },

    init() {
      this.lidAngle = 0;
      this.openTimer = 0;
      this.worldAttached = false;

      const root = new THREE.Group();
      root.name = 'BaristaTrashBin';

      const steelMat = new THREE.MeshStandardMaterial({
        color: 0xb7bdc6,
        metalness: 0.78,
        roughness: 0.30,
      });
      const darkMat = new THREE.MeshStandardMaterial({
        color: 0x1c1f24,
        metalness: 0.25,
        roughness: 0.68,
      });
      const rimAccentMat = new THREE.MeshStandardMaterial({
        color: 0xd95f43,
        metalness: 0.2,
        roughness: 0.45,
      });

      // Rubber base plinth
      const base = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.04, 0.26, 2, 0.01), darkMat);
      base.position.y = 0.02;
      root.add(base);

      // Chrome foot pedal at front bottom
      const pedal = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.018, 0.06, 2, 0.005), steelMat);
      pedal.position.set(0, 0.042, 0.14);
      root.add(pedal);

      // Main stainless bin body
      const body = new THREE.Mesh(new RoundedBoxGeometry(0.30, 0.54, 0.24, 3, 0.028), steelMat);
      body.position.y = 0.31;
      body.receiveShadow = true;
      root.add(body);

      // Dark waste cavity liner at top opening
      const cavity = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.18), new THREE.MeshBasicMaterial({ color: 0x0b0c0e }));
      cavity.position.y = 0.565;
      root.add(cavity);

      // Subtle red-amber collar strip near top rim so players spot the disposal bin easily
      const collar = new THREE.Mesh(new RoundedBoxGeometry(0.308, 0.022, 0.248, 2, 0.008), rimAccentMat);
      collar.position.y = 0.575;
      root.add(collar);

      // Hinged lid pivot at rear top edge
      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, 0.588, -0.11);
      const lidMesh = new THREE.Mesh(new RoundedBoxGeometry(0.31, 0.048, 0.25, 2, 0.014), darkMat);
      lidMesh.position.set(0, 0.022, 0.11);
      lidPivot.add(lidMesh);

      const topSign = new THREE.Mesh(
        new THREE.PlaneGeometry(0.22, 0.11),
        new THREE.MeshBasicMaterial({ map: createTrashSignTexture(true) })
      );
      topSign.rotation.x = -Math.PI / 2;
      topSign.position.set(0, 0.047, 0.11);
      lidPivot.add(topSign);
      root.add(lidPivot);
      this.lidPivot = lidPivot;

      // High-contrast front plaque ("TRASH / BUANG")
      const frontSign = new THREE.Mesh(
        new THREE.PlaneGeometry(0.22, 0.14),
        new THREE.MeshBasicMaterial({ map: createTrashSignTexture(false) })
      );
      frontSign.position.set(0, 0.38, 0.123);
      root.add(frontSign);

      // Generous invisible hitbox for effortless reticle/VR targeting
      const hitBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.68, 0.32),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
      );
      hitBox.position.set(0, 0.34, 0.02);
      root.add(hitBox);
      this.hitBox = hitBox;
      this.bodyMesh = body;
      this.lidMesh = lidMesh;

      this.el.object3D.position.set(this.data.x, this.data.y, this.data.z);
      this.el.setObject3D('mesh', root);

      // If engine is already mounted, attach immediately
      const engine = this.el.sceneEl?.components?.['barista-engine']?.runtime;
      if (engine?.world) {
        this.attachToWorld(engine.world);
      }
    },

    attachToWorld(world) {
      if (this.worldAttached || !world) return;
      this.worldAttached = true;
      const meta = {
        kind: 'trash_bin',
        label: 'TAP: BUANG ISI GELAS / ALAT KE TONG SAMPAH',
      };
      world.registerInteractive(this.hitBox, meta);
      world.registerInteractive(this.bodyMesh, meta);
      world.registerInteractive(this.lidMesh, meta);
      world.animatedParts.trashBin = this;
    },

    triggerOpen(duration = 1.35) {
      this.openTimer = Math.max(this.openTimer, duration);
    },

    tick(timeMs, timeDeltaMs) {
      if (!this.lidPivot) return;
      const dt = Math.min((timeDeltaMs || 16.67) / 1000, 0.05);
      if (this.openTimer > 0) {
        this.openTimer = Math.max(0, this.openTimer - dt);
      }
      const targetAngle = this.openTimer > 0 ? -0.92 : 0;
      this.lidAngle += (targetAngle - this.lidAngle) * Math.min(1, dt * 12);
      this.lidPivot.rotation.x = this.lidAngle;
    },
  });

  // 4. Semantic A-Frame Entity syncing current Step Guidance metadata into DOM
  AFRAME.registerComponent('barista-step-beacon', {
    schema: {
      step: { type: 'string', default: 'POS' },
      total: { type: 'number', default: 3 },
      label: { type: 'string', default: '' },
    },

    init() {
      this._lastSig = '';
    },

    syncGuidance(guide) {
      if (!guide?.pos) {
        if (this._lastSig !== 'hidden') {
          this._lastSig = 'hidden';
          this.el.setAttribute('visible', false);
        }
        return;
      }
      this.el.object3D.position.copy(guide.pos);
      const badge = guide.stepBadge ?? String(guide.step ?? '');
      const total = guide.totalSteps ?? 0;
      const text = guide.text ?? '';
      const sig = `${badge}|${total}|${text}`;
      if (sig !== this._lastSig) {
        this._lastSig = sig;
        this.el.setAttribute('visible', true);
        this.el.setAttribute('barista-step-beacon', { step: badge, total, label: text });
      }
    },
  });
}
