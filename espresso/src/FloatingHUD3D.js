import * as THREE from 'three';

export class FloatingHUD3D {
  constructor(scene, camera) {
    this.scene = scene;
    this.camera = camera;

    // 1. WebXR-only Compact Tool Card (Mono uses compact DOM #reticle-pill so 3D view stays unobstructed)
    this.cardCanvas = document.createElement('canvas');
    this.cardCanvas.width = 440;
    this.cardCanvas.height = 120;
    this.cardTex = new THREE.CanvasTexture(this.cardCanvas);
    this.cardTex.colorSpace = THREE.SRGBColorSpace;

    this.cardMat = new THREE.MeshBasicMaterial({
      map: this.cardTex,
      transparent: true,
      opacity: 0,
      depthTest: false,
      side: THREE.DoubleSide,
    });
    this.cardMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.066), this.cardMat);
    this.cardMesh.renderOrder = 950;
    this.cardMesh.visible = false;
    this.scene.add(this.cardMesh);
    this.targetCardPos = new THREE.Vector3();
    this.lastCardSig = '';
    this.cardRequested = false;

    // 2. Camera-attached 3D Toast Pill (visible in WebXR VR + mirrors DOM #toast in Mono)
    this.toastCanvas = document.createElement('canvas');
    this.toastCanvas.width = 560;
    this.toastCanvas.height = 84;
    this.toastTex = new THREE.CanvasTexture(this.toastCanvas);
    this.toastTex.colorSpace = THREE.SRGBColorSpace;
    this.toastMat = new THREE.MeshBasicMaterial({
      map: this.toastTex,
      transparent: true,
      opacity: 0,
      depthTest: false,
    });
    this.toastMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.054), this.toastMat);
    this.toastMesh.position.set(0, -0.18, -0.78);
    this.toastMesh.renderOrder = 960;
    this.toastMesh.visible = false;
    this.camera.add(this.toastMesh);

    this.domToastEl = document.getElementById('toast');
    this.toastTimer = 0;

    // 3. 3D Floating Guidance Arrow pointing to the next step target
    this.guideGroup = new THREE.Group();
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xe7b96b,
      emissive: 0xd99b38,
      emissiveIntensity: 0.6,
      roughness: 0.28,
      metalness: 0.35,
    });
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.036, 16), arrowMat);
    head.rotation.x = Math.PI;
    head.position.y = 0.03;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.032, 12), arrowMat);
    shaft.position.y = 0.062;
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.025, 0.031, 24),
      new THREE.MeshBasicMaterial({ color: 0xe7b96b, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.02;

    this.guideCanvas = document.createElement('canvas');
    this.guideCanvas.width = 440;
    this.guideCanvas.height = 68;
    this.guideTex = new THREE.CanvasTexture(this.guideCanvas);
    this.guideTex.colorSpace = THREE.SRGBColorSpace;
    this.guideBadge = new THREE.Mesh(
      new THREE.PlaneGeometry(0.22, 0.034),
      new THREE.MeshBasicMaterial({ map: this.guideTex, transparent: true, depthTest: false, side: THREE.DoubleSide })
    );
    this.guideBadge.position.y = 0.11;
    this.guideBadge.renderOrder = 940;

    this.guideGroup.add(head, shaft, halo, this.guideBadge);
    this.guideGroup.visible = false;
    this.scene.add(this.guideGroup);
    this.guideTargetPos = new THREE.Vector3();
    this.guidanceEnabled = true;
    this.hoverActive = false;
    this.lastGuideText = '';
    this.guideTime = 0;
    this.guideShowTimer = 4.2;
    this.guideIdleTimer = 0;
    this.arrowMat = arrowMat;
    this.haloMat = halo.material;
    this.guideBadgeMat = this.guideBadge.material;
    this.arrowMat.transparent = true;
  }

  setHoverActive(active) {
    this.hoverActive = !!active;
  }

  pulseGuidance(seconds = 3.8) {
    this.guideShowTimer = Math.max(this.guideShowTimer, seconds);
    this.guideIdleTimer = 0;
  }

  setGuidance(worldPos, text) {
    if (!worldPos || !this.guidanceEnabled) {
      this.guideGroup.visible = false;
      return;
    }
    const moved = worldPos.distanceTo(this.guideTargetPos) > 0.14;
    if ((text && text !== this.lastGuideText) || moved) {
      this.guideShowTimer = 3.8;
      this.guideIdleTimer = 0;
    }
    this.guideTargetPos.copy(worldPos);
    if (text && text !== this.lastGuideText) {
      this.lastGuideText = text;
      const ctx = this.guideCanvas.getContext('2d');
      ctx.clearRect(0, 0, 440, 68);
      this._roundRect(ctx, 2, 2, 436, 64, 14);
      ctx.fillStyle = 'rgba(25, 25, 24, 0.94)';
      ctx.fill();
      ctx.strokeStyle = '#494844';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#e7b96b';
      ctx.beginPath();
      ctx.arc(26, 34, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = '#eeeeec';
      ctx.font = '500 22px Inter, system-ui, sans-serif';
      ctx.fillText(text.slice(0, 32), 44, 42);
      this.guideTex.needsUpdate = true;
    }
  }

  notify(title, detail = '', tone = 'info', duration = 3.0) {
    this.toastTimer = duration;
    const palette = {
      info: { bg: '#13242e', edge: '#244b5e', fg: '#72d4ff' },
      success: { bg: '#13261b', edge: '#254e36', fg: '#71d696' },
      warn: { bg: '#281f11', edge: '#523b1c', fg: '#f2b95c' },
      error: { bg: '#2c1618', edge: '#57282c', fg: '#f2888d' },
    };
    const p = palette[tone] || palette.info;

    // Bottom-center tactile DOM pill for Mono
    if (this.domToastEl) {
      this.domToastEl.innerHTML = `<strong>${title}</strong>${detail ? `<span>${detail}</span>` : ''}`;
      this.domToastEl.style.setProperty('--toast-bg', p.bg);
      this.domToastEl.style.setProperty('--toast-edge', p.edge);
      this.domToastEl.style.setProperty('--toast-fg', p.fg);
      this.domToastEl.classList.add('show');
    }

    // 3D VR toast pill
    const ctx = this.toastCanvas.getContext('2d');
    const w = 560;
    const h = 84;
    ctx.clearRect(0, 0, w, h);
    this._roundRect(ctx, 2, 2, w - 4, h - 4, 40);
    ctx.fillStyle = p.bg;
    ctx.fill();
    ctx.strokeStyle = p.edge;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = p.fg;
    ctx.font = '500 24px Inter, system-ui, sans-serif';
    ctx.fillText(title, w / 2, detail ? 36 : 50);
    if (detail) {
      ctx.fillStyle = '#b5b3ad';
      ctx.font = '400 18px Inter, system-ui, sans-serif';
      ctx.fillText(detail.slice(0, 48), w / 2, 64);
    }
    this.toastTex.needsUpdate = true;
  }

  showToolCard(worldPos, info) {
    if (!info) {
      this.cardRequested = false;
      this.cardMesh.visible = false;
      return;
    }
    this.cardRequested = true;
    this.targetCardPos.copy(worldPos);
    this.targetCardPos.y += info.yOffset ?? 0.14;

    const p = Math.round((info.progress ?? 0) * 100);
    const sig = `${info.title}|${info.status}|${p}|${info.tone ?? 'info'}`;
    if (sig !== this.lastCardSig) {
      this.lastCardSig = sig;
      this._drawToolCard(info, p / 100);
    }
  }

  hideToolCard() {
    this.cardRequested = false;
    this.cardMesh.visible = false;
  }

  _drawToolCard(info, progress) {
    const ctx = this.cardCanvas.getContext('2d');
    const w = 440;
    const h = 120;
    const accents = {
      info: '#72d4ff',
      success: '#71d696',
      warn: '#f2b95c',
      hold: '#e7b96b',
    };
    const accent = accents[info.tone] || accents.info;

    ctx.clearRect(0, 0, w, h);
    this._roundRect(ctx, 2, 2, w - 4, h - 4, 16);
    ctx.fillStyle = '#191918';
    ctx.fill();
    ctx.strokeStyle = '#3b3a37';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#eeeeec';
    ctx.font = '500 24px Inter, system-ui, sans-serif';
    ctx.fillText((info.title || '').slice(0, 28), 20, 40);

    ctx.fillStyle = '#b5b3ad';
    ctx.font = '400 19px Inter, system-ui, sans-serif';
    ctx.fillText((info.status || '').slice(0, 36), 20, 74);

    if (progress > 0.001) {
      ctx.fillStyle = '#2a2a28';
      this._roundRect(ctx, 20, 94, w - 40, 6, 3);
      ctx.fill();
      ctx.fillStyle = accent;
      this._roundRect(ctx, 20, 94, Math.max(8, (w - 40) * Math.min(1, progress)), 6, 3);
      ctx.fill();
    }

    this.cardTex.needsUpdate = true;
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  update(dt, isXR) {
    this.guideTime += dt;
    if (this.guidanceEnabled && this.lastGuideText) {
      const camWorld = new THREE.Vector3();
      const camDir = new THREE.Vector3();
      this.camera.getWorldPosition(camWorld);
      this.camera.getWorldDirection(camDir);
      const toTarget = this.guideTargetPos.clone().sub(camWorld);
      const dist = toTarget.length();
      const aimDot = dist > 0.01 ? camDir.dot(toTarget.normalize()) : 0;

      if (aimDot > 0.992 && dist < 1.35) {
        this.guideShowTimer = Math.min(this.guideShowTimer, 0.35);
      }
      if (this.guideShowTimer > 0) {
        this.guideShowTimer -= dt;
        this.guideIdleTimer = 0;
        const alpha = Math.min(1, Math.max(0, this.guideShowTimer / 0.75));
        this.arrowMat.opacity = alpha;
        this.haloMat.opacity = 0.65 * alpha;
        // Hide text badge whenever user is hovering an interactive target so UI never overlaps
        this.guideBadge.visible = !this.hoverActive && alpha > 0.04;
        this.guideBadgeMat.opacity = this.hoverActive ? 0 : alpha;
        this.guideGroup.visible = alpha > 0.02;
      } else {
        this.guideGroup.visible = false;
        this.guideIdleTimer += dt;
        if (this.guideIdleTimer > 18.0) {
          this.guideShowTimer = 2.4;
          this.guideIdleTimer = 0;
        }
      }
    } else {
      this.guideGroup.visible = false;
    }

    if (this.guideGroup.visible) {
      if (this.guideGroup.position.lengthSq() === 0) {
        this.guideGroup.position.copy(this.guideTargetPos);
      } else {
        this.guideGroup.position.lerp(this.guideTargetPos, Math.min(1, dt * 8));
      }
      const bob = Math.sin(this.guideTime * 4.5) * 0.01;
      this.guideGroup.children[0].position.y = 0.03 + bob;
      this.guideGroup.children[1].position.y = 0.062 + bob;
      this.guideGroup.children[0].rotation.y += dt * 1.8;
      const s = 1.0 + 0.1 * Math.sin(this.guideTime * 5.0);
      this.guideGroup.children[2].scale.set(s, s, 1);
      const camWorld = new THREE.Vector3();
      this.camera.getWorldPosition(camWorld);
      this.guideBadge.lookAt(camWorld);
    }

    // 3D Floating card strictly reserved for WebXR VR; Mono uses non-blocking #reticle-pill
    this.cardMesh.visible = isXR && this.cardRequested;
    if (this.cardMesh.visible) {
      if (this.cardMesh.position.lengthSq() === 0) {
        this.cardMesh.position.copy(this.targetCardPos);
      } else {
        this.cardMesh.position.lerp(this.targetCardPos, Math.min(1, dt * 16));
      }
      this.cardMat.opacity += (1.0 - this.cardMat.opacity) * Math.min(1, dt * 14);
      const camWorld = new THREE.Vector3();
      this.camera.getWorldPosition(camWorld);
      this.cardMesh.lookAt(camWorld);
    } else {
      this.cardMat.opacity = 0;
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      this.toastMesh.visible = isXR;
      this.toastMat.opacity = Math.min(1, this.toastTimer * 3);
      if (this.toastTimer <= 0) {
        this.toastMesh.visible = false;
        if (this.domToastEl) this.domToastEl.classList.remove('show');
      }
    }
  }
}
