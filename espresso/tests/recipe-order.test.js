import { describe, expect, test } from 'bun:test';
import * as THREE from 'three';
import { RecipeOrderSystem, SHOWCASE_TICKETS, BONUS_TICKETS } from '../src/RecipeOrderSystem.js';
import { createLiquidVolumeMaterial, createWallDrizzleMaterial } from '../src/FluidAndFoamShaders.js';

function makeVessel({ id, style = 'glass', frosted = false, inCryoDrawer = false }) {
  const mesh = new THREE.Group();
  mesh.position.set(0.38, 0.92, 0.04);
  return {
    id,
    kind: 'vessel',
    style,
    frosted,
    inCryoDrawer,
    label: id,
    mesh,
    currentSocket: null,
    contents: {
      baseSauce: null,
      baseAmount: 0,
      milkType: frosted ? 'cryo86' : null,
      milkAmount: frosted ? 0.58 : 0,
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
    },
  };
}

function createHarness() {
  const prepSockets = [
    { id: 'prep_frost', pos: new THREE.Vector3(0.38, 0.924, 0.04), occupant: null, isServingTray: false },
    { id: 'prep_cold', pos: new THREE.Vector3(1.06, 0.924, 0.22), occupant: null, isServingTray: false },
    { id: 'prep_garnish', pos: new THREE.Vector3(1.56, 0.924, 0.06), occupant: null, isServingTray: false },
  ];
  const traySockets = Array.from({ length: 5 }, (_, idx) => ({
    id: `tray_${idx}`,
    pos: new THREE.Vector3(2.2 + idx * 0.14, 0.95, 0.1),
    occupant: null,
    isServingTray: true,
    trayIndex: idx,
  }));

  const vessels = [
    makeVessel({ id: 'glass_frosted_0', style: 'glass', frosted: true, inCryoDrawer: true }),
    makeVessel({ id: 'glass_tall_0', style: 'glass', frosted: false }),
    makeVessel({ id: 'cup_ceramic_0', style: 'ceramic', frosted: false }),
  ];

  // Put prep vessels onto initial prep sockets
  vessels[1].currentSocket = prepSockets[1];
  prepSockets[1].occupant = vessels[1];
  vessels[2].currentSocket = prepSockets[2];
  prepSockets[2].occupant = vessels[2];

  const cryoMesh = new THREE.Group();
  const world = {
    workSockets: [...prepSockets, ...traySockets],
    animatedParts: {
      fridge: { open: false },
      cryoDrawer: { open: false, mesh: cryoMesh },
      ticketCard: null,
      pos: null,
    },
  };

  const resetCalls = [];
  const ingredients = {
    vessels,
    prepSockets,
    resetVessel(v) {
      resetCalls.push(v.id);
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
    },
  };

  const sounds = [];
  const audio = {
    playGrab: () => sounds.push('grab'),
    playPlace: (mat) => sounds.push(`place:${mat}`),
    playSuccess: () => sounds.push('success'),
  };

  const notifications = [];
  let guidePulses = 0;
  const hud = {
    notify: (title, body, level) => notifications.push({ title, body, level }),
    pulseGuidance: () => { guidePulses++; },
  };

  const pf = { id: 'pf_0', mesh: new THREE.Group(), doseGrams: 0, tampProgress: 0, spent: false, meshPos: new THREE.Vector3() };
  pf.mesh.position.set(-1.35, 0.93, 0.2);

  const mkTool = (id, x = 0.5) => {
    const mesh = new THREE.Group();
    mesh.position.set(x, 0.94, 0.15);
    return [id, { id, mesh }];
  };

  const equip = {
    grinder: { forkSocket: { occupant: null, pos: new THREE.Vector3(-2.35, 1.0, 0.1) } },
    machine: {
      groups: [{
        groupSocket: { occupant: null, pos: new THREE.Vector3(-0.65, 1.08, -0.02) },
        dripSocket: { occupant: null, pos: new THREE.Vector3(-0.65, 0.94, -0.02) },
        brewBtn: new THREE.Group(),
        brewing: false,
      }],
      steamSocket: { occupant: null },
    },
    portafilters: [pf],
    pitchers: [
      { id: 'pitcher_0', mesh: new THREE.Group(), fill: 0, milkType: null, tempC: 20, foamAmount: 0 },
    ],
    tools: new Map([
      mkTool('tamper'),
      mkTool('kettle'),
      mkTool('frother'),
      mkTool('top_salt'),
      mkTool('bear_sculpture'),
      mkTool('etch_pen'),
      mkTool('bottle_pistachio'),
      mkTool('top_pistachio'),
      mkTool('bottle_ganache'),
      mkTool('top_biscoff'),
      mkTool('jug_whole'),
      mkTool('bottle_tonic'),
      mkTool('citrus_slice'),
      mkTool('jar_mascarpone'),
      mkTool('cocoa_shaker'),
      mkTool('ladyfinger'),
      mkTool('bottle_ube'),
      mkTool('carton_seasalt'),
    ]),
  };

  const recipes = new RecipeOrderSystem(world, ingredients, audio, hud);
  return { recipes, ingredients, vessels, world, traySockets, equip, pf, sounds, notifications, resetCalls, getGuidePulses: () => guidePulses };
}

function placeOnTray(vessel, traySocket) {
  if (vessel.currentSocket) vessel.currentSocket.occupant = null;
  vessel.currentSocket = traySocket;
  traySocket.occupant = vessel;
}

describe('RecipeOrderSystem POS -> Station 1-4 -> Tray Flow', () => {
  test('starts unaccepted at Cashier POS and guides to accept order', () => {
    const { recipes, equip, getGuidePulses } = createHarness();
    expect(recipes.mode).toBe('showcase');
    expect(recipes.allTickets).toHaveLength(SHOWCASE_TICKETS.length);
    expect(recipes.orderAccepted).toBe(false);

    const gBefore = recipes.computeGuidanceTarget(equip, null);
    expect(gBefore?.text).toContain('POS');

    recipes.acceptOrder();
    expect(recipes.orderAccepted).toBe(true);
    expect(getGuidePulses()).toBe(1);

    const gAfter = recipes.computeGuidanceTarget(equip, null);
    expect(gAfter?.text).toContain('-86°C');
  });

  test('completes full 5/5 Showcase Career progression from POS to Tray', () => {
    const { recipes, vessels, traySockets, equip, sounds } = createHarness();
    let allDonePayload = null;
    recipes.onAllCompleted = (payload) => { allDonePayload = payload; };

    // Ticket 1: -86°C Dirty Espresso (frosted glass + espresso)
    recipes.acceptOrder();
    const vFrost = vessels[0];
    vFrost.inCryoDrawer = false;
    // Verify guidance tracks grinder -> brewer -> tray progression
    expect(recipes.computeGuidanceTarget(equip, vFrost)?.text).toContain('GROUP');
    vFrost.contents.espressoGrams = 36;
    expect(recipes.computeGuidanceTarget(equip, null)?.text).toContain('GRAB');
    expect(recipes.computeGuidanceTarget(equip, vFrost)?.text).toContain('SERVE TO OAK TRAY');
    placeOnTray(vFrost, traySockets[0]);
    recipes.onVesselServed(vFrost, 0);
    expect(recipes.completedTicketIds.has('dirty86')).toBe(true);
    expect(recipes.ticketIndex).toBe(1);
    expect(recipes.orderAccepted).toBe(false);

    // Ticket 2: Sea-Salt Cold Foam Americano (glass + espresso + hot water + seasalt foam + salt)
    recipes.acceptOrder();
    const vTall = vessels[1];
    vTall.contents.espressoGrams = 32;
    vTall.contents.milkType = 'water';
    vTall.contents.milkAmount = 0.35;
    vTall.contents.foamType = 'seasalt';
    vTall.contents.foamAmount = 0.14;
    vTall.contents.toppings.add('salt');
    placeOnTray(vTall, traySockets[1]);
    recipes.onVesselServed(vTall, 1);
    expect(recipes.completedTicketIds.has('aerocano')).toBe(true);
    expect(recipes.ticketIndex).toBe(2);

    // Ticket 3: 3D Foam Sculpture Cappuccino (ceramic + espresso + whole milk + bear + etching)
    recipes.acceptOrder();
    const vCup = vessels[2];
    vCup.contents.espressoGrams = 30;
    vCup.contents.milkType = 'whole';
    vCup.contents.foamAmount = 0.16;
    vCup.contents.hasBear = true;
    vCup.contents.hasEtching = true;
    placeOnTray(vCup, traySockets[2]);
    recipes.onVesselServed(vCup, 2);
    expect(recipes.completedTicketIds.has('bear_cappuccino')).toBe(true);
    expect(recipes.ticketIndex).toBe(3);

    // Ticket 4: Dubai Pistachio Latte (glass + pistachio + espresso + foam + crushed pistachio)
    recipes.acceptOrder();
    const vPistachio = makeVessel({ id: 'glass_tall_1', style: 'glass', frosted: false });
    recipes.ingredients.vessels.push(vPistachio);
    vPistachio.contents.baseSauce = 'pistachio';
    vPistachio.contents.baseAmount = 0.16;
    vPistachio.contents.espressoGrams = 34;
    vPistachio.contents.foamAmount = 0.12;
    vPistachio.contents.toppings.add('pistachio');
    placeOnTray(vPistachio, traySockets[3]);
    recipes.onVesselServed(vPistachio, 3);
    expect(recipes.completedTicketIds.has('dubai_pistachio')).toBe(true);
    expect(recipes.ticketIndex).toBe(4);

    // Ticket 5: Jiggly Pudding Mocha
    recipes.acceptOrder();
    const vMocha = makeVessel({ id: 'glass_tall_2', style: 'glass', frosted: false });
    recipes.ingredients.vessels.push(vMocha);
    vMocha.contents.hasGanacheNet = true;
    vMocha.contents.baseSauce = 'ganache';
    vMocha.contents.baseAmount = 0.16;
    vMocha.contents.hasIce = true;
    vMocha.contents.milkType = 'whole';
    vMocha.contents.milkAmount = 0.35;
    vMocha.contents.espressoGrams = 34;
    vMocha.contents.hasPudding = true;
    vMocha.contents.toppings.add('biscoff');
    placeOnTray(vMocha, traySockets[4]);
    recipes.onVesselServed(vMocha, 4);

    expect(recipes.completedTicketIds.size).toBe(5);
    expect(allDonePayload).toEqual({ completed: 5, hygiene: 0 });
    expect(sounds.filter((s) => s === 'success')).toHaveLength(5);
  });

  test('supports Sandbox Bonus recipes, hygiene scoring, and tray reset', () => {
    const { recipes, vessels, traySockets, resetCalls } = createHarness();
    recipes.toggleMode();
    expect(recipes.mode).toBe('sandbox');
    expect(recipes.allTickets).toHaveLength(SHOWCASE_TICKETS.length + BONUS_TICKETS.length);

    // Jump to Espresso Tonic (index 5)
    for (let i = 0; i < 5; i++) recipes.nextTicket();
    expect(recipes.activeTicket.id).toBe('espresso_tonic');

    const vTonic = vessels[1];
    vTonic.contents.hasIce = true;
    vTonic.contents.milkType = 'tonic';
    vTonic.contents.milkAmount = 0.4;
    vTonic.contents.espressoGrams = 30;
    vTonic.contents.hasCitrus = true;
    placeOnTray(vTonic, traySockets[0]);
    recipes.onVesselServed(vTonic, 0);
    expect(recipes.completedTicketIds.has('espresso_tonic')).toBe(true);

    recipes.recordHygiene(15);
    expect(recipes.hygieneScore).toBe(15);

    recipes.clearTray();
    expect(recipes.completedTicketIds.size).toBe(0);
    expect(recipes.orderAccepted).toBe(false);
    expect(recipes.ticketIndex).toBe(0);
    expect(resetCalls).toContain(vTonic.id);
    expect(traySockets[0].occupant).toBeNull();
  });

  test('incomplete drink placed on tray does not award ticket completion', () => {
    const { recipes, vessels, traySockets, sounds } = createHarness();
    recipes.acceptOrder();
    const vFrost = vessels[0];
    vFrost.inCryoDrawer = false;
    // Missing espresso
    placeOnTray(vFrost, traySockets[0]);
    recipes.onVesselServed(vFrost, 0);

    expect(recipes.completedTicketIds.size).toBe(0);
    expect(sounds.includes('success')).toBe(false);
  });

  test('computeGuidanceTarget exposes matching step numbers & recovers cleanly after trash reset', () => {
    const { recipes, equip, vessels, ingredients, world } = createHarness();
    const gPos = recipes.computeGuidanceTarget(equip, null);
    expect(gPos.step).toBe(0);
    expect(gPos.stepBadge).toBe('POS');
    expect(gPos.totalSteps).toBe(3);

    recipes.acceptOrder();
    const g1 = recipes.computeGuidanceTarget(equip, null);
    expect(g1.step).toBe(1);
    expect(g1.stepBadge).toBe('1');
    expect(g1.totalSteps).toBe(3);

    // Open cryo drawer and take frosted glass -> Step 2 (Pull espresso)
    world.animatedParts.cryoDrawer.open = true;
    const vFrost = vessels[0];
    vFrost.inCryoDrawer = false;
    const g2 = recipes.computeGuidanceTarget(equip, null);
    expect(g2.step).toBe(2);
    expect(g2.stepBadge).toBe('2');

    // Pull espresso -> Step 3 (Serve to tray)
    vFrost.contents.espressoGrams = 36;
    const g3 = recipes.computeGuidanceTarget(equip, null);
    expect(g3.step).toBe(3);
    expect(g3.stepBadge).toBe('3');

    // Simulate trash disposal reset -> safely returns to Step 2 without soft-lock
    ingredients.resetVessel(vFrost);
    expect(vFrost.contents.espressoGrams).toBe(0);
    expect(vFrost.contents.milkType).toBe('cryo86');
    const gAfterTrash = recipes.computeGuidanceTarget(equip, null);
    expect(gAfterTrash.step).toBe(2);
    expect(gAfterTrash.stepBadge).toBe('2');
  });
});

describe('Fluid & Wall Drizzle Shaders', () => {
  test('createLiquidVolumeMaterial & createWallDrizzleMaterial expose required uniforms', () => {
    const liq = createLiquidVolumeMaterial();
    expect(liq.uniforms.uFill).toBeDefined();
    expect(liq.uniforms.uL0Color).toBeDefined();
    expect(liq.uniforms.uGanacheNet).toBeDefined();
    expect(liq.fragmentShader).toContain('baseWave');

    const drizzle = createWallDrizzleMaterial();
    expect(drizzle.transparent).toBe(true);
    expect(drizzle.depthWrite).toBe(false);
    expect(drizzle.uniforms.uColor).toBeDefined();
    expect(drizzle.uniforms.uAmount).toBeDefined();
    expect(drizzle.uniforms.uMode).toBeDefined();
    expect(drizzle.uniforms.uFill).toBeDefined();
  });
});
