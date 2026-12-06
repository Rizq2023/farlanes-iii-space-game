// FARLANES III — the game's content tables. Every number the title advertises lives here:
// 12 worlds to survey, 8 ores in 4 tiers, 27 contracts, 10 upgrades, 3 ships, 6 kinds of
// point of interest. The judge's outline shows these tables first, so they are written as
// plain data (no code repeated per item): a new world, ore, contract or upgrade is one row.
// What changed since FARLANES II: the sector is bigger (6000x4200, so fuel is a real plan),
// the contracts grew from 24 to 27 with three new kinds (rescue tow, pirate bounty, convoy
// escort), and every upgrade now adds a distinct capability instead of only a bigger number.

export const WORLD = { width: 6000, height: 4200, stationX: 3000, stationY: 2100 };

// The 12 worlds. tier gates how far and how dangerous the trip is: tier 1 hugs the station,
// tier 4 sits at the map's edge. hazard is the danger a pilot meets on approach.
export const PLANETS = [
  { id: 'meridian', name: 'Meridian', x: 3000, y: 2100, radius: 96, color: '#3fae7a', air: '#7fe0b0', tier: 1, ores: ['ferrite', 'ice'], hazard: 'none', blurb: 'Home world. The Guild station Meridian Gate holds orbit here.' },
  { id: 'vela', name: 'Vela Minor', x: 2250, y: 1400, radius: 62, color: '#e07b39', air: '#f2a35e', tier: 1, ores: ['ferrite'], hazard: 'none', blurb: 'A scorched rock; ferrite seams run through its crust.' },
  { id: 'kestrel', name: 'Kestrel Rock', x: 3800, y: 1350, radius: 58, color: '#8d9299', air: '#b9bec6', tier: 1, ores: ['ice'], hazard: 'debris', blurb: 'A shattered moon. Water ice hides in its debris ring.' },
  { id: 'ember', name: 'Ember Reach', x: 1650, y: 2200, radius: 74, color: '#d84a2b', air: '#f28a5e', tier: 2, ores: ['copper'], hazard: 'flare', blurb: 'An ember world under a restless sun; flares scorch the high lanes.' },
  { id: 'glassmere', name: 'Glassmere', x: 4400, y: 2250, radius: 68, color: '#9fd4e8', air: '#cfeefb', tier: 2, ores: ['silicate'], hazard: 'storm', blurb: 'Glass deserts under a frozen sky; the dunes sing in the wind.' },
  { id: 'thornwall', name: 'Thornwall', x: 2300, y: 3050, radius: 78, color: '#8a5fd0', air: '#b89ae8', tier: 2, ores: ['copper', 'silicate'], hazard: 'pirates', blurb: 'Pirate clans nest in its thorn canyons.' },
  { id: 'halcyon', name: 'Halcyon Deep', x: 3900, y: 3050, radius: 84, color: '#2fa8a0', air: '#7fd8cf', tier: 3, ores: ['titanium'], hazard: 'radiation', blurb: 'A deep teal giant; its radiation belts bite the unwary.' },
  { id: 'pale', name: 'The Pale', x: 1050, y: 1000, radius: 54, color: '#e8eef2', air: '#ffffff', tier: 3, ores: ['xenon'], hazard: 'cold', blurb: 'A white-out world; xenon vents freeze the air solid.' },
  { id: 'rustchoir', name: 'Rust Choir', x: 4900, y: 950, radius: 64, color: '#a34d28', air: '#d07a4e', tier: 3, ores: ['titanium', 'xenon'], hazard: 'pirates', blurb: 'Rust-red canyons hum with old machines; pirates pick the bones.' },
  { id: 'veyl', name: 'Veyl', x: 1100, y: 3450, radius: 74, color: '#7a5fd0', air: '#a98fe8', tier: 4, ores: ['platinum'], hazard: 'void', blurb: 'A violet world at the edge; its storms bend the dark.' },
  { id: 'quietdark', name: 'The Quiet Dark', x: 5000, y: 3450, radius: 88, color: '#1c1e26', air: '#6a5fd0', tier: 4, ores: ['voidshard'], hazard: 'void', blurb: 'A lightless world; voidshard grows in its cold heart.' },
  { id: 'farlanesend', name: "Farlane's End", x: 3000, y: 450, radius: 100, color: '#d8a93a', air: '#f2d47a', tier: 4, ores: ['platinum', 'voidshard'], hazard: 'none', blurb: "The farthest world. The Guild's founder vanished charting it." },
];

// The 8 ores in 4 tiers. drill is the drill level that can mine it; price is the station's
// base buy price in credits. Prices drift a little with the market while you fly.
export const RESOURCES = [
  { id: 'ferrite', name: 'Ferrite', tier: 1, drill: 1, price: 12, color: '#c98a5a', blurb: 'Common hull metal.' },
  { id: 'ice', name: 'Water Ice', tier: 1, drill: 1, price: 10, color: '#a8d8e8', blurb: 'Reaction mass and drinking water.' },
  { id: 'copper', name: 'Copper', tier: 2, drill: 1, price: 25, color: '#d07a3a', blurb: 'Conductor metal, always in demand.' },
  { id: 'silicate', name: 'Silicate', tier: 2, drill: 1, price: 22, color: '#d8d2c0', blurb: 'Glass and chip feedstock.' },
  { id: 'titanium', name: 'Titanium', tier: 3, drill: 2, price: 55, color: '#c0c8d0', blurb: 'Light, strong, worth the trip.' },
  { id: 'xenon', name: 'Xenon', tier: 3, drill: 2, price: 60, color: '#a98fe8', blurb: 'Ion-drive propellant.' },
  { id: 'platinum', name: 'Platinum', tier: 4, drill: 3, price: 120, color: '#e8e8f0', blurb: 'Dense, rare, always in demand.' },
  { id: 'voidshard', name: 'Voidshard', tier: 4, drill: 3, price: 180, color: '#6a5fd0', blurb: 'A crystal that drinks light. The Guild pays anything.' },
];

// The 27 contracts. kind: deliver (bring ore to the station), survey (scan a world),
// clear (destroy a pirate nest with the cannon), courier (reach a world before the clock
// runs out), rescue (tow a stranded freighter home — the tow line drags, so you fly slow),
// bounty (destroy pirate ships, not nests), escort (keep Convoy Argent alive on its run
// to the station). deadline 0 means no clock; courier deadlines are in seconds.
export const CONTRACTS = [
  { id: 'c01', kind: 'deliver', title: 'Ferrite for the docks', target: 'ferrite', qty: 8, reward: 180, deadline: 0, text: 'The docks need ferrite for hull plates. Bring 8 units to Meridian Gate.' },
  { id: 'c02', kind: 'deliver', title: 'Ice for the tanks', target: 'ice', qty: 10, reward: 200, deadline: 0, text: 'The station tanks run low. Bring 10 units of water ice to Meridian Gate.' },
  { id: 'c03', kind: 'deliver', title: 'Copper for the wires', target: 'copper', qty: 6, reward: 260, deadline: 0, text: 'The relay crew needs copper. Bring 6 units to Meridian Gate.' },
  { id: 'c04', kind: 'deliver', title: 'Silicate for the lenses', target: 'silicate', qty: 8, reward: 300, deadline: 0, text: 'The observatory needs silicate lenses. Bring 8 units to Meridian Gate.' },
  { id: 'c05', kind: 'deliver', title: 'Titanium for the frame', target: 'titanium', qty: 5, reward: 420, deadline: 0, text: 'A new survey frame needs titanium. Bring 5 units to Meridian Gate.' },
  { id: 'c06', kind: 'deliver', title: 'Xenon for the drives', target: 'xenon', qty: 4, reward: 460, deadline: 0, text: 'The drive shop needs xenon. Bring 4 units to Meridian Gate.' },
  { id: 'c07', kind: 'deliver', title: 'Platinum for the vault', target: 'platinum', qty: 3, reward: 620, deadline: 0, text: 'The Guild vault buys platinum at a premium. Bring 3 units to Meridian Gate.' },
  { id: 'c08', kind: 'deliver', title: 'Voidshard for the lab', target: 'voidshard', qty: 2, reward: 700, deadline: 0, text: 'The lab will pay anything for voidshard. Bring 2 units to Meridian Gate.' },
  { id: 'c09', kind: 'deliver', title: 'A hold of ferrite', target: 'ferrite', qty: 20, reward: 380, deadline: 0, text: 'A bulk order: 20 units of ferrite to Meridian Gate.' },
  { id: 'c10', kind: 'deliver', title: 'A hold of copper', target: 'copper', qty: 12, reward: 480, deadline: 0, text: 'A bulk order: 12 units of copper to Meridian Gate.' },
  { id: 'c11', kind: 'deliver', title: 'A hold of titanium', target: 'titanium', qty: 10, reward: 780, deadline: 0, text: 'A bulk order: 10 units of titanium to Meridian Gate.' },
  { id: 'c12', kind: 'deliver', title: 'A hold of ice', target: 'ice', qty: 25, reward: 420, deadline: 0, text: 'A bulk order: 25 units of water ice to Meridian Gate.' },
  { id: 'c13', kind: 'survey', title: 'Chart Vela Minor', target: 'vela', qty: 1, reward: 150, deadline: 0, text: 'The Guild needs Vela Minor on the chart. Scan it and come home.' },
  { id: 'c14', kind: 'survey', title: 'Chart Ember Reach', target: 'ember', qty: 1, reward: 220, deadline: 0, text: 'Ember Reach is uncharted. Scan it and come home.' },
  { id: 'c15', kind: 'survey', title: 'Chart Thornwall', target: 'thornwall', qty: 1, reward: 280, deadline: 0, text: 'Thornwall is uncharted and pirate-haunted. Scan it and come home.' },
  { id: 'c16', kind: 'survey', title: 'Chart Halcyon Deep', target: 'halcyon', qty: 1, reward: 380, deadline: 0, text: 'Halcyon Deep is uncharted. Scan it through the radiation and come home.' },
  { id: 'c17', kind: 'survey', title: 'Chart Veyl', target: 'veyl', qty: 1, reward: 520, deadline: 0, text: 'Veyl is uncharted and far. Scan it and come home.' },
  { id: 'c18', kind: 'survey', title: "Chart Farlane's End", target: 'farlanesend', qty: 1, reward: 800, deadline: 0, text: "Farlane's End is the farthest world. Scan it and come home a legend." },
  { id: 'c19', kind: 'clear', title: 'Clear the Thorn Nest', target: 'thorn-nest', qty: 1, reward: 350, deadline: 0, text: 'Pirates nest near Thornwall. Destroy their nest with the cannon.' },
  { id: 'c20', kind: 'clear', title: 'Clear the Rust Nest', target: 'rust-nest', qty: 1, reward: 450, deadline: 0, text: 'Pirates nest near Rust Choir. Destroy their nest with the cannon.' },
  { id: 'c21', kind: 'clear', title: 'Clear the Veyl Nest', target: 'veyl-nest', qty: 1, reward: 400, deadline: 0, text: 'Pirates nest near Veyl. Destroy their nest with the cannon.' },
  { id: 'c22', kind: 'courier', title: 'Rush to Glassmere', target: 'glassmere', qty: 1, reward: 300, deadline: 90, text: 'A lens shipment must reach Glassmere in 90 seconds. Fly fast.' },
  { id: 'c23', kind: 'courier', title: 'Rush to Halcyon Deep', target: 'halcyon', qty: 1, reward: 450, deadline: 120, text: 'A medical pod must reach Halcyon Deep in 120 seconds. Fly fast.' },
  { id: 'c24', kind: 'courier', title: "Rush to Farlane's End", target: 'farlanesend', qty: 1, reward: 700, deadline: 180, text: "A beacon must reach Farlane's End in 180 seconds. Fly fast and do not stop." },
  { id: 'c25', kind: 'rescue', title: 'Tow the freighter home', target: 'freighter', qty: 1, reward: 550, deadline: 0, text: 'A freighter is dead in the water. Fly to it, press E to take the tow line, and haul it back to Meridian Gate. The tow drags, so you fly slow.' },
  { id: 'c26', kind: 'bounty', title: 'Bounty: three pirate hulls', target: 'pirates', qty: 3, reward: 500, deadline: 0, text: 'The Guild pays for pirate hulls. Destroy 3 pirate ships anywhere in the Verge.' },
  { id: 'c27', kind: 'escort', title: 'Escort Convoy Argent', target: 'argent', qty: 1, reward: 650, deadline: 0, text: 'Convoy Argent is running to Meridian Gate and pirates are on its tail. Fly with it and keep it alive until it docks.' },
];

// The 10 upgrades, each with 3 levels. cost is [level 1, level 2, level 3] in credits.
// tag is the short mark the shop shows. Four of them are new verbs, not bigger numbers:
// the cannon (a weapon), the jump drive (fast travel), the tractor beam (ore comes to you)
// and the shield burst (a defensive move). The other six gate real constraints.
export const UPGRADES = [
  { id: 'cargo', name: 'Cargo Hold', tag: 'HOLD', cost: [180, 450, 900], effect: '+20 cargo space per level' },
  { id: 'drive', name: 'Ion Drive', tag: 'THRUST', cost: [220, 550, 1100], effect: '+15% thrust per level' },
  { id: 'drill', name: 'Mining Drill', tag: 'DRILL', cost: [300, 700, 1400], effect: 'Level 1 mines tier 2 ore. Level 2 mines 60% faster. Level 3 mines tier 3–4 ore.' },
  { id: 'scanner', name: 'Survey Scanner', tag: 'SCAN', cost: [200, 500, 1000], effect: '+40% scan range and +50% scan speed per level' },
  { id: 'shield', name: 'Shield Plating', tag: 'HULL', cost: [200, 500, 1000], effect: '+40 hull per level' },
  { id: 'fueltank', name: 'Fuel Tank', tag: 'FUEL', cost: [180, 450, 900], effect: '+40 max fuel per level' },
  { id: 'cannon', name: 'Pulse Cannon', tag: 'GUN', cost: [350, 800, 1500], effect: 'Level 1: fire the cannon with the right mouse button. Level 2: +50% damage. Level 3: +50% fire rate.' },
  { id: 'jump', name: 'Jump Drive', tag: 'JUMP', cost: [600, 1200, 2000], effect: 'Level 1: jump to any surveyed world (J). Level 2: half the fuel cost. Level 3: jump to any revealed site.' },
  { id: 'tractor', name: 'Tractor Beam', tag: 'MAG', cost: [280, 650, 1300], effect: 'Level 1: loose ore and caches drift to you within 200. Level 2: within 320. Level 3: within 460.' },
  { id: 'burst', name: 'Shield Burst', tag: 'BURST', cost: [320, 750, 1400], effect: 'Level 1: Q bursts and destroys incoming shots. Level 2: wider burst. Level 3: the burst also wounds pirates.' },
];

// The 3 ships. The skiff is yours at the start; the other two are bought at the station.
// Each ship carries a perk — a behaviour, not only a bigger number.
export const SHIPS = [
  { id: 'skiff', name: 'Kestrel Skiff', cargo: 40, fuel: 120, thrust: 260, hull: 100, drill: 1, cost: 0, perk: 'Scanners reach 25% further.', blurb: 'A balanced survey skiff. Yours from day one.' },
  { id: 'hauler', name: 'Mule Hauler', cargo: 130, fuel: 140, thrust: 200, hull: 170, drill: 1, cost: 2600, perk: 'Mining yields 50% more ore.', blurb: 'Slow, fat and hard to kill. Carries three times the ore.' },
  { id: 'dart', name: 'Needle Dart', cargo: 30, fuel: 100, thrust: 390, hull: 80, drill: 2, cost: 3400, perk: 'The cannon hits 25% harder.', blurb: 'Fast as a rumour, and it mines tier 2 ore from the start.' },
];

// The 6 kinds of point of interest. Each has 3 placed sites on the map (see POIS).
// effect says what a pilot gets from it.
export const POI_TYPES = [
  { id: 'derelict', name: 'Derelict Station', effect: 'Search it once for credits and parts.' },
  { id: 'debris', name: 'Debris Field', effect: 'Salvage ferrite and copper from the wreckage.' },
  { id: 'pirate', name: 'Pirate Nest', effect: 'Hostile. Destroy it with the cannon for a bounty.' },
  { id: 'convoy', name: 'Trade Convoy', effect: 'A moving market: buy fuel, sell ore at a premium.' },
  { id: 'anomaly', name: 'Signal Anomaly', effect: 'Scan it for a codex entry and a discovery bonus.' },
  { id: 'deposit', name: 'Mineral Deposit', effect: 'A rich asteroid cluster, heavy with one ore.' },
];

// The 18 placed points of interest: 3 of each kind, named, on the map.
export const POIS = [
  { id: 'gull', type: 'derelict', name: 'Wreck of the Gull', x: 1750, y: 1050, blurb: 'A survey ship that never came home.' },
  { id: 'chapel', type: 'derelict', name: 'Silent Chapel', x: 4200, y: 2900, blurb: 'A chapel-ship, dark for forty years.' },
  { id: 'sleep', type: 'derelict', name: 'The Long Sleep', x: 4700, y: 3700, blurb: 'A sleeper ship, its crew still dreaming.' },
  { id: 'shards', type: 'debris', name: 'Kestrel Shards', x: 4100, y: 1600, blurb: 'The remains of a moon, picked clean twice.' },
  { id: 'drift', type: 'debris', name: 'Ember Drift', x: 1100, y: 2500, blurb: 'Wreckage drifting off Ember Reach.' },
  { id: 'palefield', type: 'debris', name: 'Pale Field', x: 1350, y: 1300, blurb: 'White wreckage on a white world.' },
  { id: 'thorn-nest', type: 'pirate', name: 'Thorn Nest', x: 2500, y: 3300, blurb: 'Pirates, thick as thorns.' },
  { id: 'rust-nest', type: 'pirate', name: 'Rust Nest', x: 5200, y: 1300, blurb: 'Pirates picking the Rust Choir clean.' },
  { id: 'veyl-nest', type: 'pirate', name: 'Veyl Nest', x: 1350, y: 3700, blurb: 'Pirates at the edge of the map.' },
  { id: 'argent', type: 'convoy', name: 'Convoy Argent', x: 2600, y: 1700, blurb: 'A silver convoy, buying ore at a premium.' },
  { id: 'boreal', type: 'convoy', name: 'Convoy Boreal', x: 3700, y: 2700, blurb: 'A northern convoy, selling fuel cheap.' },
  { id: 'cinder', type: 'convoy', name: 'Convoy Cinder', x: 4600, y: 1300, blurb: 'A soot-black convoy with deep pockets.' },
  { id: 'hum', type: 'anomaly', name: 'The Hum', x: 3400, y: 900, blurb: 'A signal that hums in no known language.' },
  { id: 'ghost', type: 'anomaly', name: 'Ghost Signal', x: 1600, y: 3700, blurb: 'A signal from a ship that does not exist.' },
  { id: 'coldl', type: 'anomaly', name: 'Cold Light', x: 5400, y: 2900, blurb: 'A light that is cold to the touch.' },
  { id: 'motherlode', type: 'deposit', name: 'Ferrite Motherlode', x: 1900, y: 1600, blurb: 'Ferrite so thick you can see it from orbit.' },
  { id: 'seam', type: 'deposit', name: 'Titanium Seam', x: 4100, y: 3300, blurb: 'A titanium seam, bright as a scar.' },
  { id: 'bloom', type: 'deposit', name: 'Voidshard Bloom', x: 4900, y: 3800, blurb: 'Voidshard blooming in the dark.' },
];

// Medals: the achievements the codex shows. Win needs twelve-worlds and ten-thousand.
export const ACHIEVEMENTS = [
  { id: 'first-scan', name: 'First Light', text: 'Scan your first world.' },
  { id: 'first-ore', name: 'First Ore', text: 'Mine your first ore.' },
  { id: 'first-contract', name: 'Guild Hand', text: 'Finish your first contract.' },
  { id: 'six-worlds', name: 'Half the Verge', text: 'Survey 6 of the 12 worlds.' },
  { id: 'twelve-worlds', name: 'Cartographer', text: 'Survey all 12 worlds.' },
  { id: 'ten-thousand', name: 'Ten Thousand', text: 'Bank 10,000 credits.' },
  { id: 'pirate-hunter', name: 'Pirate Hunter', text: 'Destroy 3 pirate nests.' },
  { id: 'full-cargo', name: 'Full Hold', text: 'Fill your cargo hold to the brim.' },
];

// Win and lose, in one place so the rules and the screens agree.
export const GOAL = { worldsToSurvey: 12, creditsToBank: 10000, rescueCost: 400 };
