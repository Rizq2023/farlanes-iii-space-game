// FARLANES III — every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. The sector itself is 6000x4200: big enough that a run to the far worlds
// costs real fuel, small enough that no trip is ever a dull minute of straight flight.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Ship handling. thrustFuel is the price of speed: a full-throttle run to a far world
 *  costs most of a tank, so fuel is a plan, not a number that only goes down slowly. */
export const SHIP = {
  turn: 3.2,
  drag: 0.55,
  maxSpeed: 400,
  brake: 2.6,
  thrustFuel: 2.6,
  idleFuel: 0.06,
  collideDamage: 22,
  collideSpeed: 240,
  afterburnerThrust: 2.0,
  afterburnerFuel: 3.0,
};

/** Scanning: hold E near a world or an anomaly; progress fills, then the discovery lands. */
export const SCAN = { range: 220, rangePerLevel: 0.4, seconds: 4, speedPerLevel: 0.5 };

/** Mining: hold the left mouse button on an asteroid. yield is ore per second at drill 1. */
export const MINE = { range: 260, yieldPerSecond: 1.6, speedPerLevel: 0.6, overheatSeconds: 9 };

/** The pulse cannon: a weapon, not a mining beam. Hold the right mouse button; it fires
 *  bolts at the aim point and spends energy, which comes back when you stop firing. */
export const CANNON = {
  range: 520,
  damagePerSecond: 90,
  damagePerLevel: 0.5,
  energyMax: 100,
  drainPerSecond: 45,
  regenPerSecond: 25,
  boltSpeed: 640,
};

/** The shield burst: press Q. It wipes incoming shots in a ring around the ship and, at
 *  higher levels, wounds the pirates inside it. Then it needs time to charge again. */
export const BURST = {
  radius: 240,
  radiusPerLevel: 80,
  cooldownSeconds: 10,
  damage: 25,
  damagePerLevel: 15,
};

/** The jump drive: press J, then pick a surveyed world on the map. The jump burns fuel
 *  by distance, so it saves time, never fuel. */
export const JUMP = { fuelPerUnit: 1 / 40, minFuel: 20 };

/** The tractor beam: loose ore and drifting caches slide toward the ship on their own. */
export const TRACTOR = { radius: 200, radiusPerLevel: 120, pull: 140 };

/** Docking: how close to the station (or a convoy) the dock prompt appears. */
export const DOCK = { range: 150, stationRange: 190 };

/** The market: prices drift a little every few seconds, never far from base. */
export const MARKET = { driftSeconds: 7, drift: 0.06, min: 0.8, max: 1.25 };

/** Hazards: damage per second while inside a world's hazard ring. */
export const HAZARD = { dps: 6, ring: 40 };

/** Pirates: a nest's gun range, shot speed and damage; a pirate ship's speed and hull.
 *  A pirate is a fight now, not a one-second chore: 45 hull against a 90-damage cannon
 *  still takes aim, and its shots sting if you sit still. */
export const PIRATE = {
  range: 340,
  shotSpeed: 340,
  damage: 11,
  shotSeconds: 1.3,
  shipSpeed: 185,
  hull: 45,
  nestHull: 90,
  nestRange: 360,
  nestShotSeconds: 1.6,
};

/** Events: a random event every 90 to 150 seconds. */
export const EVENT = { minSeconds: 90, maxSeconds: 150 };

/** The rescue tug: what a stranded pilot pays, and the fuel it leaves them with. */
export const RESCUE = { cost: 400, fuel: 25 };

/** Towing a freighter home: the tow line drags, so the ship answers slower. */
export const TOW = { thrustMul: 0.6 };

export const PALETTE = {
  backdrop: '#070a12',
  space: '#0b1020',
  nebula1: '#1a2340',
  nebula2: '#241a3a',
  nebula3: '#12283a',
  star: '#e8ecf4',
  station: '#f2c94c',
  stationRing: '#d8a93a',
  ship: '#7fd4ff',
  shipDark: '#2a6a8a',
  flame: '#ffb347',
  laser: '#7dffb0',
  cannon: '#ffb347',
  scan: '#7fd4ff',
  panel: '#141a2a',
  panelEdge: '#2a3550',
  text: '#eef1f5',
  muted: '#93a0b8',
  dim: '#5c6a84',
  credit: '#f2c94c',
  fuel: '#4fc3f7',
  hull: '#e5534b',
  good: '#7dffb0',
  warn: '#ffb347',
  bad: '#e5534b',
  planetLabel: '#dfe6f2',
  log: '#b8c4d8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'farlanes-iii.best';
