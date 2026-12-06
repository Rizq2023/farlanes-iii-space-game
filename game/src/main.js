// FARLANES III — the boot and the loop: five screens, five panels, one jump mode, and
// the staged screenshots. The loop runs the world at a fixed 1/60 step, reads the input
// once per frame, and hands the renderer the world, the screen, the UI state and the time.
//
// Screens: title → play → paused / over / won. Panels (only in play): station, convoy,
// codex, map, help. The jump drive (J) opens the map in jump mode; a click on a green
// surveyed world jumps there. Docking opens the station or the convoy panel by itself;
// E undocks. Space starts the game and restarts it after an ending.
//
// Shot mode (?shot=play etc.) stages one of the five screenshots: the shot's setup runs
// once, its controls are held while the world settles, and window.__shotReady is set
// after two paints and at least twenty simulation steps, so the mining beam, the cannon
// bolts and the burst ring are really in the frame when the harness captures it.
import { createWorld } from './world.js';
import { createRenderer, SCREEN_TITLE, SCREEN_PLAY, SCREEN_PAUSED, SCREEN_OVER, SCREEN_WON } from './render.js';
import {
  createInput,
  ACTION_CONFIRM, ACTION_PAUSE, ACTION_MAP, ACTION_CODEX, ACTION_HELP, ACTION_TAB,
  ACTION_ACCEPT, ACTION_SELL, ACTION_REFUEL, ACTION_REPAIR, ACTION_UNDOCK,
  ACTION_INTERACT_PRESS, ACTION_BURST, ACTION_JUMP, ACTION_BUYSHIP,
} from './input.js';
import { getShot, SHOT_NAMES } from './shots.js';
import { BEST_KEY, STEP } from './config.js';
import { UPGRADES, SHIPS } from './data.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(window.location.search);
const seedParam = params.get('seed');
const shotName = params.get('shot');

// A fixed seed makes a screenshot reproducible; no seed means a fresh sector.
function seededRandom(seedText) {
  let a = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    a ^= seedText.charCodeAt(i);
    a = Math.imul(a, 16777619);
  }
  let s = a >>> 0;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const world = createWorld(seedParam ? seededRandom(seedParam) : Math.random);
const renderer = createRenderer(canvas);
const input = createInput(canvas);

let screen = SCREEN_TITLE;
let best = 0;
try {
  best = Number(window.localStorage.getItem(BEST_KEY) || 0) || 0;
} catch (e) {
  best = 0;
}
const ui = {
  panel: null,
  stationTab: 'shop',
  selected: 0,
  contractScroll: 0,
  thrusting: false,
  jumpMode: false,
};
let lastLogLength = 0;
let lastAnnounced = '';

function announce(text) {
  if (text === lastAnnounced) return;
  lastAnnounced = text;
  if (statusEl) statusEl.textContent = text;
}

function saveBest() {
  const surveyed = world.surveyedCount();
  if (surveyed > best) {
    best = surveyed;
    try {
      window.localStorage.setItem(BEST_KEY, String(best));
    } catch (e) {
      // Best score is a nicety; a blocked store must never stop the game.
    }
  }
}

function closePanel() {
  ui.panel = null;
  ui.jumpMode = false;
}

function openPanel(name) {
  ui.panel = name;
  ui.selected = 0;
  ui.contractScroll = 0;
  if (name === 'station') ui.stationTab = 'shop';
}

// ---- shot mode ---------------------------------------------------------------
const shot = shotName && SHOT_NAMES.includes(shotName) ? getShot(shotName, world) : null;
let shotReady = false;
let paints = 0;
let simSteps = 0;
if (shot) {
  shot.setup();
  screen = shot.screen;
  Object.assign(ui, shot.ui);
  window.__shotReady = false;
}

// ---- actions -----------------------------------------------------------------
function handleActions(actions, digit, select) {
  const st = world.state;
  if (actions & ACTION_PAUSE) {
    if (screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused. Press P to resume.');
    } else if (screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Resumed.');
    }
  }
  if (screen === SCREEN_TITLE) {
    if (actions & ACTION_CONFIRM) {
      screen = SCREEN_PLAY;
      world.reset();
      announce('Launched. Scan Meridian, then follow the contracts.');
    }
    return;
  }
  if (screen === SCREEN_OVER || screen === SCREEN_WON) {
    if (actions & ACTION_CONFIRM) {
      world.reset();
      screen = SCREEN_PLAY;
      closePanel();
      announce('A new survey begins.');
    }
    return;
  }
  if (screen !== SCREEN_PLAY) return;

  // Panel toggles.
  if (actions & ACTION_MAP) {
    if (ui.panel === 'map') closePanel();
    else openPanel('map');
  }
  if (actions & ACTION_CODEX) {
    if (ui.panel === 'codex') closePanel();
    else openPanel('codex');
  }
  if (actions & ACTION_HELP) {
    if (ui.panel === 'help') closePanel();
    else openPanel('help');
  }
  if (actions & ACTION_JUMP) {
    if (ui.panel === 'map' && ui.jumpMode) closePanel();
    else {
      openPanel('map');
      ui.jumpMode = true;
      announce('Jump mode: click a green surveyed world to jump there.');
    }
  }
  if (actions & ACTION_BURST) world.fireBurst();

  // Docked: the station and the convoy answer S, F, R and E.
  if (st.docked) {
    if (actions & ACTION_SELL) world.sellAll();
    if (actions & ACTION_REFUEL) world.buyFuelFull();
    if (actions & ACTION_REPAIR) world.repairFull();
    if (actions & (ACTION_INTERACT_PRESS | ACTION_UNDOCK)) {
      // E undocks. The world handles the undock on the next step; close the panel now.
      ui._undock = true;
      closePanel();
      announce('Undocked. Fly safe.');
    }
  }

  // Station panel: Tab cycles the tabs, digits buy upgrades, arrows pick a row,
  // Enter takes a contract, B buys a ship.
  if (ui.panel === 'station') {
    if (actions & ACTION_TAB) {
      ui.stationTab = ui.stationTab === 'shop' ? 'contracts' : ui.stationTab === 'contracts' ? 'ships' : 'shop';
      ui.selected = 0;
      ui.contractScroll = 0;
    }
    if (digit > 0 && ui.stationTab === 'shop') {
      const up = UPGRADES[digit - 1];
      if (up) world.buyUpgrade(up.id);
    }
    if (select.up > 0 || select.down > 0) {
      const rows = ui.stationTab === 'contracts'
        ? world.contracts.filter((c) => c.status !== 'done' && c.status !== 'failed').length
        : ui.stationTab === 'ships' ? SHIPS.length : 0;
      if (rows > 0) {
        ui.selected = (ui.selected + (select.down > 0 ? 1 : 0) - (select.up > 0 ? 1 : 0) + rows) % rows;
        if (ui.stationTab === 'contracts') {
          const visible = 13;
          if (ui.selected < ui.contractScroll) ui.contractScroll = ui.selected;
          if (ui.selected >= ui.contractScroll + visible) ui.contractScroll = ui.selected - visible + 1;
        }
      }
    }
    if (actions & ACTION_ACCEPT && ui.stationTab === 'contracts') {
      const rows = world.contracts.filter((c) => c.status !== 'done' && c.status !== 'failed');
      const c = rows[ui.selected];
      if (c) world.acceptContract(c.def.id);
    }
    if (actions & ACTION_BUYSHIP && ui.stationTab === 'ships') {
      const shipDef = SHIPS[ui.selected];
      if (shipDef) world.buyShip(shipDef.id);
    }
  }

  // Enter takes a contract; it arrives as ACTION_ACCEPT (Enter also queues
  // ACTION_CONFIRM, which the title and ending screens use, so it is not
  // handled again here).
}

function handleClicks() {
  for (const click of input.takeClicks()) {
    if (screen === SCREEN_TITLE) {
      screen = SCREEN_PLAY;
      world.reset();
      announce('Launched. Scan Meridian, then follow the contracts.');
      continue;
    }
    if (screen !== SCREEN_PLAY) continue;
    // Jump mode: a click on the map jumps to a surveyed world.
    if (ui.panel === 'map' && ui.jumpMode) {
      const f = renderer.toField(click.x, click.y);
      // The map panel draws the sector in a box at (180, 140), 920 x 470.
      const mx = 180;
      const my = 140;
      const mw = 920;
      const mh = 470;
      if (f.x >= mx && f.x <= mx + mw && f.y >= my && f.y <= my + mh) {
        const wx = ((f.x - mx) / mw) * 6000;
        const wy = ((f.y - my) / mh) * 4200;
        if (world.jumpTo(wx, wy)) {
          closePanel();
          announce('Jump complete.');
        } else {
          announce('Cannot jump there — the world must be surveyed first.');
        }
      }
      continue;
    }
    // Station tabs, by click.
    if (ui.panel === 'station') {
      const f = renderer.toField(click.x, click.y);
      const tabs = ['shop', 'contracts', 'ships'];
      for (let i = 0; i < 3; i += 1) {
        const tx = 224 + i * 180;
        if (f.x >= tx && f.x <= tx + 168 && f.y >= 148 && f.y <= 182) {
          ui.stationTab = tabs[i];
          ui.selected = 0;
          ui.contractScroll = 0;
        }
      }
    }
  }
}

// ---- the loop ------------------------------------------------------------------
let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;

  const actions = input.takeActions();
  const digit = input.takeDigit();
  const select = input.takeSelect();
  if (!shot) {
    handleActions(actions, digit, select);
    handleClicks();
  }

  // The control for this frame: the player's holds, or the shot's held controls.
  const aim = input.aim();
  const aimWorld = renderer.toWorld(aim.x, aim.y);
  const control = {
    rotate: input.direction(),
    thrust: input.thrusting(),
    afterburner: input.afterburner(),
    brake: input.braking(),
    interact: input.interacting(),
    mine: input.mining(),
    cannon: input.cannon(),
    aimX: aimWorld.x,
    aimY: aimWorld.y,
    undock: !!ui._undock,
  };
  ui._undock = false;
  if (shot) {
    if (shot.control.mouseLeft) control.mine = true;
    if (shot.control.mouseRight) control.cannon = true;
    if (shot.control.aim) {
      control.aimX = shot.control.aim.x;
      control.aimY = shot.control.aim.y;
    }
  }
  ui.thrusting = control.thrust && world.state.ship.fuel > 0;

  // Docking opens the right panel by itself; leaving closes nothing by itself.
  if (world.state.docked && !ui.panel && screen === SCREEN_PLAY && !shot) {
    openPanel(world.state.dockedAt === 'station' ? 'station' : 'convoy');
    announce(world.state.dockedAt === 'station' ? 'Docked at Meridian Gate.' : 'Docked at a trade convoy.');
  }

  acc += dt;
  let guard = 0;
  while (acc >= STEP && guard < 8) {
    world.step(STEP, control, false);
    acc -= STEP;
    simSteps += 1;
    guard += 1;
  }
  if (guard >= 8) acc = 0;

  // The world tells the loop when the run ends.
  if (world.state.outcome === 'won' && screen === SCREEN_PLAY) {
    screen = SCREEN_WON;
    saveBest();
    announce(`Survey complete: ${world.state.outcomeReason}`);
  } else if (world.state.outcome === 'lost' && screen === SCREEN_PLAY) {
    screen = SCREEN_OVER;
    saveBest();
    announce(`Lost: ${world.state.outcomeReason}`);
  }
  saveBest();

  // The screen reader hears the newest log line.
  const log = world.state.log;
  if (log.length !== lastLogLength) {
    lastLogLength = log.length;
    if (log.length > 0) announce(log[log.length - 1].text);
  }

  renderer.draw(world, screen, best, ui, now / 1000);
  paints += 1;
  if (shot && !shotReady && paints >= 2 && simSteps >= 20) {
    shotReady = true;
    window.__shotReady = true;
  }
}

requestAnimationFrame(frame);
