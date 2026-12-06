import * as THREE from 'three';

export const SHOWCASE_TICKETS = [
  {
    id: 'dirty86',
    name: '-86°C Dirty Espresso',
    subtitle: 'Ticket #01 • Cryo Cascade',
    checks: [
      { label: 'Take -86°C milk glass from drawer', test: (v) => v.frosted && v.contents.milkType === 'cryo86' && !v.inCryoDrawer },
      { label: 'Pull double espresso (30-42g)', test: (v) => v.contents.espressoGrams >= 26 },
      { label: 'Serve to Oak Serving Tray', test: (v, onTray) => onTray },
    ],
  },
  {
    id: 'aerocano',
    name: 'Sea-Salt Cold Foam Americano',
    subtitle: 'Ticket #02 • Aerocano Cloud',
    checks: [
      { label: 'Pull espresso in Tall Glass', test: (v) => v.style === 'glass' && !v.frosted && v.contents.espressoGrams >= 24 },
      { label: 'Pour 93°C gooseneck hot water', test: (v) => v.contents.milkType === 'water' },
      { label: 'Top with frothed Sea-Salt Cold Foam', test: (v) => v.contents.foamType === 'seasalt' && v.contents.foamAmount >= 0.08 },
      { label: 'Sprinkle flaky sea-salt & serve', test: (v, onTray) => v.contents.toppings.has('salt') && onTray },
    ],
  },
  {
    id: 'bear_cappuccino',
    name: '3D Foam Sculpture Cappuccino',
    subtitle: 'Ticket #03 • Bear Art & Etching',
    checks: [
      { label: 'Espresso in Ceramic Cup', test: (v) => v.style === 'ceramic' && v.contents.espressoGrams >= 24 },
      { label: 'Pour steamed microfoam', test: (v) => v.contents.foamAmount >= 0.08 && (v.contents.milkType === 'whole' || v.contents.milkType === 'oat') },
      { label: 'Place 3D Bear Foam Sculpture', test: (v) => v.contents.hasBear },
      { label: 'Freehand etch face & serve', test: (v, onTray) => v.contents.hasEtching && onTray },
    ],
  },
  {
    id: 'dubai_pistachio',
    name: 'Dubai Pistachio Latte',
    subtitle: 'Ticket #04 • 3-Band Emerald Layer',
    checks: [
      { label: 'Squeeze Pistachio paste base', test: (v) => v.contents.baseSauce === 'pistachio' },
      { label: 'Layer espresso + microfoam', test: (v) => v.contents.espressoGrams >= 24 && v.contents.foamAmount >= 0.06 },
      { label: 'Sprinkle crushed pistachios & serve', test: (v, onTray) => v.contents.toppings.has('pistachio') && onTray },
    ],
  },
  {
    id: 'pudding_mocha',
    name: 'Jiggly Pudding Mocha',
    subtitle: 'Ticket #05 • 2026 Showstopper',
    checks: [
      { label: 'Drizzle dark chocolate ganache net', test: (v) => v.contents.hasGanacheNet },
      { label: 'Add crystal square ice + milk + espresso', test: (v) => v.contents.hasIce && v.contents.milkAmount >= 0.12 && v.contents.espressoGrams >= 24 },
      { label: 'Top with Whole Caramel Flan Pudding', test: (v) => v.contents.hasPudding },
      { label: 'Biscoff crumbs/cookie & serve', test: (v, onTray) => (v.contents.toppings.has('biscoff') || v.contents.hasBiscoff) && onTray },
    ],
  },
];

export const BONUS_TICKETS = [
  {
    id: 'espresso_tonic',
    name: 'Espresso Tonic Citrus',
    subtitle: 'Sandbox Bonus • Effervescent',
    checks: [
      { label: 'Crystal square ice + Sparkling Tonic', test: (v) => v.contents.hasIce && v.contents.milkType === 'tonic' },
      { label: 'Pull double espresso over tonic', test: (v) => v.contents.espressoGrams >= 24 },
      { label: 'Garnish fresh citrus slice & serve', test: (v, onTray) => v.contents.hasCitrus && onTray },
    ],
  },
  {
    id: 'tiramisu_latte',
    name: 'Tiramisu Mascarpone Latte',
    subtitle: 'Sandbox Bonus • Stencil & Biscuit',
    checks: [
      { label: 'Milk + espresso + Mascarpone cream cap', test: (v) => v.contents.espressoGrams >= 24 && v.contents.foamType === 'mascarpone' },
      { label: 'Dust cocoa stencil + Ladyfinger & serve', test: (v, onTray) => !!v.contents.hasStencil && v.contents.hasLadyfinger && onTray },
    ],
  },
  {
    id: 'ube_latte',
    name: 'Royal Purple Ube Latte',
    subtitle: 'Sandbox Bonus • Velvet Ube',
    checks: [
      { label: 'Royal Ube sauce base + Crystal ice', test: (v) => v.contents.baseSauce === 'ube' && v.contents.hasIce },
      { label: 'Milk + espresso & serve', test: (v, onTray) => v.contents.milkAmount >= 0.12 && v.contents.espressoGrams >= 24 && onTray },
    ],
  },
];

export class RecipeOrderSystem {
  constructor(world, ingredients, audio, floatingHud = null) {
    this.world = world;
    this.ingredients = ingredients;
    this.audio = audio;
    this.hud = floatingHud;

    this.mode = 'showcase'; // 'showcase' | 'sandbox'
    this.ticketIndex = 0;
    this.orderAccepted = false;
    this.completedTicketIds = new Set();
    this.hygieneScore = 0;
    this.trayVessels = [null, null, null, null, null];
    this.lastRenderedSig = '';
    this.onAllCompleted = null;
    const doc = typeof document !== 'undefined' ? document : null;
    this.guideTitleEl = doc?.getElementById('guide-title') ?? null;
    this.guideNextEl = doc?.getElementById('guide-next') ?? null;
    this.ticketBadgeEl = doc?.getElementById('ticket-badge') ?? null;
    this.ticketStepsEl = doc?.getElementById('ticket-steps') ?? null;
    this.shiftProgressEl = doc?.getElementById('shift-progress-text') ?? null;
    this.shiftHygieneEl = doc?.getElementById('shift-hygiene-text') ?? null;
    this.shiftStarEl = doc?.getElementById('shift-star') ?? null;
    this.shiftBarFillEl = doc?.getElementById('shift-bar-fill') ?? null;
  }

  get allTickets() {
    return this.mode === 'showcase' ? SHOWCASE_TICKETS : [...SHOWCASE_TICKETS, ...BONUS_TICKETS];
  }

  get activeTicket() {
    const list = this.allTickets;
    return list[this.ticketIndex % list.length];
  }

  acceptOrder() {
    this.orderAccepted = true;
    this.lastRenderedSig = '';
    this.audio.playGrab();
    this.refreshDisplays(true);
    const t = this.activeTicket;
    this.hud?.notify(`Pesanan Diterima: ${t.name}`, 'Lihat tiket kiri atas & ikuti panah 3D', 'success', 3.4);
    this.hud?.pulseGuidance(4.5);
  }

  toggleMode() {
    this.mode = this.mode === 'showcase' ? 'sandbox' : 'showcase';
    this.ticketIndex = 0;
    this.lastRenderedSig = '';
    this.audio.playGrab();
    this.refreshDisplays(true);
  }

  nextTicket() {
    this.ticketIndex = (this.ticketIndex + 1) % this.allTickets.length;
    this.orderAccepted = true;
    this.lastRenderedSig = '';
    this.audio.playGrab();
    this.refreshDisplays(true);
  }

  clearTray() {
    const traySockets = this.world.workSockets.filter((s) => s.isServingTray);
    for (const sock of traySockets) {
      if (sock.occupant) {
        const v = sock.occupant;
        sock.occupant = null;
        v.currentSocket = null;
        this.ingredients.resetVessel(v);
        // Move vessel back to an empty prep socket or cryo drawer
        const emptyPrep = this.ingredients.prepSockets.find((p) => !p.occupant);
        if (emptyPrep) {
          emptyPrep.occupant = v;
          v.currentSocket = emptyPrep;
          v.mesh.position.copy(emptyPrep.pos);
        } else if (v.frosted) {
          const cryoDrawer = this.world.animatedParts.cryoDrawer.mesh;
          v.inCryoDrawer = true;
          v.mesh.position.set(v.id.endsWith('0') ? -0.11 : 0.11, -0.048, 0.02);
          cryoDrawer.add(v.mesh);
        }
      }
    }
    this.trayVessels = [null, null, null, null, null];
    this.completedTicketIds.clear();
    this.ticketIndex = 0;
    this.orderAccepted = false;
    this.audio.playPlace('ceramic');
    this.refreshDisplays(true);
  }

  recordHygiene(points = 10) {
    this.hygieneScore += points;
    this.refreshDisplays(true);
  }

  onVesselServed(vessel, slotIndex) {
    this.trayVessels[slotIndex] = vessel;
    const t = this.activeTicket;
    const allPass = t.checks.every((c) => c.test(vessel, true));
    if (allPass && !this.completedTicketIds.has(t.id)) {
      this.completedTicketIds.add(t.id);
      this.audio.playSuccess();
      if (this.mode === 'showcase' && this.completedTicketIds.size >= SHOWCASE_TICKETS.length) {
        this.hud?.notify('All 5/5 Showcase Drinks Complete!', 'Ring Brass Bell to orbit or review summary', 'success', 4.5);
        this.onAllCompleted?.({ completed: this.completedTicketIds.size, hygiene: this.hygieneScore });
      } else if (this.mode === 'showcase' && this.ticketIndex < SHOWCASE_TICKETS.length - 1) {
        this.hud?.notify(`${t.name} Served!`, `Ke Kasir & Tap POS untuk Order #0${this.ticketIndex + 2}`, 'success', 3.6);
        this.ticketIndex++;
        this.orderAccepted = false;
      } else {
        this.hud?.notify(`${t.name} Served!`, 'Crafted and placed on Oak Serving Tray', 'success', 3.2);
      }
    } else {
      this.audio.playPlace(vessel.style);
      this.hud?.notify('Placed on Serving Tray', `Slot ${slotIndex + 1} • Check Ticket steps for full match`, 'info', 2.6);
    }
    this.refreshDisplays(true);
  }

  _findBestCandidateVessel() {
    // Check active tray vessel or most recently filled prep vessel
    let best = null;
    let bestScore = -1;
    const t = this.activeTicket;
    for (const v of this.ingredients.vessels) {
      const onTray = !!v.currentSocket?.isServingTray;
      let score = 0;
      for (const c of t.checks) {
        if (c.test(v, onTray)) score++;
      }
      if (score > bestScore) {
        bestScore = score;
        best = v;
      }
    }
    return best;
  }

  refreshDisplays(force = false) {
    const t = this.activeTicket;
    const cand = this._findBestCandidateVessel();
    const onTray = !!cand?.currentSocket?.isServingTray;
    const states = t.checks.map((c) => (cand ? c.test(cand, onTray) : false));
    const trayCount = this.world.workSockets.filter((s) => s.isServingTray && s.occupant).length;

    const sig = `${this.mode}|${t.id}|${this.orderAccepted ? 1 : 0}|${states.join(',')}|${trayCount}|${this.hygieneScore}|${this.completedTicketIds.size}`;
    if (!force && sig === this.lastRenderedSig) return;
    this.lastRenderedSig = sig;

    this._drawOrderTicket(t, states);
    this._drawPOS(t, trayCount);

    const completedCount = this.completedTicketIds.size;
    const totalCount = this.mode === 'showcase' ? SHOWCASE_TICKETS.length : this.allTickets.length;

    if (this.ticketBadgeEl) {
      this.ticketBadgeEl.textContent = `${completedCount}/${totalCount}`;
    }
    if (!this.orderAccepted) {
      if (this.guideTitleEl) this.guideTitleEl.textContent = 'Kasir • Pesanan Masuk';
      if (this.ticketStepsEl) {
        this.ticketStepsEl.innerHTML = [
          `<li class="active"><span>▸</span><span>Pergi ke Kasir [4] &amp; lihat Tablet POS</span></li>`,
          `<li><span>☐</span><span>Tap layar Tablet POS untuk terima Order #0${(this.ticketIndex % totalCount) + 1}</span></li>`,
        ].join('');
      }
      if (this.guideNextEl) {
        this.guideNextEl.textContent = 'Next: Tap Tablet POS di meja Kasir';
      }
    } else {
      if (this.guideTitleEl) {
        this.guideTitleEl.textContent = t.name;
      }
      const nextIdx = states.findIndex((s) => !s);
      if (this.ticketStepsEl) {
        this.ticketStepsEl.innerHTML = t.checks
          .map((c, idx) => {
            const done = states[idx];
            const cls = done ? 'done' : idx === nextIdx ? 'active' : '';
            const icon = done ? '☑' : idx === nextIdx ? '▸' : '☐';
            return `<li class="${cls}"><span>${icon}</span><span>${idx + 1}. ${c.label}</span></li>`;
          })
          .join('');
      }
      if (this.guideNextEl) {
        this.guideNextEl.textContent = nextIdx >= 0
          ? `Next: ${t.checks[nextIdx].label}`
          : 'Ready! Place on Oak Serving Tray or ring Bell';
      }
    }
    if (this.shiftProgressEl) {
      this.shiftProgressEl.textContent = `${this.mode === 'showcase' ? 'SHOWCASE' : 'SANDBOX'}: ${completedCount} / ${totalCount}`;
    }
    if (this.shiftHygieneEl) {
      this.shiftHygieneEl.textContent = `HYGIENE: +${this.hygieneScore}`;
    }
    if (this.shiftStarEl) {
      this.shiftStarEl.textContent = `★ +${completedCount * 100 + this.hygieneScore}`;
    }
    if (this.shiftBarFillEl) {
      const pct = Math.min(100, Math.round(((completedCount + states.filter(Boolean).length / Math.max(1, states.length) * 0.6) / Math.max(1, totalCount)) * 100));
      this.shiftBarFillEl.style.width = `${pct}%`;
    }
  }

  _drawOrderTicket(ticket, checkStates) {
    const tc = this.world.animatedParts.ticketCard;
    if (!tc) return;
    const ctx = tc.canvas.getContext('2d');
    const w = 512;
    const h = 640;

    // Warm cream thermal ticket paper
    ctx.fillStyle = '#faf3e4';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#241c16';
    ctx.fillRect(0, 0, w, 92);

    if (!this.orderAccepted) {
      ctx.fillStyle = '#e7b96b';
      ctx.font = 'bold 24px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('KASIR • ANTRIAN BARU', 24, 38);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px Georgia, serif';
      ctx.fillText('Menunggu Konfirmasi', 24, 76);

      ctx.fillStyle = '#3a3028';
      ctx.font = '24px sans-serif';
      this._wrapText(ctx, '▸ Lihat layar Tablet POS di sebelah printer', 26, 160, w - 52, 32);
      this._wrapText(ctx, '☐ Tap Tablet POS untuk terima & cetak pesanan', 26, 260, w - 52, 32);
      tc.tex.needsUpdate = true;
      return;
    }

    ctx.fillStyle = '#e7b96b';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(ticket.subtitle.toUpperCase(), 24, 38);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px Georgia, serif';
    ctx.fillText(ticket.name, 24, 76);

    let y = 148;
    for (let i = 0; i < ticket.checks.length; i++) {
      const done = checkStates[i];
      ctx.fillStyle = done ? '#287a42' : '#3a3028';
      ctx.font = done ? 'bold 24px sans-serif' : '24px sans-serif';
      const box = done ? '☑' : '☐';
      this._wrapText(ctx, `${box} ${ticket.checks[i].label}`, 26, y, w - 52, 30);
      y += 96;
    }

    ctx.strokeStyle = '#cbbba2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, h - 108);
    ctx.lineTo(w - 24, h - 108);
    ctx.stroke();

    ctx.fillStyle = '#5c4c3c';
    ctx.font = 'bold 21px monospace';
    ctx.fillText(`MODE: ${this.mode.toUpperCase()}`, 24, h - 68);
    ctx.fillText(`DONE: ${this.completedTicketIds.size}/5  •  HYGIENE +${this.hygieneScore}`, 24, h - 34);
    tc.tex.needsUpdate = true;
  }

  _wrapText(ctx, text, x, y, maxW, lineH) {
    const words = text.split(' ');
    let line = '';
    for (const word of words) {
      const test = line + word + ' ';
      if (ctx.measureText(test).width > maxW && line.length > 0) {
        ctx.fillText(line, x, y);
        line = word + ' ';
        y += lineH;
      } else {
        line = test;
      }
    }
    ctx.fillText(line, x, y);
  }

  _worldPosOf(obj, dy = 0.06) {
    const p = new THREE.Vector3();
    obj.getWorldPosition(p);
    p.y += dy;
    return p;
  }

  _pickTargetVessel(filterFn) {
    const list = this.ingredients.vessels.filter((v) => !v.currentSocket?.isServingTray && filterFn(v));
    if (!list.length) return null;
    // Prefer vessel with the most progress already started
    list.sort((a, b) => {
      const sa = (a.contents.espressoGrams > 0 ? 2 : 0) + (a.contents.baseSauce ? 1 : 0) + (a.contents.milkAmount > 0 ? 1 : 0);
      const sb = (b.contents.espressoGrams > 0 ? 2 : 0) + (b.contents.baseSauce ? 1 : 0) + (b.contents.milkAmount > 0 ? 1 : 0);
      return sb - sa;
    });
    return list[0];
  }

  _guideUseToolOnTarget(toolId, targetObj, equip, held, grabLabel, useLabel) {
    if (held?.id === toolId) {
      return { pos: this._worldPosOf(targetObj, 0.18), text: useLabel };
    }
    const tool = equip.tools.get(toolId);
    return tool ? { pos: this._worldPosOf(tool.mesh, 0.15), text: grabLabel } : null;
  }

  _guideMilkIntoPitcher(milkType, toolId, equip, held) {
    const p = equip.pitchers.find((x) => x.milkType === milkType && x.fill > 0.12) || equip.pitchers[0];
    if (p.fill <= 0.12) {
      if (!this.world.animatedParts.fridge.open) {
        return { pos: new THREE.Vector3(-0.98, 0.72, 0.56), text: 'TAP: OPEN MILK FRIDGE' };
      }
      return this._guideUseToolOnTarget(toolId, p.mesh, equip, held, `TAP: GRAB ${milkType.toUpperCase()}`, 'HOLD: POUR INTO PITCHER');
    }
    return { pitcher: p };
  }

  _guideSteamedMicrofoam(vessel, equip, held) {
    const readyPitcher = equip.pitchers.find((p) => p.fill > 0.1 && p.foamAmount >= 0.3);
    if (readyPitcher) {
      if (held === readyPitcher) {
        return { pos: this._worldPosOf(vessel.mesh, 0.18), text: 'HOLD: POUR MICROFOAM' };
      }
      return { pos: this._worldPosOf(readyPitcher.mesh, 0.17), text: 'TAP: GRAB STEAMED PITCHER' };
    }
    const steamPitcher = equip.machine.steamSocket.occupant;
    if (steamPitcher && steamPitcher.fill > 0.12) {
      return { pos: new THREE.Vector3(-0.23, 1.32, 0.15), text: 'HOLD: STEAM MILK TO 62°C' };
    }
    const filledPitcher = equip.pitchers.find((p) => p.fill > 0.12);
    if (filledPitcher) {
      if (held === filledPitcher) {
        return { pos: equip.machine.steamSocket.pos.clone().add(new THREE.Vector3(0, 0.15, 0)), text: 'TAP: PLACE ON STEAM PAD' };
      }
      return { pos: this._worldPosOf(filledPitcher.mesh, 0.17), text: 'TAP: GRAB FILLED PITCHER' };
    }
    return this._guideMilkIntoPitcher('whole', 'jug_whole', equip, held);
  }

  _guideEspresso(vessel, equip, held) {
    // 1. If holding a portafilter, guide straight to its next socket
    if (held?.kind === 'portafilter') {
      if (held.spent) {
        if (!this.world.animatedParts.knockBox.open) {
          return { pos: new THREE.Vector3(-2.25, 0.78, 0.48), text: 'TAP: OPEN KNOCK-BOX' };
        }
        return { pos: new THREE.Vector3(-2.25, 0.84, 0.56), text: 'TAP: KNOCK SPENT PUCK' };
      }
      if (held.doseGrams < 10) {
        return { pos: equip.grinder.forkSocket.pos.clone().add(new THREE.Vector3(0, 0.045, 0)), text: 'TAP: PLACE ON GRINDER FORK' };
      }
      if (held.tampProgress < 1) {
        const tampSock = this.world.workSockets.find((s) => s.id === 'tamp_mat');
        return { pos: tampSock.pos.clone().add(new THREE.Vector3(0, 0.045, 0)), text: 'TAP: PLACE ON TAMP MAT' };
      }
      const freeGrp = equip.machine.groups.find((g) => !g.groupSocket.occupant) ?? equip.machine.groups[0];
      return {
        pos: freeGrp.groupSocket.pos.clone().add(new THREE.Vector3(0, 0.045, 0)),
        text: `TAP: LOCK IN GROUP ${freeGrp.index + 1}`,
      };
    }

    // 2. Ready portafilter already locked in Group Head?
    for (const grp of equip.machine.groups) {
      const pf = grp.groupSocket.occupant;
      if (pf && pf.doseGrams >= 10 && !pf.spent) {
        if (grp.dripSocket.occupant === vessel) {
          return grp.brewing
            ? { pos: this._worldPosOf(grp.brewBtn, 0.06), text: 'TAP: STOP SHOT AT ~36g' }
            : { pos: this._worldPosOf(grp.brewBtn, 0.06), text: 'TAP: START BREW SHOT' };
        }
        if (held === vessel) {
          return { pos: grp.dripSocket.pos.clone().add(new THREE.Vector3(0, 0.055, 0)), text: 'TAP: PLACE CUP UNDER GROUP' };
        }
        if (vessel.inCryoDrawer && !this.world.animatedParts.cryoDrawer.open) {
          return { pos: new THREE.Vector3(-0.02, 0.54, 0.56), text: 'TAP: OPEN -86°C DRAWER' };
        }
        return { pos: this._worldPosOf(vessel.mesh, 0.08), text: 'TAP: GRAB TARGET GLASS' };
      }
    }

    // 3. Dosed portafilter waiting for tamp?
    const needTamp = equip.portafilters.find((p) => p.doseGrams >= 10 && p.tampProgress < 1 && !p.spent);
    if (needTamp) {
      if (held?.id === 'tamper') {
        return { pos: this._worldPosOf(needTamp.mesh, 0.055), text: 'HOLD: TAMP COFFEE PUCK' };
      }
      const tamper = equip.tools.get('tamper');
      return { pos: this._worldPosOf(tamper.mesh, 0.065), text: 'TAP: GRAB TAMPER' };
    }

    // 4. Empty portafilter already on grinder fork?
    const forkPf = equip.grinder.forkSocket.occupant;
    if (forkPf && forkPf.doseGrams < 16 && !forkPf.spent) {
      return { pos: new THREE.Vector3(-2.35, 1.15, 0.10), text: 'HOLD: GRIND ~18.5g BEANS' };
    }

    // 5. Pick up clean empty portafilter (or knock spent one)
    const cleanPf = equip.portafilters.find((p) => !p.spent);
    if (cleanPf) {
      return { pos: this._worldPosOf(cleanPf.mesh, 0.05), text: 'TAP: GRAB PORTAFILTER' };
    }
    return { pos: this._worldPosOf(equip.portafilters[0].mesh, 0.05), text: 'TAP: GRAB & KNOCK PUCK' };
  }

  _guideServeToTray(vessel, held) {
    if (held === vessel) {
      const freeTray = this.world.workSockets.find((s) => s.isServingTray && !s.occupant);
      if (freeTray) {
        return { pos: freeTray.pos.clone().add(new THREE.Vector3(0, 0.16, 0)), text: 'TAP: SERVE TO OAK TRAY' };
      }
    }
    return { pos: this._worldPosOf(vessel.mesh, 0.18), text: 'TAP: GRAB & SERVE TO TRAY' };
  }

  _attachStepMeta(guide, ticket, vessel) {
    if (!guide || !ticket) return guide;
    const totalSteps = ticket.checks.length;
    const onTray = !!vessel?.currentSocket?.isServingTray;
    let idx = ticket.checks.findIndex((c) => !(vessel ? c.test(vessel, onTray) : false));
    if (idx < 0) idx = totalSteps - 1;
    const step = idx + 1;
    return { ...guide, step, totalSteps, stepBadge: String(step) };
  }

  computeGuidanceTarget(equip, held) {
    if (this.completedTicketIds.size >= SHOWCASE_TICKETS.length && this.mode === 'showcase') {
      return {
        pos: new THREE.Vector3(2.76, 1.08, 0.24),
        text: 'TAP: RING BELL FOR ORBIT!',
        step: SHOWCASE_TICKETS.length,
        totalSteps: SHOWCASE_TICKETS.length,
        stepBadge: '★',
      };
    }

    const t = this.activeTicket;
    if (!this.orderAccepted) {
      return {
        pos: new THREE.Vector3(2.76, 1.15, -0.04),
        text: 'TAP POS TABLET: ACCEPT ORDER',
        step: 0,
        totalSteps: t?.checks?.length ?? 3,
        stepBadge: 'POS',
      };
    }

    if (!t) return null;

    if (t.id === 'dirty86') {
      const v = this._pickTargetVessel((x) => x.frosted);
      if (!v) return null;
      if (v.inCryoDrawer) {
        if (!this.world.animatedParts.cryoDrawer.open) {
          return this._attachStepMeta({ pos: new THREE.Vector3(-0.02, 0.56, 0.56), text: 'TAP: OPEN -86°C DRAWER' }, t, v);
        }
        return this._attachStepMeta({ pos: this._worldPosOf(v.mesh, 0.12), text: 'TAP: TAKE -86°C FROSTED GLASS' }, t, v);
      }
      if (held === v && v.contents.espressoGrams < 26) {
        return this._attachStepMeta({ pos: equip.machine.groups[0].dripSocket.pos.clone().add(new THREE.Vector3(0, 0.055, 0)), text: 'TAP: PLACE GLASS UNDER GROUP' }, t, v);
      }
      if (v.contents.espressoGrams < 26) return this._attachStepMeta(this._guideEspresso(v, equip, held), t, v);
      return this._attachStepMeta(this._guideServeToTray(v, held), t, v);
    }

    if (t.id === 'aerocano') {
      const v = this._pickTargetVessel((x) => x.style === 'glass' && !x.frosted);
      if (!v) return null;
      if (v.contents.espressoGrams < 24) return this._attachStepMeta(this._guideEspresso(v, equip, held), t, v);
      if (v.contents.milkType !== 'water') {
        return this._attachStepMeta(this._guideUseToolOnTarget('kettle', v.mesh, equip, held, 'TAP: GRAB GOOSENECK KETTLE', 'HOLD: POUR 93°C WATER'), t, v);
      }
      if (v.contents.foamType !== 'seasalt' || v.contents.foamAmount < 0.08) {
        const ready = equip.pitchers.find((p) => p.milkType === 'seasalt' && p.foamAmount >= 0.3);
        if (ready) {
          const g = held === ready
            ? { pos: this._worldPosOf(v.mesh, 0.18), text: 'HOLD: POUR SEA-SALT FOAM' }
            : { pos: this._worldPosOf(ready.mesh, 0.17), text: 'TAP: GRAB COLD-FOAM PITCHER' };
          return this._attachStepMeta(g, t, v);
        }
        const filled = equip.pitchers.find((p) => p.milkType === 'seasalt' && p.fill > 0.12);
        if (filled) {
          return this._attachStepMeta(this._guideUseToolOnTarget('frother', filled.mesh, equip, held, 'TAP: GRAB FROTHER WAND', 'HOLD: WHIP COLD FOAM'), t, v);
        }
        return this._attachStepMeta(this._guideMilkIntoPitcher('seasalt', 'carton_seasalt', equip, held), t, v);
      }
      if (!v.contents.toppings.has('salt')) {
        return this._attachStepMeta(this._guideUseToolOnTarget('top_salt', v.mesh, equip, held, 'TAP: GRAB FLAKY SEA-SALT', 'TAP: SPRINKLE SEA-SALT'), t, v);
      }
      return this._attachStepMeta(this._guideServeToTray(v, held), t, v);
    }

    if (t.id === 'bear_cappuccino') {
      const v = this._pickTargetVessel((x) => x.style === 'ceramic');
      if (!v) return null;
      if (v.contents.espressoGrams < 24) return this._attachStepMeta(this._guideEspresso(v, equip, held), t, v);
      if (v.contents.foamAmount < 0.08) return this._attachStepMeta(this._guideSteamedMicrofoam(v, equip, held), t, v);
      if (!v.contents.hasBear) {
        return this._attachStepMeta(this._guideUseToolOnTarget('bear_sculpture', v.mesh, equip, held, 'TAP: GRAB 3D BEAR FOAM', 'TAP: PLACE 3D BEAR ON CUP'), t, v);
      }
      if (!v.contents.hasEtching) {
        return this._attachStepMeta(this._guideUseToolOnTarget('etch_pen', v.mesh, equip, held, 'TAP: GRAB ETCHING PEN', 'HOLD + MOVE: ETCH FACE'), t, v);
      }
      return this._attachStepMeta(this._guideServeToTray(v, held), t, v);
    }

    if (t.id === 'dubai_pistachio') {
      const v = this._pickTargetVessel((x) => x.style === 'glass' && !x.frosted);
      if (!v) return null;
      if (v.contents.baseSauce !== 'pistachio') {
        return this._attachStepMeta(this._guideUseToolOnTarget('bottle_pistachio', v.mesh, equip, held, 'TAP: GRAB PISTACHIO PASTE', 'HOLD: DRIZZLE BASE LAYER'), t, v);
      }
      if (v.contents.espressoGrams < 24) return this._attachStepMeta(this._guideEspresso(v, equip, held), t, v);
      if (v.contents.foamAmount < 0.06) return this._attachStepMeta(this._guideSteamedMicrofoam(v, equip, held), t, v);
      if (!v.contents.toppings.has('pistachio')) {
        return this._attachStepMeta(this._guideUseToolOnTarget('top_pistachio', v.mesh, equip, held, 'TAP: GRAB CRUSHED PISTACHIO', 'TAP: SPRINKLE PISTACHIOS'), t, v);
      }
      return this._attachStepMeta(this._guideServeToTray(v, held), t, v);
    }

    if (t.id === 'pudding_mocha') {
      const v = this._pickTargetVessel((x) => x.style === 'glass' && !x.frosted);
      if (!v) return null;
      if (!v.contents.hasGanacheNet) {
        return this._attachStepMeta(this._guideUseToolOnTarget('bottle_ganache', v.mesh, equip, held, 'TAP: GRAB DARK CHOC GANACHE', 'HOLD: DRIZZLE GANACHE NET'), t, v);
      }
      if (!v.contents.hasIce) {
        const g = held?.id === 'ice_scoop'
          ? { pos: this._worldPosOf(v.mesh, 0.18), text: 'TAP: ADD CRYSTAL ICE' }
          : { pos: new THREE.Vector3(0.56, 1.06, 0.18), text: 'TAP: SCOOP CRYSTAL ICE' };
        return this._attachStepMeta(g, t, v);
      }
      if (v.contents.milkAmount < 0.12) {
        if (!this.world.animatedParts.fridge.open) {
          return this._attachStepMeta({ pos: new THREE.Vector3(-0.98, 0.72, 0.56), text: 'TAP: OPEN MILK FRIDGE' }, t, v);
        }
        return this._attachStepMeta(this._guideUseToolOnTarget('jug_whole', v.mesh, equip, held, 'TAP: GRAB WHOLE MILK', 'HOLD: POUR MILK INTO GLASS'), t, v);
      }
      if (v.contents.espressoGrams < 24) return this._attachStepMeta(this._guideEspresso(v, equip, held), t, v);
      if (!v.contents.hasPudding) {
        const g = held?.id === 'pudding_garnish'
          ? { pos: this._worldPosOf(v.mesh, 0.18), text: 'TAP: TOP CARAMEL PUDDING' }
          : { pos: new THREE.Vector3(1.78, 1.06, -0.18), text: 'TAP: PICK CARAMEL PUDDING' };
        return this._attachStepMeta(g, t, v);
      }
      if (!v.contents.toppings.has('biscoff') && !v.contents.hasBiscoff) {
        return this._attachStepMeta(this._guideUseToolOnTarget('top_biscoff', v.mesh, equip, held, 'TAP: GRAB BISCOFF CRUMBS', 'TAP: GARNISH BISCOFF'), t, v);
      }
      return this._attachStepMeta(this._guideServeToTray(v, held), t, v);
    }

    if (t.id === 'espresso_tonic') {
      const v = this._pickTargetVessel((x) => x.style === 'glass' && !x.frosted);
      if (!v) return null;
      if (!v.contents.hasIce) {
        const g = held?.id === 'ice_scoop'
          ? { pos: this._worldPosOf(v.mesh, 0.18), text: 'TAP: ADD CRYSTAL ICE' }
          : { pos: new THREE.Vector3(0.56, 1.06, 0.18), text: 'TAP: SCOOP CRYSTAL ICE' };
        return this._attachStepMeta(g, t, v);
      }
      if (v.contents.milkType !== 'tonic') {
        if (!this.world.animatedParts.fridge.open) {
          return this._attachStepMeta({ pos: new THREE.Vector3(-0.98, 0.72, 0.56), text: 'TAP: OPEN MILK FRIDGE' }, t, v);
        }
        return this._attachStepMeta(this._guideUseToolOnTarget('bottle_tonic', v.mesh, equip, held, 'TAP: GRAB TONIC WATER', 'HOLD: POUR TONIC'), t, v);
      }
      if (v.contents.espressoGrams < 24) return this._attachStepMeta(this._guideEspresso(v, equip, held), t, v);
      if (!v.contents.hasCitrus) {
        return this._attachStepMeta(this._guideUseToolOnTarget('citrus_slice', v.mesh, equip, held, 'TAP: PICK CITRUS SLICE', 'TAP: GARNISH CITRUS'), t, v);
      }
      return this._attachStepMeta(this._guideServeToTray(v, held), t, v);
    }

    if (t.id === 'tiramisu_latte') {
      const v = this._pickTargetVessel((x) => x.style === 'glass' && !x.frosted);
      if (!v) return null;
      if (v.contents.milkAmount < 0.12) {
        if (!this.world.animatedParts.fridge.open) {
          return this._attachStepMeta({ pos: new THREE.Vector3(-0.98, 0.72, 0.56), text: 'TAP: OPEN MILK FRIDGE' }, t, v);
        }
        return this._attachStepMeta(this._guideUseToolOnTarget('jug_whole', v.mesh, equip, held, 'TAP: GRAB WHOLE MILK', 'HOLD: POUR MILK'), t, v);
      }
      if (v.contents.espressoGrams < 24) return this._attachStepMeta(this._guideEspresso(v, equip, held), t, v);
      if (v.contents.foamType !== 'mascarpone') {
        return this._attachStepMeta(this._guideUseToolOnTarget('jar_mascarpone', v.mesh, equip, held, 'TAP: GRAB MASCARPONE', 'HOLD: TOP MASCARPONE CAP'), t, v);
      }
      if (!v.contents.hasStencil) {
        return this._attachStepMeta(this._guideUseToolOnTarget('cocoa_shaker', v.mesh, equip, held, 'TAP: GRAB COCOA SHAKER', 'TAP: DUST COCOA STENCIL'), t, v);
      }
      if (!v.contents.hasLadyfinger) {
        return this._attachStepMeta(this._guideUseToolOnTarget('ladyfinger', v.mesh, equip, held, 'TAP: PICK LADYFINGER', 'TAP: ADD LADYFINGER'), t, v);
      }
      return this._attachStepMeta(this._guideServeToTray(v, held), t, v);
    }

    if (t.id === 'ube_latte') {
      const v = this._pickTargetVessel((x) => x.style === 'glass' && !x.frosted);
      if (!v) return null;
      if (v.contents.baseSauce !== 'ube') {
        return this._attachStepMeta(this._guideUseToolOnTarget('bottle_ube', v.mesh, equip, held, 'TAP: GRAB ROYAL UBE', 'HOLD: DRIZZLE UBE BASE'), t, v);
      }
      if (!v.contents.hasIce) {
        const g = held?.id === 'ice_scoop'
          ? { pos: this._worldPosOf(v.mesh, 0.18), text: 'TAP: ADD CRYSTAL ICE' }
          : { pos: new THREE.Vector3(0.56, 1.06, 0.18), text: 'TAP: SCOOP CRYSTAL ICE' };
        return this._attachStepMeta(g, t, v);
      }
      if (v.contents.milkAmount < 0.12) {
        if (!this.world.animatedParts.fridge.open) {
          return this._attachStepMeta({ pos: new THREE.Vector3(-0.98, 0.72, 0.56), text: 'TAP: OPEN MILK FRIDGE' }, t, v);
        }
        return this._attachStepMeta(this._guideUseToolOnTarget('jug_whole', v.mesh, equip, held, 'TAP: GRAB WHOLE MILK', 'HOLD: POUR MILK'), t, v);
      }
      if (v.contents.espressoGrams < 24) return this._attachStepMeta(this._guideEspresso(v, equip, held), t, v);
      return this._attachStepMeta(this._guideServeToTray(v, held), t, v);
    }

    return null;
  }

  _drawPOS(ticket, trayCount) {
    const pos = this.world.animatedParts.pos;
    if (!pos) return;
    const ctx = pos.canvas.getContext('2d');
    const w = 512;
    const h = 360;

    ctx.fillStyle = '#14191f';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#1f2832';
    ctx.fillRect(16, 16, w - 32, 74);
    ctx.fillStyle = '#73f0ff';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`ROASTERY 2026 POS • ${this.mode.toUpperCase()}`, 32, 48);
    ctx.fillStyle = '#e7b96b';
    ctx.font = '19px sans-serif';
    ctx.fillText(`Queue #0${(this.ticketIndex % this.allTickets.length) + 1}: ${ticket.name}  |  Tray: ${trayCount}/5`, 32, 76);

    if (!this.orderAccepted) {
      ctx.fillStyle = '#29482e';
      ctx.fillRect(24, 108, w - 48, 118);
      ctx.strokeStyle = '#6effa0';
      ctx.lineWidth = 3;
      ctx.strokeRect(24, 108, w - 48, 118);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd87a';
      ctx.font = 'bold 21px monospace';
      ctx.fillText('PESANAN MASUK • BARISTA KASIR', w / 2, 142);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 24px Georgia, serif';
      ctx.fillText(ticket.name, w / 2, 176);
      ctx.fillStyle = '#6effa0';
      ctx.font = 'bold 18px monospace';
      ctx.fillText('[ TAP LAYAR TABLET INI UNTUK TERIMA ]', w / 2, 208);
    } else {
      ctx.fillStyle = '#cfd8e3';
      ctx.font = '20px sans-serif';
      ctx.fillText(`Order Active: ${ticket.name}`, 32, 134);
      ctx.fillText(`Showcase Completed: ${this.completedTicketIds.size} / 5  (+${this.hygieneScore} Hygiene)`, 32, 168);
      ctx.fillText('Tap Brass Bell on pass for 360° Showcase Orbit', 32, 204);
    }

    // 3 Touch Buttons aligned with POS hitboxes
    const btns = [
      { x: 24, label: 'SWITCH MODE', bg: '#27496d' },
      { x: 184, label: 'NEXT TICKET', bg: '#325a46' },
      { x: 344, label: 'CLEAR TRAY', bg: '#6e3232' },
    ];
    for (const b of btns) {
      ctx.fillStyle = b.bg;
      ctx.fillRect(b.x, 246, 144, 84);
      ctx.strokeStyle = '#92b4d4';
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, 246, 144, 84);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 17px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(b.label, b.x + 72, 294);
    }
    pos.tex.needsUpdate = true;
  }
}
