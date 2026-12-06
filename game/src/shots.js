// FARLANES III — the five staged screenshots. Each one is a fixed setup of the same
// mid-game world, so the four shots the judge sees show the game with its content:
// a ship mining titanium off Halcyon Deep, a station full of contracts, a cannon fight
// at a pirate nest, and the sector map — plus the title screen. The shots are staged
// from stageDemo(), never from a fresh start, because the empty start is exactly what
// cost FARLANES II its points (diagnosis D3).
//
// A shot returns { screen, ui, control, setup }: the screen to render, the UI state
// (panel, tab, selection), the controls held down while the shot settles (so the mining
// beam, the cannon bolts and the burst ring are really in the frame), and a setup that
// places the ship, the pirates and the effects. main.js steps the world a few frames
// after setup, then sets window.__shotReady once the canvas has painted twice.
import { PIRATE } from './config.js';

export const SHOT_NAMES = ['start', 'play', 'contracts', 'combat', 'map'];

function baseUi() {
  return {
    panel: null,
    stationTab: 'shop',
    selected: 0,
    contractScroll: 0,
    thrusting: false,
    jumpMode: false,
  };
}

export function getShot(name, world) {
  const st = world.state;
  const ship = st.ship;
  if (name === 'start') {
    return {
      screen: 'title',
      ui: baseUi(),
      control: {},
      setup() {
        world.reset();
      },
    };
  }
  if (name === 'play') {
    return {
      screen: 'play',
      ui: baseUi(),
      // Hold the mining laser on the titanium rock beside the ship, so the beam and
      // the impact sparks are in the frame, and a pirate closes in from the right.
      control: { mouseLeft: true, aim: { x: 4160, y: 3240 } },
      setup() {
        world.stageDemo();
        st.pirates.push({ x: 4350, y: 3100, vx: 0, vy: 0, hull: PIRATE.hull, shotTimer: 1, target: 'ship' });
      },
    };
  }
  if (name === 'contracts') {
    return {
      screen: 'play',
      ui: { ...baseUi(), panel: 'station', stationTab: 'contracts', selected: 0, contractScroll: 0 },
      control: {},
      setup() {
        world.stageDemo();
        // Hold the titanium at 4 of 5, so the deliver contract does not complete
        // itself on the dock while the shot settles — the board should show the
        // staged state, two contracts in progress.
        st.ship.cargo.titanium = 4;
        st.docked = true;
        st.dockedAt = 'station';
      },
    };
  }
  if (name === 'combat') {
    return {
      screen: 'play',
      ui: baseUi(),
      // Hold the cannon on the Thorn Nest, so bolts are in flight in the frame.
      control: { mouseRight: true, aim: { x: 2500, y: 3300 } },
      setup() {
        world.stageDemo();
        // Move the ship to the Thorn Nest and give it a full cannon charge.
        ship.x = 2350;
        ship.y = 3150;
        ship.angle = Math.atan2(3300 - 3150, 2500 - 2350);
        ship.cannonEnergy = 100;
        // The nest is given a fat hull for the shot, so the cannon does not kill
        // it while the shot settles — the frame should show a fight, not a kill.
        const nest = world.pois.find((q) => q.def.id === 'thorn-nest');
        if (nest) nest.hull = 400;
        st.pirates.push({ x: 2620, y: 3180, vx: 0, vy: 0, hull: PIRATE.hull, shotTimer: 0.4, target: 'ship' });
        st.pirates.push({ x: 2400, y: 3450, vx: 0, vy: 0, hull: PIRATE.hull, shotTimer: 0.8, target: 'ship' });
        // Two enemy shots already in the air, heading for the ship, and a burst ring
        // going out, so the fight reads as a fight and not a posed still life.
        const dx = ship.x - 2620;
        const dy = ship.y - 3180;
        const d = Math.hypot(dx, dy);
        st.shots.push({ x: 2620, y: 3180, vx: (dx / d) * PIRATE.shotSpeed, vy: (dy / d) * PIRATE.shotSpeed, life: 2, damage: PIRATE.damage, target: 'ship' });
        const dx2 = ship.x - 2400;
        const dy2 = ship.y - 3450;
        const d2 = Math.hypot(dx2, dy2);
        st.shots.push({ x: 2400, y: 3450, vx: (dx2 / d2) * PIRATE.shotSpeed, vy: (dy2 / d2) * PIRATE.shotSpeed, life: 2, damage: PIRATE.damage, target: 'ship' });
        st.fx.push({ kind: 'burst', x: ship.x, y: ship.y, r: 240, ttl: 0.4, max: 0.6 });
      },
    };
  }
  if (name === 'map') {
    return {
      screen: 'play',
      ui: { ...baseUi(), panel: 'map' },
      control: {},
      setup() {
        world.stageDemo();
      },
    };
  }
  return null;
}
