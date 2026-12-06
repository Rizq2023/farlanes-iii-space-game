// FARLANES III — the game's rules and state, with no drawing and no browser in it.
// The pilot's ship, the 12 worlds, the asteroids, the points of interest, the market, the
// contracts, the upgrades and the win and lose conditions. step() advances one fixed step
// and returns what happened as bit flags, so the caller can react without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns, and nothing
// here calls Math.random: the sector is dealt once from the seeded source, so ?seed=N
// always deals the same one.
//
// What is new since FARLANES II: the cannon is a weapon of its own (right mouse, energy),
// the afterburner trades fuel for speed (Shift), the jump drive moves the ship to a surveyed
// world (J), the shield burst clears incoming fire (Q), the tractor beam pulls caches and
// rocks toward the ship, and three contract kinds are new — rescue (tow a freighter home),
// bounty (destroy pirate ships) and escort (keep Convoy Argent alive on its run home).
import { BURST, CANNON, DOCK, EVENT, HAZARD, JUMP, MARKET, MINE, PIRATE, RESCUE, SCAN, SHIP, TOW, TRACTOR } from './config.js';
import { ACHIEVEMENTS, CONTRACTS, GOAL, PLANETS, POIS, RESOURCES, SHIPS, UPGRADES, WORLD } from './data.js';
import { pick, range } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_SCAN = 4;
export const EVENT_CONTRACT = 8;
export const EVENT_DOCK = 16;
export const EVENT_DISCOVER = 32;
export const EVENT_STRANDED = 64;
export const EVENT_CANNON = 128;

/** A circle overlap test, the only collision shape the game needs. */
function overlaps(ax, ay, ar, bx, by, br) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy < (ar + br) * (ar + br);
}

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

export function resourceById(id) {
  return RESOURCES.find((r) => r.id === id);
}

export function planetById(id) {
  return PLANETS.find((p) => p.id === id);
}

export function contractById(id) {
  return CONTRACTS.find((c) => c.id === id);
}

export function createWorld(random) {
  // ---- the ship -----------------------------------------------------------
  const ship = {
    x: WORLD.stationX, y: WORLD.stationY - 160, vx: 0, vy: 0, angle: -Math.PI / 2,
    fuel: 120, maxFuel: 120, hull: 100, maxHull: 100, invuln: 0, mineHeat: 0,
    cargo: {}, cargoMax: 40, drill: 1, thrust: 260, shipId: 'skiff',
    upgrades: {}, scanRange: SCAN.range, scanSpeed: 1, mineSpeed: 1,
    cannonEnergy: 100, cannonCooldown: 0, burstCooldown: 0, afterburning: false,
    towing: null,
  };
  const state = {
    ship, credits: 120, elapsed: 0, outcome: null, outcomeReason: '',
    docked: false, dockedAt: null, stranded: false,
    scanTarget: null, scanProgress: 0, mineTarget: null, cannonTarget: null,
    market: {}, marketTimer: MARKET.driftSeconds, surge: null, surgeTimer: 0,
    eventTimer: range(random, EVENT.minSeconds, EVENT.maxSeconds),
    event: null, log: [], codex: { planets: {}, ores: {}, pois: {} },
    achievements: {}, nestsDestroyed: 0, piratesDestroyed: 0, contractsDone: 0,
    creditsEarned: 0, surveyed: 0, discovered: 0, shots: [], bolts: [],
    pirates: [], fx: [], freighter: null, escort: null, escortTimer: 0,
  };

  // ---- the sector: planets, asteroids, points of interest ----------------
  const planets = PLANETS.map((def) => ({ def, surveyed: false, scan: 0 }));
  const asteroids = [];
  function addAsteroid(x, y, ore, amount, radius) {
    asteroids.push({ x, y, radius, ore, amount, maxAmount: amount, angle: random() * Math.PI * 2, spin: range(random, -0.4, 0.4), vx: range(random, -6, 6), vy: range(random, -6, 6) });
  }
  for (const planet of planets) {
    const count = planet.def.tier <= 2 ? 3 : 2;
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const d = planet.def.radius + 140 + random() * 260;
      addAsteroid(planet.def.x + Math.cos(a) * d, planet.def.y + Math.sin(a) * d, pick(random, planet.def.ores), 8 + Math.floor(random() * 12), 14 + random() * 14);
    }
  }
  for (let i = 0; i < 14; i += 1) {
    const a = (i / 14) * Math.PI * 2 + random() * 0.4;
    const d = 1500 + random() * 600;
    addAsteroid(WORLD.stationX + Math.cos(a) * d, WORLD.stationY + Math.sin(a) * d, pick(random, ['ferrite', 'ice', 'copper', 'silicate']), 10 + Math.floor(random() * 10), 15 + random() * 13);
  }
  // A scattering of small rocks between the worlds, so no stretch of sky is ever empty.
  for (let i = 0; i < 40; i += 1) {
    addAsteroid(range(random, 300, WORLD.width - 300), range(random, 300, WORLD.height - 300), pick(random, ['ferrite', 'ice', 'copper', 'silicate']), 6 + Math.floor(random() * 8), 10 + random() * 10);
  }
  const pois = POIS.map((def) => ({ def, x: def.x, y: def.y, done: false, hull: def.type === 'pirate' ? PIRATE.nestHull : 0, vx: 0, vy: 0 }));
  // Convoys drift; deposits hide rich rock.
  for (const poi of pois) {
    if (poi.def.type === 'convoy') { poi.vx = range(random, -14, 14); poi.vy = range(random, -10, 10); }
    if (poi.def.type === 'deposit') {
      const ore = poi.def.id === 'motherlode' ? 'ferrite' : poi.def.id === 'seam' ? 'titanium' : 'voidshard';
      for (let i = 0; i < 3; i += 1) addAsteroid(poi.x + range(random, -90, 90), poi.y + range(random, -90, 90), ore, 18 + Math.floor(random() * 10), 20 + random() * 10);
    }
  }
  for (const ore of RESOURCES) state.market[ore.id] = 1;

  // ---- the contract board -------------------------------------------------
  const contracts = CONTRACTS.map((def) => ({ def, status: 'offered', progress: 0, timeLeft: 0, killsAtAccept: 0 }));

  // ---- helpers ------------------------------------------------------------
  function addLog(text) {
    state.log.push({ t: state.elapsed, text });
    if (state.log.length > 8) state.log.shift();
  }
  function earn(amount, why) {
    state.credits += amount;
    state.creditsEarned += amount;
    addLog(`+${amount} cr — ${why}`);
    if (state.credits >= GOAL.creditsToBank) medal('ten-thousand');
  }
  function medal(id) {
    if (state.achievements[id]) return;
    state.achievements[id] = true;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    addLog(`Medal: ${def.name} — ${def.text}`);
  }
  function cargoUsed() {
    let used = 0;
    for (const key of Object.keys(ship.cargo)) used += ship.cargo[key];
    return used;
  }
  function shipStats() {
    return SHIPS.find((s) => s.id === ship.shipId);
  }
  function upgradeLevel(id) {
    return ship.upgrades[id] || 0;
  }
  function applyShip() {
    const base = shipStats();
    const cargoLv = upgradeLevel('cargo');
    const driveLv = upgradeLevel('drive');
    const shieldLv = upgradeLevel('shield');
    const fuelLv = upgradeLevel('fueltank');
    const drillLv = upgradeLevel('drill');
    const scanLv = upgradeLevel('scanner');
    ship.cargoMax = base.cargo + cargoLv * 20;
    ship.thrust = base.thrust * (1 + driveLv * 0.15);
    ship.maxHull = base.hull + shieldLv * 40;
    ship.maxFuel = base.fuel + fuelLv * 40;
    ship.drill = base.drill + (drillLv >= 1 ? 1 : 0) + (drillLv >= 3 ? 1 : 0);
    ship.scanRange = SCAN.range * (1 + scanLv * SCAN.rangePerLevel) * (ship.shipId === 'skiff' ? 1.25 : 1);
    ship.scanSpeed = 1 + scanLv * SCAN.speedPerLevel;
    ship.mineSpeed = (1 + (drillLv >= 2 ? MINE.speedPerLevel : 0)) * (ship.shipId === 'hauler' ? 1.5 : 1);
    ship.hull = Math.min(ship.hull, ship.maxHull);
    ship.fuel = Math.min(ship.fuel, ship.maxFuel);
  }
  function sellPriceOf(oreId) {
    const ore = resourceById(oreId);
    let price = ore.price * (state.market[oreId] || 1);
    if (state.surge && state.surge.ore === oreId) price *= 2;
    return Math.max(1, Math.round(price));
  }
  function activeContracts() {
    return contracts.filter((c) => c.status === 'active');
  }
  function surveyedCount() {
    return planets.filter((p) => p.surveyed).length;
  }
  function cannonDamagePerSecond() {
    const lv = upgradeLevel('cannon');
    if (lv <= 0) return 0;
    let dps = CANNON.damagePerSecond * (1 + (lv - 1) * CANNON.damagePerLevel);
    if (ship.shipId === 'dart') dps *= 1.25;
    return dps;
  }
  function cannonFireRate() {
    return upgradeLevel('cannon') >= 3 ? 6 : 4;
  }
  function jumpCostTo(x, y) {
    const d = Math.hypot(x - ship.x, y - ship.y);
    let cost = Math.max(JUMP.minFuel, d * JUMP.fuelPerUnit);
    if (upgradeLevel('jump') >= 2) cost *= 0.5;
    return Math.ceil(cost);
  }

  // ---- the economy: sell, fuel, repair, upgrades, ships ------------------
  function sellAll() {
    let total = 0;
    let units = 0;
    for (const key of Object.keys(ship.cargo)) {
      const qty = ship.cargo[key];
      if (qty <= 0) continue;
      total += qty * sellPriceOf(key);
      units += qty;
      ship.cargo[key] = 0;
    }
    if (total > 0) {
      earn(total, `sold ${units} ore at Meridian Gate`);
      checkContractsOnDock();
    }
    return total;
  }
  function buyFuelFull() {
    const missing = ship.maxFuel - ship.fuel;
    const cost = Math.ceil(missing * 2);
    if (missing <= 0 || state.credits < cost) return 0;
    state.credits -= cost;
    ship.fuel = ship.maxFuel;
    addLog(`Refuelled ${Math.round(missing)} fuel for ${cost} cr`);
    return cost;
  }
  function repairFull() {
    const missing = ship.maxHull - ship.hull;
    const cost = Math.ceil(missing * 1.5);
    if (missing <= 0 || state.credits < cost) return 0;
    state.credits -= cost;
    ship.hull = ship.maxHull;
    addLog(`Hull repaired for ${cost} cr`);
    return cost;
  }
  function buyUpgrade(id) {
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return false;
    const level = upgradeLevel(id);
    if (level >= 3) return false;
    const cost = def.cost[level];
    if (state.credits < cost) return false;
    state.credits -= cost;
    ship.upgrades[id] = level + 1;
    applyShip();
    addLog(`Bought ${def.name} level ${level + 1} for ${cost} cr`);
    return true;
  }
  function buyShip(id) {
    const def = SHIPS.find((s) => s.id === id);
    if (!def || def.id === ship.shipId || state.credits < def.cost) return false;
    state.credits -= def.cost;
    ship.shipId = def.id;
    ship.fuel = def.fuel;
    ship.hull = def.hull;
    ship.cargo = {};
    applyShip();
    ship.fuel = ship.maxFuel;
    ship.hull = ship.maxHull;
    addLog(`Bought the ${def.name} for ${def.cost} cr`);
    return true;
  }
  function acceptContract(id) {
    if (activeContracts().length >= 3) return false;
    const c = contracts.find((x) => x.def.id === id);
    if (!c || c.status !== 'offered') return false;
    c.status = 'active';
    c.timeLeft = c.def.deadline;
    c.killsAtAccept = state.piratesDestroyed;
    if (c.def.kind === 'rescue') {
      // A freighter is dead in the water, far out; it appears on the map now.
      const a = random() * Math.PI * 2;
      const d = 1500 + random() * 500;
      state.freighter = {
        x: clamp(WORLD.stationX + Math.cos(a) * d, 200, WORLD.width - 200),
        y: clamp(WORLD.stationY + Math.sin(a) * d, 200, WORLD.height - 200),
        attached: false,
      };
      addLog('A freighter is stranded out there. Fly to it and press E to take the tow line.');
    }
    if (c.def.kind === 'escort') {
      const convoy = pois.find((p) => p.def.id === 'argent');
      state.escort = { convoyId: 'argent', hull: 100, active: true };
      state.escortTimer = 20;
      if (convoy) { convoy.vx = 0; convoy.vy = 0; }
      addLog('Convoy Argent is running for Meridian Gate. Stay with it — pirates are coming.');
    }
    addLog(`Contract taken: ${c.def.title}`);
    return true;
  }
  function completeContract(c) {
    c.status = 'done';
    state.contractsDone += 1;
    earn(c.def.reward, `contract complete: ${c.def.title}`);
    medal('first-contract');
  }
  function failContract(c, why) {
    c.status = 'failed';
    addLog(`Contract failed: ${c.def.title} — ${why}`);
  }
  function checkContractsOnDock() {
    for (const c of activeContracts()) {
      if (c.def.kind === 'deliver' && (ship.cargo[c.def.target] || 0) >= c.def.qty) {
        ship.cargo[c.def.target] -= c.def.qty;
        completeContract(c);
      }
      if (c.def.kind === 'rescue' && ship.towing === 'freighter' && state.dockedAt === 'station') {
        ship.towing = null;
        state.freighter = null;
        completeContract(c);
      }
    }
  }
  function callRescue() {
    if (!state.stranded) return false;
    if (state.credits < RESCUE.cost) {
      state.outcome = 'lost';
      state.outcomeReason = 'Stranded in the dark with no fuel and no credits for the rescue tug.';
      return false;
    }
    state.credits -= RESCUE.cost;
    state.stranded = false;
    ship.fuel = RESCUE.fuel;
    ship.x = WORLD.stationX;
    ship.y = WORLD.stationY - 160;
    ship.vx = 0;
    ship.vy = 0;
    addLog(`Rescue tug towed you home for ${RESCUE.cost} cr`);
    return true;
  }
  /** The pulse cannon's burst: Q. Wipes incoming shots in a ring and wounds pirates. */
  function fireBurst() {
    const lv = upgradeLevel('burst');
    if (lv <= 0 || ship.burstCooldown > 0 || state.docked) return false;
    const radius = BURST.radius + (lv - 1) * BURST.radiusPerLevel;
    const damage = BURST.damage + (lv - 1) * BURST.damagePerLevel;
    ship.burstCooldown = BURST.cooldownSeconds;
    state.fx.push({ kind: 'burst', x: ship.x, y: ship.y, r: radius, ttl: 0.6, max: 0.6 });
    let cleared = 0;
    for (let i = state.shots.length - 1; i >= 0; i -= 1) {
      const s = state.shots[i];
      if (Math.hypot(s.x - ship.x, s.y - ship.y) < radius) { state.shots.splice(i, 1); cleared += 1; }
    }
    for (const p of state.pirates) {
      if (Math.hypot(p.x - ship.x, p.y - ship.y) < radius) {
        p.hull -= damage;
        if (p.hull <= 0) destroyPirate(p);
      }
    }
    addLog(cleared > 0 ? `Shield burst cleared ${cleared} incoming shot${cleared === 1 ? '' : 's'}.` : 'Shield burst fired.');
    return true;
  }
  /** The jump drive: J, then a surveyed world (or any revealed site at level 3). */
  function jumpTo(x, y, isPoi) {
    const lv = upgradeLevel('jump');
    if (lv <= 0 || state.docked || state.stranded) return false;
    if (!isPoi) {
      const near = planets.some((p) => p.surveyed && Math.hypot(p.def.x - x, p.def.y - y) < p.def.radius + 60);
      if (!near) return false;
    } else if (lv < 3) {
      return false;
    }
    const cost = jumpCostTo(x, y);
    if (ship.fuel < cost) return false;
    ship.fuel -= cost;
    state.fx.push({ kind: 'jump', x: ship.x, y: ship.y, r: 30, ttl: 0.5, max: 0.5 });
    ship.x = clamp(x, 60, WORLD.width - 60);
    ship.y = clamp(y, 60, WORLD.height - 60);
    ship.vx = 0;
    ship.vy = 0;
    state.fx.push({ kind: 'jump', x: ship.x, y: ship.y, r: 30, ttl: 0.5, max: 0.5 });
    addLog(`Jumped for ${cost} fuel.`);
    return true;
  }
  function destroyPirate(p) {
    const i = state.pirates.indexOf(p);
    if (i >= 0) state.pirates.splice(i, 1);
    state.piratesDestroyed += 1;
    earn(50, 'pirate destroyed');
    for (const c of activeContracts()) {
      if (c.def.kind === 'bounty' && state.piratesDestroyed - c.killsAtAccept >= c.def.qty) completeContract(c);
    }
  }

  // ---- discoveries ---------------------------------------------------------
  function discoverPlanet(planet) {
    planet.surveyed = true;
    state.surveyed = surveyedCount();
    state.discovered += 1;
    state.codex.planets[planet.def.id] = planet.def.blurb;
    for (const oreId of planet.def.ores) state.codex.ores[oreId] = resourceById(oreId).blurb;
    addLog(`Surveyed ${planet.def.name} — ${planet.def.blurb}`);
    medal('first-scan');
    if (state.surveyed >= 6) medal('six-worlds');
    if (state.surveyed >= 12) medal('twelve-worlds');
    for (const c of activeContracts()) {
      if (c.def.kind === 'survey' && c.def.target === planet.def.id) completeContract(c);
    }
  }
  function discoverPoi(poi) {
    if (poi.done) return;
    poi.done = true;
    state.discovered += 1;
    state.codex.pois[poi.def.id] = poi.def.blurb;
    if (poi.def.type === 'derelict') {
      earn(120 + Math.floor(random() * 120), `salvaged ${poi.def.name}`);
      addLog(`Searched ${poi.def.name} — ${poi.def.blurb}`);
    } else if (poi.def.type === 'anomaly') {
      earn(200, `decoded ${poi.def.name}`);
      addLog(`Decoded ${poi.def.name} — ${poi.def.blurb}`);
    }
  }

  // ---- events ---------------------------------------------------------------
  function spawnEvent() {
    const kind = pick(random, ['cache', 'pirates', 'surge', 'storm']);
    if (kind === 'cache') {
      const a = random() * Math.PI * 2;
      state.event = { kind, x: clamp(ship.x + Math.cos(a) * 300, 100, WORLD.width - 100), y: clamp(ship.y + Math.sin(a) * 300, 100, WORLD.height - 100), ttl: 60, ore: pick(random, ['ferrite', 'ice', 'copper', 'silicate']), qty: 6 };
      addLog('Drifting cargo cache spotted nearby — fly to it and press E.');
    } else if (kind === 'pirates') {
      const a = random() * Math.PI * 2;
      state.pirates.push({ x: clamp(ship.x + Math.cos(a) * 420, 60, WORLD.width - 60), y: clamp(ship.y + Math.sin(a) * 420, 60, WORLD.height - 60), vx: 0, vy: 0, hull: PIRATE.hull, shotTimer: 1, target: 'ship' });
      addLog('Pirate on the scope — weapons hot.');
    } else if (kind === 'surge') {
      const ore = pick(random, RESOURCES);
      state.surge = { ore: ore.id, name: ore.name };
      state.surgeTimer = 60;
      addLog(`${ore.name} prices doubled for 60 seconds — sell now.`);
    } else {
      const a = random() * Math.PI * 2;
      state.event = { kind, x: clamp(ship.x + Math.cos(a) * 500, 200, WORLD.width - 200), y: clamp(ship.y + Math.sin(a) * 500, 200, WORLD.height - 200), ttl: 30, radius: 220 };
      addLog('Solar storm building nearby — keep clear, it burns hull.');
    }
    state.eventTimer = range(random, EVENT.minSeconds, EVENT.maxSeconds);
  }

  // ---- reset ------------------------------------------------------------------
  function reset() {
    ship.x = WORLD.stationX;
    ship.y = WORLD.stationY - 160;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.fuel = 120;
    ship.hull = 100;
    ship.invuln = 0;
    ship.cargo = {};
    ship.shipId = 'skiff';
    ship.upgrades = {};
    ship.cannonEnergy = 100;
    ship.cannonCooldown = 0;
    ship.burstCooldown = 0;
    ship.afterburning = false;
    ship.towing = null;
    applyShip();
    state.credits = 120;
    state.elapsed = 0;
    state.outcome = null;
    state.outcomeReason = '';
    state.docked = false;
    state.dockedAt = null;
    state.stranded = false;
    state.scanTarget = null;
    state.scanProgress = 0;
    state.mineTarget = null;
    state.cannonTarget = null;
    state.log = [];
    state.codex = { planets: {}, ores: {}, pois: {} };
    state.achievements = {};
    state.nestsDestroyed = 0;
    state.piratesDestroyed = 0;
    state.contractsDone = 0;
    state.creditsEarned = 0;
    state.surveyed = 0;
    state.discovered = 0;
    state.shots = [];
    state.bolts = [];
    state.pirates = [];
    state.fx = [];
    state.freighter = null;
    state.escort = null;
    state.escortTimer = 0;
    state.event = null;
    state.surge = null;
    for (const p of planets) { p.surveyed = false; p.scan = 0; }
    for (const poi of pois) { poi.done = false; poi.hull = poi.def.type === 'pirate' ? PIRATE.nestHull : 0; }
    for (const c of contracts) { c.status = 'offered'; c.progress = 0; c.timeLeft = 0; c.killsAtAccept = 0; }
    for (const ore of RESOURCES) state.market[ore.id] = 1;
    state.eventTimer = range(random, EVENT.minSeconds, EVENT.maxSeconds);
    addLog('Welcome to the Verge, pilot. Scan Meridian, then follow the contracts.');
    addLog('W thrust, A/D turn, E scan and dock, left mouse mines, right mouse fires the cannon. M for the map.');
  }

  // ---- a mid-game state, for the screenshots only --------------------------
  // The staged shots show the game with its content, not at the empty start: seven
  // worlds surveyed, a hold of mixed ore, five contracts done, two in progress, a Dart
  // with a cannon, and medals already earned. Real play never calls this.
  function stageDemo() {
    reset();
    const surveyIds = ['meridian', 'vela', 'kestrel', 'ember', 'glassmere', 'thornwall', 'halcyon'];
    for (const p of planets) {
      if (surveyIds.includes(p.def.id)) {
        p.surveyed = true;
        state.codex.planets[p.def.id] = p.def.blurb;
        for (const oreId of p.def.ores) state.codex.ores[oreId] = resourceById(oreId).blurb;
      }
    }
    state.surveyed = 7;
    state.discovered = 14;
    state.credits = 4200;
    state.creditsEarned = 8400;
    ship.cargo = { ferrite: 18, copper: 12, titanium: 6, ice: 10 };
    ship.upgrades = { drill: 2, cannon: 1, cargo: 1, scanner: 1 };
    ship.shipId = 'dart';
    applyShip();
    ship.fuel = 78;
    ship.hull = 74;
    ship.cannonEnergy = 64;
    // The ship, parked just off Halcyon Deep beside a rich titanium rock, so the
    // play shot shows a ship at work rather than a ship at the start line. It sits
    // 305 from Halcyon Deep's centre — just outside the courier's arrival radius
    // (284) — so the staged courier does not complete itself while the shot
    // settles, and the planet lands fully in frame with its label clear of the HUD.
    ship.x = 4100;
    ship.y = 3280;
    ship.angle = Math.atan2(3240 - 3280, 4160 - 4100);
    if (!asteroids.some((a) => Math.hypot(a.x - 4160, a.y - 3240) < 10)) {
      addAsteroid(4160, 3240, 'titanium', 8, 30);
    }
    state.achievements = { 'first-scan': true, 'first-ore': true, 'first-contract': true, 'six-worlds': true };
    const done = ['c01', 'c02', 'c13', 'c14', 'c22'];
    for (const c of contracts) {
      if (done.includes(c.def.id)) c.status = 'done';
    }
    state.contractsDone = 5;
    const active1 = contracts.find((c) => c.def.id === 'c05');
    if (active1) { active1.status = 'active'; active1.timeLeft = 0; }
    const active2 = contracts.find((c) => c.def.id === 'c23');
    if (active2) { active2.status = 'active'; active2.timeLeft = 75; }
    state.log = [
      { t: 812, text: 'Surveyed Halcyon Deep — A deep teal giant; its radiation belts bite the unwary.' },
      { t: 847, text: '+420 cr — sold 10 ore at Meridian Gate' },
      { t: 861, text: 'Contract complete: Rush to Glassmere' },
      { t: 872, text: 'Bought Pulse Cannon level 1 for 350 cr' },
      { t: 880, text: 'Pirate on the scope — weapons hot.' },
    ];
    state.elapsed = 884;
    return state;
  }

  // ---- one fixed step ---------------------------------------------------------
  function step(dt, control, harmless) {
    let events = 0;
    if (state.outcome) return events;
    state.elapsed += dt;

    // Market drift.
    state.marketTimer -= dt;
    if (state.marketTimer <= 0) {
      state.marketTimer += MARKET.driftSeconds;
      for (const ore of RESOURCES) state.market[ore.id] = clamp(state.market[ore.id] * (1 + (random() - 0.5) * 2 * MARKET.drift), MARKET.min, MARKET.max);
    }
    if (state.surge) {
      state.surgeTimer -= dt;
      if (state.surgeTimer <= 0) { state.surge = null; addLog('The price surge is over.'); }
    }
    // Random events.
    state.eventTimer -= dt;
    if (state.eventTimer <= 0) spawnEvent();
    if (state.event) {
      state.event.ttl -= dt;
      if (state.event.ttl <= 0) state.event = null;
    }
    // Visual effects age out.
    for (let i = state.fx.length - 1; i >= 0; i -= 1) {
      state.fx[i].ttl -= dt;
      if (state.fx[i].ttl <= 0) state.fx.splice(i, 1);
    }
    if (ship.burstCooldown > 0) ship.burstCooldown -= dt;
    if (ship.cannonCooldown > 0) ship.cannonCooldown -= dt;

    // Contract clocks.
    for (const c of activeContracts()) {
      if (c.def.deadline > 0) {
        c.timeLeft -= dt;
        if (c.timeLeft <= 0) failContract(c, 'the clock ran out.');
      }
    }
    // The escort convoy runs for the station while its contract is live.
    if (state.escort && state.escort.active) {
      const convoy = pois.find((p) => p.def.id === state.escort.convoyId);
      if (convoy) {
        const dx = WORLD.stationX - convoy.x;
        const dy = WORLD.stationY - convoy.y;
        const d = Math.hypot(dx, dy) || 1;
        const speed = 40;
        convoy.x += (dx / d) * speed * dt;
        convoy.y += (dy / d) * speed * dt;
        convoy.vx = 0;
        convoy.vy = 0;
        if (d < 220) {
          const c = contracts.find((x) => x.def.kind === 'escort' && x.status === 'active');
          state.escort.active = false;
          if (c) completeContract(c);
          addLog('Convoy Argent docked safe at Meridian Gate.');
        }
        state.escortTimer -= dt;
        if (state.escortTimer <= 0 && state.pirates.filter((p) => p.target === 'convoy').length < 2) {
          state.escortTimer = 25;
          const a = random() * Math.PI * 2;
          state.pirates.push({ x: clamp(convoy.x + Math.cos(a) * 420, 60, WORLD.width - 60), y: clamp(convoy.y + Math.sin(a) * 420, 60, WORLD.height - 60), vx: 0, vy: 0, hull: PIRATE.hull, shotTimer: 1, target: 'convoy' });
          addLog('Pirates are moving on Convoy Argent.');
        }
      }
    }

    if (state.docked) {
      checkContractsOnDock();
      if (control && control.undock) {
        state.docked = false;
        state.dockedAt = null;
        events |= EVENT_DOCK;
        addLog('Undocked. Fly safe.');
      }
      return events;
    }

    // Steering and thrust. The afterburner doubles thrust and triples the fuel burn;
    // a tow line drags, so a freighter in tow answers slower.
    const rotate = control ? control.rotate || 0 : 0;
    const thrusting = !!(control && control.thrust) && ship.fuel > 0 && !state.stranded;
    const burning = thrusting && !!(control && control.afterburner);
    ship.afterburning = burning;
    ship.angle += rotate * SHIP.turn * dt;
    if (thrusting) {
      const mul = (burning ? SHIP.afterburnerThrust : 1) * (ship.towing ? TOW.thrustMul : 1);
      ship.vx += Math.cos(ship.angle) * ship.thrust * mul * dt;
      ship.vy += Math.sin(ship.angle) * ship.thrust * mul * dt;
      ship.fuel = Math.max(0, ship.fuel - SHIP.thrustFuel * (burning ? SHIP.afterburnerFuel : 1) * dt);
    }
    if (control && control.brake) {
      ship.vx *= Math.max(0, 1 - SHIP.brake * dt);
      ship.vy *= Math.max(0, 1 - SHIP.brake * dt);
    }
    const drag = Math.max(0, 1 - SHIP.drag * dt);
    ship.vx *= drag;
    ship.vy *= drag;
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > SHIP.maxSpeed) {
      ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
      ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
    }
    ship.x = clamp(ship.x + ship.vx * dt, 40, WORLD.width - 40);
    ship.y = clamp(ship.y + ship.vy * dt, 40, WORLD.height - 40);
    if (ship.x <= 40 || ship.x >= WORLD.width - 40) ship.vx = -ship.vx * 0.4;
    if (ship.y <= 40 || ship.y >= WORLD.height - 40) ship.vy = -ship.vy * 0.4;
    ship.fuel = Math.max(0, ship.fuel - SHIP.idleFuel * dt);
    if (ship.fuel <= 0 && !state.stranded) {
      state.stranded = true;
      events |= EVENT_STRANDED;
      addLog('Fuel empty — you are stranded. Press E to call the rescue tug (400 cr).');
      if (state.credits < RESCUE.cost) {
        state.outcome = 'lost';
        state.outcomeReason = 'Stranded in the dark with no fuel and no credits for the rescue tug.';
        events |= EVENT_OVER;
        return events;
      }
    }
    // A freighter in tow trails behind the ship.
    if (state.freighter && state.freighter.attached) {
      state.freighter.x = ship.x - Math.cos(ship.angle) * 90;
      state.freighter.y = ship.y - Math.sin(ship.angle) * 90;
    }

    // Hazard rings burn hull.
    if (!harmless) {
      for (const planet of planets) {
        if (planet.def.hazard === 'none') continue;
        const d = Math.hypot(ship.x - planet.def.x, ship.y - planet.def.y);
        if (d < planet.def.radius + HAZARD.ring) {
          ship.hull -= HAZARD.dps * dt;
          if (Math.floor(state.elapsed * 2) !== Math.floor((state.elapsed - dt) * 2)) addLog(`Hazard: ${planet.def.hazard} near ${planet.def.name} is burning your hull.`);
        }
      }
      if (state.event && state.event.kind === 'storm') {
        if (Math.hypot(ship.x - state.event.x, ship.y - state.event.y) < state.event.radius) ship.hull -= HAZARD.dps * 1.5 * dt;
      }
    }

    // Asteroids drift and collide. A hard hit hurts once, then the ship is briefly
    // invulnerable so one bump cannot shred the hull step after step.
    if (ship.invuln > 0) ship.invuln = Math.max(0, ship.invuln - dt);
    for (const rock of asteroids) {
      rock.x += rock.vx * dt;
      rock.y += rock.vy * dt;
      rock.angle += rock.spin * dt;
      if (rock.x < 30 || rock.x > WORLD.width - 30) rock.vx = -rock.vx;
      if (rock.y < 30 || rock.y > WORLD.height - 30) rock.vy = -rock.vy;
      if (!harmless && overlaps(ship.x, ship.y, 14, rock.x, rock.y, rock.radius)) {
        const impact = Math.hypot(ship.vx, ship.vy);
        ship.x += (ship.x - rock.x) * 0.06;
        ship.y += (ship.y - rock.y) * 0.06;
        if (impact > SHIP.collideSpeed && ship.invuln <= 0) {
          ship.hull -= SHIP.collideDamage;
          ship.invuln = 1;
          events |= EVENT_HIT;
          addLog('Hull strike on an asteroid.');
        }
      }
    }
    // Planets are solid: push the ship out, hard hits hurt. A ship exactly on the centre
    // is pushed straight up instead of dividing by zero and staying stuck.
    for (const planet of planets) {
      const d = Math.hypot(ship.x - planet.def.x, ship.y - planet.def.y);
      if (d < planet.def.radius + 14) {
        const push = (planet.def.radius + 14 - d) || 1;
        const nx = d < 1 ? 0 : (ship.x - planet.def.x) / d;
        const ny = d < 1 ? -1 : (ship.y - planet.def.y) / d;
        ship.x += nx * push;
        ship.y += ny * push;
        if (!harmless && speed > SHIP.collideSpeed && ship.invuln <= 0) {
          ship.hull -= SHIP.collideDamage;
          ship.invuln = 1;
          events |= EVENT_HIT;
          addLog(`Hull strike on ${planet.def.name}.`);
        }
      }
    }

    // The tractor beam: caches slide toward the ship, and nearby rocks drift closer,
    // so mining never means chasing a pebble across the sky.
    const tractorLv = upgradeLevel('tractor');
    if (tractorLv > 0 && !harmless) {
      const radius = TRACTOR.radius + (tractorLv - 1) * TRACTOR.radiusPerLevel;
      if (state.event && state.event.kind === 'cache') {
        const d = Math.hypot(state.event.x - ship.x, state.event.y - ship.y);
        if (d < radius && d > 10) {
          state.event.x += ((ship.x - state.event.x) / d) * TRACTOR.pull * dt;
          state.event.y += ((ship.y - state.event.y) / d) * TRACTOR.pull * dt;
        }
      }
      for (const rock of asteroids) {
        if (rock.amount <= 0) continue;
        const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
        if (d < radius && d > 60) {
          rock.vx += ((ship.x - rock.x) / d) * 12 * dt;
          rock.vy += ((ship.y - rock.y) / d) * 12 * dt;
        }
      }
    }

    // Scanning: hold E near an unsurveyed world or an anomaly.
    const interacting = !!(control && control.interact);
    let scanTarget = null;
    if (interacting && !harmless) {
      for (const planet of planets) {
        if (planet.surveyed) continue;
        const d = Math.hypot(ship.x - planet.def.x, ship.y - planet.def.y);
        if (d < planet.def.radius + ship.scanRange) { scanTarget = planet; break; }
      }
      if (!scanTarget) {
        for (const poi of pois) {
          if (poi.def.type !== 'anomaly' || poi.done) continue;
          if (Math.hypot(ship.x - poi.x, ship.y - poi.y) < ship.scanRange + 40) { scanTarget = poi; break; }
        }
      }
    }
    if (scanTarget) {
      state.scanTarget = scanTarget.def.id;
      state.scanProgress += (dt / SCAN.seconds) * ship.scanSpeed;
      if (state.scanProgress >= 1) {
        state.scanProgress = 0;
        if ('surveyed' in scanTarget) discoverPlanet(scanTarget);
        else discoverPoi(scanTarget);
        events |= EVENT_SCAN;
        events |= EVENT_DISCOVER;
      }
    } else {
      state.scanTarget = null;
      state.scanProgress = Math.max(0, state.scanProgress - dt * 0.5);
    }

    // Points of interest drift: convoys travel their lane, the rest hold position.
    for (const poi of pois) {
      if (state.escort && state.escort.active && poi.def.id === state.escort.convoyId) continue;
      if (poi.vx === 0 && poi.vy === 0) continue;
      poi.x += poi.vx * dt;
      poi.y += poi.vy * dt;
      if (poi.x < 120 || poi.x > WORLD.width - 120) poi.vx = -poi.vx;
      if (poi.y < 120 || poi.y > WORLD.height - 120) poi.vy = -poi.vy;
    }

    // Mining laser: hold the left mouse button; it mines the nearest rock in range.
    const mining = !!(control && control.mine) && !harmless;
    if (mining && ship.mineHeat < 1) {
      const ax = control.aimX !== undefined ? control.aimX : ship.x + Math.cos(ship.angle) * 200;
      const ay = control.aimY !== undefined ? control.aimY : ship.y + Math.sin(ship.angle) * 200;
      let best = null;
      let bestD = MINE.range;
      for (const rock of asteroids) {
        if (rock.amount <= 0) continue;
        if (Math.hypot(rock.x - ship.x, rock.y - ship.y) > MINE.range + rock.radius) continue;
        const d = Math.hypot(rock.x - ax, rock.y - ay);
        if (d < bestD + rock.radius) { best = rock; bestD = d; }
      }
      state.mineTarget = best;
      if (best) {
        const ore = resourceById(best.ore);
        if (ship.drill < ore.drill) {
          if (Math.floor(state.elapsed * 2) !== Math.floor((state.elapsed - dt) * 2)) addLog(`${ore.name} needs a drill level ${ore.drill} — upgrade at Meridian Gate.`);
        } else if (cargoUsed() >= ship.cargoMax) {
          if (Math.floor(state.elapsed * 2) !== Math.floor((state.elapsed - dt) * 2)) addLog('Cargo hold full — sell at Meridian Gate.');
          medal('full-cargo');
        } else {
          const gained = MINE.yieldPerSecond * ship.mineSpeed * dt;
          best.amount = Math.max(0, best.amount - gained);
          ship.cargo[best.ore] = (ship.cargo[best.ore] || 0) + gained;
          if (best.amount <= 0) addLog(`Depleted a ${ore.name} rock.`);
          if (!state.codex.ores[best.ore]) {
            state.codex.ores[best.ore] = ore.blurb;
            medal('first-ore');
          }
          ship.mineHeat = Math.min(1, ship.mineHeat + dt / MINE.overheatSeconds);
        }
      }
    } else {
      state.mineTarget = null;
      ship.mineHeat = Math.max(0, ship.mineHeat - dt * 0.5);
    }

    // Pulse cannon: hold the right mouse button. Bolts fly to the aim point and hurt
    // pirates and nests — never rocks. Firing spends energy; it comes back at rest.
    const firing = !!(control && control.cannon) && !harmless && upgradeLevel('cannon') > 0;
    if (firing && ship.cannonEnergy > 0) {
      const ax = control.aimX !== undefined ? control.aimX : ship.x + Math.cos(ship.angle) * 300;
      const ay = control.aimY !== undefined ? control.aimY : ship.y + Math.sin(ship.angle) * 300;
      const dx = ax - ship.x;
      const dy = ay - ship.y;
      const d = Math.hypot(dx, dy) || 1;
      ship.cannonCooldown -= dt;
      if (ship.cannonCooldown <= 0) {
        ship.cannonCooldown = 1 / cannonFireRate();
        const damage = cannonDamagePerSecond() / cannonFireRate();
        state.bolts.push({ x: ship.x + (dx / d) * 24, y: ship.y + (dy / d) * 24, vx: (dx / d) * CANNON.boltSpeed, vy: (dy / d) * CANNON.boltSpeed, life: CANNON.range / CANNON.boltSpeed, damage });
        events |= EVENT_CANNON;
      }
      ship.cannonEnergy = Math.max(0, ship.cannonEnergy - CANNON.drainPerSecond * dt);
    } else {
      ship.cannonEnergy = Math.min(CANNON.energyMax, ship.cannonEnergy + CANNON.regenPerSecond * dt);
    }
    // Bolts fly and hit pirates or nests.
    for (let i = state.bolts.length - 1; i >= 0; i -= 1) {
      const b = state.bolts[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      let dead = b.life <= 0 || b.x < 0 || b.x > WORLD.width || b.y < 0 || b.y > WORLD.height;
      if (!dead) {
        for (const p of state.pirates) {
          if (overlaps(b.x, b.y, 4, p.x, p.y, 16)) {
            p.hull -= b.damage;
            dead = true;
            if (p.hull <= 0) destroyPirate(p);
            break;
          }
        }
      }
      if (!dead) {
        for (const poi of pois) {
          if (poi.def.type !== 'pirate' || poi.done) continue;
          if (overlaps(b.x, b.y, 4, poi.x, poi.y, 46)) {
            poi.hull -= b.damage;
            dead = true;
            if (poi.hull <= 0) {
              poi.done = true;
              state.nestsDestroyed += 1;
              earn(150, `destroyed ${poi.def.name}`);
              addLog(`Destroyed ${poi.def.name}. The lane is safe — for now.`);
              if (state.nestsDestroyed >= 3) medal('pirate-hunter');
              for (const c of activeContracts()) {
                if (c.def.kind === 'clear' && c.def.target === poi.def.id) completeContract(c);
              }
            }
            break;
          }
        }
      }
      if (dead) state.bolts.splice(i, 1);
    }

    // Pirate ships chase and shoot — their target, or the convoy they are hunting.
    for (const p of state.pirates) {
      const convoy = p.target === 'convoy' && state.escort
        ? pois.find((q) => q.def.id === state.escort.convoyId)
        : null;
      const tx = convoy ? convoy.x : ship.x;
      const ty = convoy ? convoy.y : ship.y;
      const dx = tx - p.x;
      const dy = ty - p.y;
      const d = Math.hypot(dx, dy) || 1;
      p.vx += (dx / d) * PIRATE.shipSpeed * dt * 2;
      p.vy += (dy / d) * PIRATE.shipSpeed * dt * 2;
      const ps = Math.hypot(p.vx, p.vy);
      if (ps > PIRATE.shipSpeed) { p.vx = (p.vx / ps) * PIRATE.shipSpeed; p.vy = (p.vy / ps) * PIRATE.shipSpeed; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.shotTimer -= dt;
      if (p.shotTimer <= 0 && d < PIRATE.range && !harmless) {
        p.shotTimer = PIRATE.shotSeconds;
        state.shots.push({ x: p.x, y: p.y, vx: (dx / d) * PIRATE.shotSpeed, vy: (dy / d) * PIRATE.shotSpeed, life: 2, damage: PIRATE.damage, target: p.target });
      }
    }
    // Pirate nests launch a ship now and then, and shoot at ships that come close.
    for (const poi of pois) {
      if (poi.def.type !== 'pirate' || poi.done) continue;
      const d = Math.hypot(ship.x - poi.x, ship.y - poi.y);
      if (d < 700 && state.pirates.length < 3 && random() < dt * 0.04) {
        state.pirates.push({ x: poi.x + range(random, -40, 40), y: poi.y + range(random, -40, 40), vx: 0, vy: 0, hull: PIRATE.hull, shotTimer: 1, target: 'ship' });
        addLog('A pirate launched from the nest.');
      }
      if (!harmless && d < PIRATE.nestRange) {
        poi.shotTimer = (poi.shotTimer || 0) - dt;
        if (poi.shotTimer <= 0) {
          poi.shotTimer = PIRATE.nestShotSeconds;
          const dx = ship.x - poi.x;
          const dy = ship.y - poi.y;
          const dd = Math.hypot(dx, dy) || 1;
          state.shots.push({ x: poi.x, y: poi.y, vx: (dx / dd) * PIRATE.shotSpeed, vy: (dy / dd) * PIRATE.shotSpeed, life: 2, damage: PIRATE.damage, target: 'ship' });
        }
      }
    }
    // Shots fly and hit the ship — or, on an escort run, the convoy they are hunting.
    for (let i = state.shots.length - 1; i >= 0; i -= 1) {
      const s = state.shots[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (s.life <= 0 || s.x < 0 || s.x > WORLD.width || s.y < 0 || s.y > WORLD.height) { state.shots.splice(i, 1); continue; }
      if (s.target === 'convoy' && state.escort && state.escort.active) {
        const convoy = pois.find((q) => q.def.id === state.escort.convoyId);
        if (convoy && overlaps(s.x, s.y, 4, convoy.x, convoy.y, 30)) {
          state.escort.hull -= s.damage;
          state.shots.splice(i, 1);
          if (state.escort.hull <= 0) {
            state.escort.active = false;
            const c = contracts.find((x) => x.def.kind === 'escort' && x.status === 'active');
            if (c) failContract(c, 'Convoy Argent was destroyed.');
          }
          continue;
        }
      }
      if (!harmless && overlaps(s.x, s.y, 4, ship.x, ship.y, 14)) {
        if (ship.invuln <= 0) {
          ship.hull -= s.damage;
          ship.invuln = 0.4;
          events |= EVENT_HIT;
        }
        state.shots.splice(i, 1);
      }
    }

    // Docking: E near the station or a convoy opens its panel. A world or anomaly that
    // still needs scanning wins over docking: the ship starts on top of Meridian, and
    // without this the first E press would dock the ship and the scan could never run
    // (a docked ship returns from step before the scan block). Once the world is
    // surveyed, E docks.
    if (interacting && !harmless && !scanTarget) {
      const sd = Math.hypot(ship.x - WORLD.stationX, ship.y - WORLD.stationY);
      if (sd < DOCK.stationRange) {
        state.docked = true;
        state.dockedAt = 'station';
        ship.vx = 0;
        ship.vy = 0;
        events |= EVENT_DOCK;
        addLog('Docked at Meridian Gate. S sells ore, F refuels, R repairs, 1-0 buys upgrades.');
        checkContractsOnDock();
      } else {
        for (const poi of pois) {
          if (poi.def.type === 'convoy' && Math.hypot(ship.x - poi.x, ship.y - poi.y) < DOCK.range) {
            state.docked = true;
            state.dockedAt = poi.def.id;
            ship.vx = 0;
            ship.vy = 0;
            events |= EVENT_DOCK;
            addLog(`Alongside ${poi.def.name}. They buy ore at a premium and sell fuel dear.`);
            break;
          }
        }
      }
      // A drifting cache is collected with E.
      if (state.event && state.event.kind === 'cache' && Math.hypot(ship.x - state.event.x, ship.y - state.event.y) < 90) {
        const ore = resourceById(state.event.ore);
        if (cargoUsed() + state.event.qty <= ship.cargoMax) {
          ship.cargo[state.event.ore] = (ship.cargo[state.event.ore] || 0) + state.event.qty;
          addLog(`Recovered a cache: ${state.event.qty} ${ore.name}.`);
        } else {
          earn(90, 'sold a drifting cache on the spot');
        }
        state.event = null;
      }
      // A derelict is searched with E.
      for (const poi of pois) {
        if (poi.def.type === 'derelict' && !poi.done && Math.hypot(ship.x - poi.x, ship.y - poi.y) < DOCK.range) discoverPoi(poi);
      }
      // A stranded freighter takes the tow line with E.
      if (state.freighter && !state.freighter.attached && Math.hypot(ship.x - state.freighter.x, ship.y - state.freighter.y) < DOCK.range) {
        state.freighter.attached = true;
        ship.towing = 'freighter';
        addLog('Tow line attached. Haul the freighter back to Meridian Gate — you fly slow now.');
      }
    }

    // Courier: reaching the target world in time completes it.
    for (const c of activeContracts()) {
      if (c.def.kind !== 'courier') continue;
      const planet = planetById(c.def.target);
      if (planet && Math.hypot(ship.x - planet.x, ship.y - planet.y) < planet.radius + 200) completeContract(c);
    }

    // Win and lose.
    if (!harmless) {
      if (ship.hull <= 0) {
        ship.hull = 0;
        state.outcome = 'lost';
        state.outcomeReason = 'Your ship broke apart in the dark.';
        events |= EVENT_OVER;
      } else if (state.surveyed >= GOAL.worldsToSurvey && state.credits >= GOAL.creditsToBank) {
        state.outcome = 'won';
        state.outcomeReason = `Survey complete: all ${GOAL.worldsToSurvey} worlds charted and ${GOAL.creditsToBank.toLocaleString()} credits banked.`;
        events |= EVENT_OVER;
        addLog('SURVEY COMPLETE — the Verge is yours, pilot.');
      }
    }
    return events;
  }

  reset();
  return {
    state, planets, asteroids, pois, contracts, reset, step, stageDemo,
    sellAll, buyFuelFull, repairFull, buyUpgrade, buyShip, acceptContract, callRescue,
    fireBurst, jumpTo, jumpCostTo, cargoUsed, shipStats, upgradeLevel, sellPriceOf,
    activeContracts, surveyedCount, cannonDamagePerSecond,
  };
}
