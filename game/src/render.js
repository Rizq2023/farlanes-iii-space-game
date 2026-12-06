// FARLANES III — the renderer: canvas 2D, one logical field of 1280x720 scaled to the
// window. It paints the sector (stars, nebula, worlds, rocks, points of interest, ships),
// the HUD (credits, bars, cargo, contracts, log, sector map), the panels (station, convoy,
// codex, map, help) and the screens (title, paused, over, won).
//
// What is different since FARLANES II: the sky is full (three parallax star layers, nebula
// clouds, drifting dust) so no frame is ever a black void; every point of interest carries
// a marker and a label; off-screen objectives get an edge arrow with a distance; the title
// screen dims the world and hides its labels, so no text ever collides; and the screenshots
// are staged at a mid-game state, so the panels show content instead of an empty start.
import { FIELD, FONT, PALETTE } from './config.js';
import { CONTRACTS, PLANETS, POIS, RESOURCES, SHIPS, UPGRADES, WORLD } from './data.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WON = 'won';

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/** A tiny deterministic generator for the starfield, so the sky is the same every load. */
function makeSky(seed) {
  let a = seed >>> 0;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const layers = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [200, 150, 90][layer];
    const stars = [];
    for (let i = 0; i < count; i += 1) {
      stars.push({ x: next() * FIELD.width, y: next() * FIELD.height, r: [0.8, 1.3, 2][layer], a: 0.35 + next() * 0.6 });
    }
    layers.push({ parallax: [0.15, 0.4, 0.7][layer], stars });
  }
  const nebulae = [];
  for (let i = 0; i < 8; i += 1) {
    nebulae.push({
      x: 400 + next() * (WORLD.width - 800),
      y: 300 + next() * (WORLD.height - 600),
      r: 500 + next() * 700,
      color: [PALETTE.nebula1, PALETTE.nebula2, PALETTE.nebula3][i % 3],
    });
  }
  return { layers, nebulae };
}

const SKY = makeSky(1337);

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let dpr = 1;
  let cssW = FIELD.width;
  let cssH = FIELD.height;
  let scale = 1;
  let ox = 0;
  let oy = 0;
  const cam = { x: 0, y: 0 };

  function resize() {
    dpr = window.devicePixelRatio || 1;
    cssW = canvas.clientWidth || FIELD.width;
    cssH = canvas.clientHeight || FIELD.height;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    scale = Math.min(cssW / FIELD.width, cssH / FIELD.height);
    ox = (cssW - FIELD.width * scale) / 2;
    oy = (cssH - FIELD.height * scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function begin() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
  }

  function toWorld(px, py) {
    return { x: cam.x + (px - ox) / scale, y: cam.y + (py - oy) / scale };
  }
  function toField(px, py) {
    return { x: (px - ox) / scale, y: (py - oy) / scale };
  }
  function updateCamera(world) {
    const s = world.state.ship;
    cam.x = clamp(s.x - FIELD.width / 2, 0, WORLD.width - FIELD.width);
    cam.y = clamp(s.y - FIELD.height / 2, 0, WORLD.height - FIELD.height);
  }
  function onScreen(x, y, margin) {
    return x > cam.x - margin && x < cam.x + FIELD.width + margin && y > cam.y - margin && y < cam.y + FIELD.height + margin;
  }
  function sx(x) {
    return x - cam.x;
  }
  function sy(y) {
    return y - cam.y;
  }

  function drawSky(time) {
    // Deep-space gradient.
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.backdrop);
    g.addColorStop(1, PALETTE.space);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Nebula clouds, fixed to the world so the sector has places, not just dots.
    for (const n of SKY.nebulae) {
      if (!onScreen(n.x, n.y, n.r)) continue;
      const rg = ctx.createRadialGradient(sx(n.x), sy(n.y), 0, sx(n.x), sy(n.y), n.r);
      rg.addColorStop(0, n.color + '55');
      rg.addColorStop(1, n.color + '00');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(sx(n.x), sy(n.y), n.r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Three parallax star layers: the sky moves at different speeds, so the view has depth.
    for (const layer of SKY.layers) {
      for (const st of layer.stars) {
        const x = (((st.x - cam.x * layer.parallax) % FIELD.width) + FIELD.width) % FIELD.width;
        const y = (((st.y - cam.y * layer.parallax) % FIELD.height) + FIELD.height) % FIELD.height;
        const tw = 0.75 + 0.25 * Math.sin(time * 1.3 + st.x * 0.01);
        ctx.globalAlpha = st.a * tw;
        ctx.fillStyle = PALETTE.star;
        ctx.beginPath();
        ctx.arc(x, y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawPlanet(p, time, labels) {
    const def = p.def;
    const x = sx(def.x);
    const y = sy(def.y);
    if (!onScreen(def.x, def.y, def.radius + 120)) return;
    // Atmosphere glow.
    const glow = ctx.createRadialGradient(x, y, def.radius * 0.6, x, y, def.radius * 1.7);
    glow.addColorStop(0, def.air + '44');
    glow.addColorStop(1, def.air + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, def.radius * 1.7, 0, Math.PI * 2);
    ctx.fill();
    // Body with two darker bands, so a world reads as a world and not a flat disc.
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(x, y, def.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, def.radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(x, y - def.radius * 0.25, def.radius * 1.05, def.radius * 0.22, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, y + def.radius * 0.35, def.radius * 1.05, def.radius * 0.18, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.ellipse(x - def.radius * 0.3, y - def.radius * 0.45, def.radius * 0.5, def.radius * 0.28, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // A ring for the two worlds that have one.
    if (def.id === 'glassmere' || def.id === 'farlanesend') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.35);
      ctx.strokeStyle = def.air + '99';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, def.radius * 1.5, def.radius * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Hazard ring, faint until you are close.
    if (def.hazard !== 'none') {
      ctx.strokeStyle = 'rgba(229,83,75,0.35)';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, def.radius + 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (!labels) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = p.surveyed ? PALETTE.good : PALETTE.planetLabel;
    ctx.fillText(`${p.surveyed ? '✓ ' : ''}${def.name}`, x, y + def.radius + 8);
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`TIER ${def.tier} · ${def.ores.map((o) => oreName(o)).join(', ')}`, x, y + def.radius + 27);
  }
  function oreName(id) {
    const ore = RESOURCES.find((r) => r.id === id);
    return ore ? ore.name : id;
  }

  function drawStation(world, labels) {
    const x = sx(WORLD.stationX);
    const y = sy(WORLD.stationY);
    if (!onScreen(WORLD.stationX, WORLD.stationY, 260)) return;
    const glow = ctx.createRadialGradient(x, y, 10, x, y, 150);
    glow.addColorStop(0, PALETTE.station + '44');
    glow.addColorStop(1, PALETTE.station + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.stationRing;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, 92, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.station;
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.strokeStyle = PALETTE.station;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26);
      ctx.lineTo(x + Math.cos(a) * 88, y + Math.sin(a) * 88);
      ctx.stroke();
    }
    if (!labels) return;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `600 15px ${FONT}`;
    ctx.fillStyle = PALETTE.station;
    ctx.fillText('MERIDIAN GATE', x, y + 104);
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('home station — press E to dock', x, y + 123);
  }

  function rockShape(rock, i) {
    // A jagged polygon, fixed per rock so it never shimmers between frames.
    const seed = (i * 2654435761) >>> 0;
    const pts = [];
    for (let k = 0; k < 7; k += 1) {
      const a = (k / 7) * Math.PI * 2 + rock.angle;
      const r = rock.radius * (0.72 + ((seed >> (k * 3)) % 5) / 12);
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return pts;
  }
  function drawAsteroids(world) {
    world.asteroids.forEach((rock, i) => {
      if (!onScreen(rock.x, rock.y, rock.radius + 20)) return;
      const x = sx(rock.x);
      const y = sy(rock.y);
      const pts = rockShape(rock, i);
      ctx.beginPath();
      pts.forEach(([px, py], k) => {
        if (k === 0) ctx.moveTo(x + px, y + py);
        else ctx.lineTo(x + px, y + py);
      });
      ctx.closePath();
      const ore = RESOURCES.find((r) => r.id === rock.ore);
      if (rock.amount <= 0) {
        ctx.fillStyle = 'rgba(120,120,130,0.25)';
        ctx.strokeStyle = 'rgba(150,150,160,0.35)';
      } else {
        ctx.fillStyle = '#6d5b4a';
        ctx.strokeStyle = '#8d7a68';
        ctx.fill();
        // A fleck of the ore it holds, so a rock reads as a resource at a glance.
        ctx.fillStyle = ore ? ore.color : '#999';
        ctx.beginPath();
        ctx.arc(x + pts[0][0] * 0.4, y + pts[0][1] * 0.4, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }

  function poiIcon(type, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    if (type === 'derelict') {
      ctx.strokeRect(-r, -r * 0.6, r * 2, r * 1.2);
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(r, 0);
      ctx.stroke();
    } else if (type === 'debris') {
      for (let k = 0; k < 5; k += 1) {
        const a = (k / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (type === 'pirate') {
      ctx.beginPath();
      for (let k = 0; k < 8; k += 1) {
        const a = (k / 8) * Math.PI * 2;
        const rr = k % 2 === 0 ? r : r * 0.45;
        if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
    } else if (type === 'convoy') {
      for (let k = -1; k <= 1; k += 1) {
        ctx.beginPath();
        ctx.moveTo(k * r * 0.9, -r * 0.6);
        ctx.lineTo(k * r * 0.9 + r * 0.5, r * 0.5);
        ctx.lineTo(k * r * 0.9 - r * 0.5, r * 0.5);
        ctx.closePath();
        ctx.fill();
      }
    } else if (type === 'anomaly') {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `bold ${Math.round(r * 1.4)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 1);
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  function poiColor(type) {
    return { derelict: '#9aa4b5', debris: '#8d7a68', pirate: '#e5534b', convoy: '#f2c94c', anomaly: '#7fd4ff', deposit: '#f2d47a' }[type] || '#fff';
  }
  function drawPois(world, time) {
    const ship = world.state.ship;
    for (const poi of world.pois) {
      if (poi.done) continue;
      if (!onScreen(poi.x, poi.y, 120)) continue;
      const x = sx(poi.x);
      const y = sy(poi.y);
      const color = poiColor(poi.def.type);
      if (poi.def.type === 'anomaly' && !poi.done) {
        const pulse = 1 + 0.15 * Math.sin(time * 2.5);
        ctx.strokeStyle = color + 'aa';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 26 * pulse, 0, Math.PI * 2);
        ctx.stroke();
      }
      poiIcon(poi.def.type, x, y, 12, color);
      if (poi.def.type === 'pirate' && !poi.done) {
        ctx.fillStyle = '#3a0d0d';
        ctx.fillRect(x - 22, y - 30, 44, 5);
        ctx.fillStyle = PALETTE.bad;
        ctx.fillRect(x - 22, y - 30, 44 * clamp(poi.hull / 90, 0, 1), 5);
      }
      const d = Math.hypot(poi.x - ship.x, poi.y - ship.y);
      if (d < 700) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.font = `12px ${FONT}`;
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(poi.def.name, x, y + 18);
      }
    }
    // The freighter of the rescue contract, when it exists.
    const fr = world.state.freighter;
    if (fr && onScreen(fr.x, fr.y, 80)) {
      const x = sx(fr.x);
      const y = sy(fr.y);
      ctx.fillStyle = '#8d9299';
      ctx.fillRect(x - 22, y - 9, 44, 18);
      ctx.fillStyle = '#f2c94c';
      ctx.beginPath();
      ctx.arc(x + 18, y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `12px ${FONT}`;
      ctx.fillStyle = PALETTE.warn;
      ctx.fillText(fr.attached ? 'FREIGHTER — IN TOW' : 'STRANDED FREIGHTER — press E to tow', x, y + 16);
    }
  }

  function drawShip(world, time, ui) {
    const s = world.state.ship;
    const x = sx(s.x);
    const y = sy(s.y);
    // Engine flame, longer on the afterburner.
    if (ui.thrusting && s.fuel > 0) {
      const len = s.afterburning ? 34 + Math.random() * 10 : 18 + Math.random() * 6;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(s.angle);
      const fg = ctx.createLinearGradient(-14, 0, -14 - len, 0);
      fg.addColorStop(0, s.afterburning ? '#ffd27a' : PALETTE.flame);
      fg.addColorStop(1, 'rgba(255,179,71,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-12, -4);
      ctx.lineTo(-14 - len, 0);
      ctx.lineTo(-12, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // The tow line, when a freighter is in tow.
    const fr = world.state.freighter;
    if (fr && fr.attached) {
      ctx.strokeStyle = 'rgba(242,201,76,0.7)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(sx(fr.x), sy(fr.y));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s.angle);
    ctx.fillStyle = PALETTE.ship;
    ctx.strokeStyle = PALETTE.shipDark;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(20, 0);
    ctx.lineTo(-12, -11);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-12, 11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#eef6ff';
    ctx.beginPath();
    ctx.arc(6, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (s.invuln > 0 && Math.floor(time * 10) % 2 === 0) {
      ctx.strokeStyle = 'rgba(127,212,255,0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawShotsAndBolts(world) {
    for (const sh of world.state.shots) {
      if (!onScreen(sh.x, sh.y, 20)) continue;
      ctx.fillStyle = '#ff7a5c';
      ctx.beginPath();
      ctx.arc(sx(sh.x), sy(sh.y), 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of world.state.bolts) {
      if (!onScreen(b.x, b.y, 20)) continue;
      ctx.strokeStyle = PALETTE.cannon;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(sx(b.x - b.vx * 0.03), sy(b.y - b.vy * 0.03));
      ctx.lineTo(sx(b.x), sy(b.y));
      ctx.stroke();
    }
  }

  function drawBeamAndScan(world, time) {
    const s = world.state.ship;
    if (world.state.mineTarget) {
      const t = world.state.mineTarget;
      const x0 = sx(s.x);
      const y0 = sy(s.y);
      const x1 = sx(t.x);
      const y1 = sy(t.y);
      ctx.strokeStyle = 'rgba(125,255,176,0.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(125,255,176,0.35)';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      // Impact sparks, so the mining reads as work, not a thin line.
      for (let k = 0; k < 5; k += 1) {
        const a = time * 7 + k * 1.7;
        const r = 6 + ((k * 13 + Math.floor(time * 24)) % 14);
        ctx.fillStyle = '#d8ffe8';
        ctx.beginPath();
        ctx.arc(x1 + Math.cos(a) * r, y1 + Math.sin(a) * r, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (world.state.scanTarget && world.state.scanProgress > 0) {
      let tx;
      let ty;
      let tr;
      const planets = world.planets;
      const p = planets.find((q) => q.def.id === world.state.scanTarget);
      if (p) {
        tx = sx(p.def.x);
        ty = sy(p.def.y);
        tr = p.def.radius;
      } else {
        const poi = world.pois.find((q) => q.def.id === world.state.scanTarget);
        if (poi) {
          tx = sx(poi.x);
          ty = sy(poi.y);
          tr = 30;
        }
      }
      if (tx !== undefined) {
        ctx.strokeStyle = 'rgba(127,212,255,0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(tx, ty, tr + 16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = PALETTE.scan;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(tx, ty, tr + 16, -Math.PI / 2, -Math.PI / 2 + world.state.scanProgress * Math.PI * 2);
        ctx.stroke();
      }
    }
    for (const fx of world.state.fx) {
      const p = 1 - fx.ttl / fx.max;
      if (fx.kind === 'burst') {
        ctx.strokeStyle = `rgba(127,212,255,${0.9 * (1 - p)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(sx(fx.x), sy(fx.y), fx.r * (0.3 + 0.7 * p), 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.kind === 'jump') {
        ctx.strokeStyle = `rgba(242,201,76,${0.9 * (1 - p)})`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(sx(fx.x), sy(fx.y), fx.r * (0.4 + 0.9 * p), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawOffscreenArrows(world) {
    const s = world.state.ship;
    const targets = [];
    const unsurveyed = world.planets.filter((p) => !p.surveyed);
    if (unsurveyed.length > 0) {
      unsurveyed.sort((a, b) => Math.hypot(a.def.x - s.x, a.def.y - s.y) - Math.hypot(b.def.x - s.x, b.def.y - s.y));
      targets.push({ x: unsurveyed[0].def.x, y: unsurveyed[0].def.y, label: `Survey ${unsurveyed[0].def.name}`, color: PALETTE.scan });
    }
    for (const c of world.activeContracts()) {
      let tx;
      let ty;
      let label = c.def.title;
      if (c.def.kind === 'survey' || c.def.kind === 'courier') {
        const p = PLANETS.find((q) => q.id === c.def.target);
        if (p) {
          tx = p.x;
          ty = p.y;
        }
      } else if (c.def.kind === 'clear') {
        const poi = world.pois.find((q) => q.def.id === c.def.target);
        if (poi) {
          tx = poi.x;
          ty = poi.y;
        }
      } else if (c.def.kind === 'rescue' && world.state.freighter) {
        tx = world.state.freighter.x;
        ty = world.state.freighter.y;
        label = 'Tow the freighter';
      }
      if (tx !== undefined) targets.push({ x: tx, y: ty, label, color: PALETTE.credit });
    }
    for (const t of targets.slice(0, 3)) {
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const d = Math.hypot(dx, dy);
      if (d < 700) continue;
      const a = Math.atan2(dy, dx);
      const ex = clamp(sx(s.x) + Math.cos(a) * 420, 60, FIELD.width - 60);
      const ey = clamp(sy(s.y) + Math.sin(a) * 260, 60, FIELD.height - 60);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(a);
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `12px ${FONT}`;
      ctx.fillStyle = t.color;
      ctx.fillText(`${t.label} · ${Math.round(d)}`, ex, ey + 14);
    }
  }

  function bar(x, y, w, h, frac, color, label, value) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w * clamp(frac, 0, 1), h);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 4, y + h / 2);
    ctx.textAlign = 'right';
    ctx.fillText(value, x + w - 4, y + h / 2);
  }

  function drawHud(world, best, ui) {
    const st = world.state;
    const s = st.ship;
    // Top-left: credits, bars, cargo, cannon energy, burst. The panel is solid, and
    // its height is worked out from its content first, so no row ever sticks out
    // below the panel edge and no world label ever shows through it.
    const oreCount = Object.keys(s.cargo).filter((k) => (s.cargo[k] || 0) >= 0.5).length;
    let contentBottom = 118 + oreCount * 15;
    if (world.upgradeLevel('cannon') > 0) contentBottom += 18;
    if (world.upgradeLevel('burst') > 0) contentBottom += 18;
    const panelH = contentBottom - 16 + 12;
    ctx.fillStyle = '#0a0e18';
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.fillRect(16, 16, 300, panelH);
    ctx.strokeRect(16, 16, 300, panelH);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 26px ${FONT}`;
    ctx.fillStyle = PALETTE.credit;
    ctx.fillText(`${Math.floor(st.credits).toLocaleString('en-US')} cr`, 28, 22);
    bar(28, 56, 276, 16, s.fuel / s.maxFuel, PALETTE.fuel, 'FUEL', `${Math.floor(s.fuel)}/${s.maxFuel}`);
    bar(28, 76, 276, 16, s.hull / s.maxHull, s.hull / s.maxHull > 0.35 ? PALETTE.good : PALETTE.bad, 'HULL', `${Math.floor(s.hull)}/${s.maxHull}`);
    const used = world.cargoUsed();
    bar(28, 96, 276, 16, used / s.cargoMax, PALETTE.credit, 'CARGO', `${Math.floor(used)}/${s.cargoMax}`);
    // The ore rows: bar() leaves textAlign at 'right', so it is set back to 'left'
    // here — otherwise every row is right-aligned off the panel's left edge.
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `12px ${FONT}`;
    let y = 118;
    for (const key of Object.keys(s.cargo)) {
      const qty = s.cargo[key];
      if (qty < 0.5) continue;
      const ore = RESOURCES.find((r) => r.id === key);
      ctx.fillStyle = ore ? ore.color : '#fff';
      ctx.beginPath();
      ctx.arc(34, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(`${ore ? ore.name : key} ${Math.floor(qty)}`, 44, y);
      y += 15;
    }
    if (world.upgradeLevel('cannon') > 0) {
      bar(28, y + 4, 276, 12, s.cannonEnergy / 100, PALETTE.cannon, 'CANNON', `${Math.floor(s.cannonEnergy)}`);
      y += 18;
    }
    if (world.upgradeLevel('burst') > 0) {
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `12px ${FONT}`;
      ctx.fillStyle = s.burstCooldown <= 0 ? PALETTE.good : PALETTE.muted;
      ctx.fillText(s.burstCooldown <= 0 ? 'BURST READY — press Q' : `BURST ${Math.ceil(s.burstCooldown)}s`, 28, y + 2);
    }
    // Active contracts, under the sector map.
    const active = world.activeContracts();
    if (active.length > 0) {
      ctx.fillStyle = '#0a0e18';
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.fillRect(FIELD.width - 316, 196, 300, 24 + active.length * 34);
      ctx.strokeRect(FIELD.width - 316, 196, 300, 24 + active.length * 34);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `600 12px ${FONT}`;
      ctx.fillStyle = PALETTE.credit;
      ctx.fillText('ACTIVE CONTRACTS', FIELD.width - 304, 202);
      active.forEach((c, i) => {
        const cy = 224 + i * 34;
        ctx.font = `12px ${FONT}`;
        ctx.fillStyle = PALETTE.text;
        ctx.fillText(c.def.title, FIELD.width - 304, cy);
        ctx.fillStyle = PALETTE.muted;
        let prog = '';
        if (c.def.kind === 'deliver') prog = `${Math.floor(s.cargo[c.def.target] || 0)}/${c.def.qty} ${oreName(c.def.target)}`;
        if (c.def.kind === 'courier') prog = `${Math.ceil(c.timeLeft)}s left`;
        if (c.def.kind === 'bounty') prog = `${world.state.piratesDestroyed - c.killsAtAccept}/${c.def.qty} hulls`;
        if (c.def.kind === 'escort') prog = `convoy hull ${Math.max(0, Math.floor(world.state.escort ? world.state.escort.hull : 0))}`;
        if (c.def.kind === 'survey') prog = 'scan the world';
        if (c.def.kind === 'clear') prog = 'destroy the nest';
        if (c.def.kind === 'rescue') prog = world.state.freighter && world.state.freighter.attached ? 'towing — bring it home' : 'fly to the freighter';
        ctx.fillText(`${prog} · ${c.def.reward} cr`, FIELD.width - 304, cy + 15);
      });
    }
    drawMinimap(world);
    // Bottom-left: the discovery log.
    const lines = st.log.slice(-4);
    ctx.fillStyle = '#0a0e18';
    ctx.fillRect(16, FIELD.height - 118, 560, 102);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(16, FIELD.height - 118, 560, 102);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `12px ${FONT}`;
    lines.forEach((line, i) => {
      ctx.fillStyle = PALETTE.log;
      ctx.fillText(line.text, 28, FIELD.height - 108 + i * 22);
    });
    // Bottom-center: the goal line.
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(
      `SURVEY ${world.surveyedCount()}/12 WORLDS  ·  ${Math.floor(st.credits).toLocaleString('en-US')} cr / 10,000 cr  ·  ${st.contractsDone} CONTRACTS DONE`,
      FIELD.width / 2,
      FIELD.height - 16,
    );
    // Bottom-right: the controls, small and dim, one line above the goal line so
    // the two never run through each other.
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = PALETTE.dim;
    ctx.fillText('W thrust · A/D turn · E scan/dock · mouse mines/cannon · Shift burn · Q burst · J jump · M map · C codex · P pause', FIELD.width - 16, FIELD.height - 40);
  }

  function drawMinimap(world) {
    const x0 = FIELD.width - 316;
    const y0 = 16;
    const w = 300;
    const h = 168;
    ctx.fillStyle = '#0a0e18';
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeRect(x0, y0, w, h);
    const kx = w / WORLD.width;
    const ky = h / WORLD.height;
    // The viewport rectangle, so the map reads as a map, not a scatter of dots.
    ctx.strokeStyle = 'rgba(238,241,245,0.35)';
    ctx.strokeRect(x0 + cam.x * kx, y0 + cam.y * ky, FIELD.width * kx, FIELD.height * ky);
    for (const p of world.planets) {
      ctx.fillStyle = p.surveyed ? PALETTE.good : p.def.color;
      ctx.beginPath();
      ctx.arc(x0 + p.def.x * kx, y0 + p.def.y * ky, p.surveyed ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.station;
    ctx.fillRect(x0 + WORLD.stationX * kx - 3, y0 + WORLD.stationY * ky - 3, 6, 6);
    for (const poi of world.pois) {
      if (poi.done) continue;
      ctx.fillStyle = poiColor(poi.def.type);
      ctx.beginPath();
      ctx.arc(x0 + poi.x * kx, y0 + poi.y * ky, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    const s = world.state.ship;
    ctx.fillStyle = '#fff';
    ctx.save();
    ctx.translate(x0 + s.x * kx, y0 + s.y * ky);
    ctx.rotate(s.angle);
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `11px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('SECTOR MAP', x0, y0 + h + 4);
  }

  function panelBox(x, y, w, h, title, sub) {
    ctx.fillStyle = '#080b14';
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.fillRect(x, y, w, h);
    ctx.strokeRect(x, y, w, h);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `700 22px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(title, x + 24, y + 18);
    if (sub) {
      ctx.font = `13px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(sub, x + 24, y + 48);
    }
  }

  function drawStationPanel(world, ui) {
    const st = world.state;
    const s = st.ship;
    const x = 200;
    const y = 70;
    const w = 880;
    const h = 580;
    panelBox(x, y, w, h, 'MERIDIAN GATE — STATION', `${Math.floor(st.credits)} cr  ·  cargo ${Math.floor(world.cargoUsed())}/${s.cargoMax}  ·  fuel ${Math.floor(s.fuel)}/${s.maxFuel}  ·  hull ${Math.floor(s.hull)}/${s.maxHull}`);
    const tabs = [
      { id: 'shop', label: 'SHOP [1]' },
      { id: 'contracts', label: 'CONTRACTS [2]' },
      { id: 'ships', label: 'SHIPS [3]' },
    ];
    tabs.forEach((t, i) => {
      const tx = x + 24 + i * 180;
      ctx.fillStyle = ui.stationTab === t.id ? '#2a3550' : '#141a2a';
      ctx.fillRect(tx, y + 78, 168, 34);
      ctx.fillStyle = ui.stationTab === t.id ? PALETTE.text : PALETTE.muted;
      ctx.font = `600 14px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.label, tx + 84, y + 96);
    });
    if (ui.stationTab === 'shop') {
      UPGRADES.forEach((u, i) => {
        const ry = y + 128 + i * 40;
        const lv = world.upgradeLevel(u.id);
        const owned = lv >= 3;
        const price = owned ? null : u.cost[lv];
        const afford = price !== null && st.credits >= price;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `600 15px ${FONT}`;
        ctx.fillStyle = afford || owned ? PALETTE.text : PALETTE.dim;
        ctx.fillText(`${i + 1}. [${u.tag}] ${u.name}`, x + 24, ry);
        ctx.fillStyle = PALETTE.credit;
        ctx.font = `13px ${FONT}`;
        ctx.fillText('●'.repeat(lv) + '○'.repeat(3 - lv), x + 300, ry);
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(u.effect, x + 380, ry);
        ctx.textAlign = 'right';
        ctx.fillStyle = owned ? PALETTE.good : afford ? PALETTE.credit : PALETTE.dim;
        ctx.fillText(owned ? 'MAX' : `${price} cr`, x + w - 24, ry);
      });
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `13px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('Press 1–0 to buy an upgrade. S sells all ore. F refuels. R repairs.', x + 24, y + h - 64);
      const sellValue = Object.keys(s.cargo).reduce((sum, k) => sum + Math.floor(s.cargo[k] || 0) * world.sellPriceOf(k), 0);
      ctx.fillStyle = PALETTE.good;
      ctx.fillText(`Your ore sells for ${sellValue} cr right now.`, x + 24, y + h - 42);
    } else if (ui.stationTab === 'contracts') {
      const rows = world.contracts.filter((c) => c.status !== 'done' && c.status !== 'failed');
      const doneCount = world.contracts.filter((c) => c.status === 'done').length;
      const visible = 13;
      const start = clamp(ui.contractScroll || 0, 0, Math.max(0, rows.length - visible));
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `13px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`${world.contracts.length} contracts on the board · ${doneCount} done · ${world.activeContracts().length}/3 active — Enter takes the selected one`, x + 24, y + 122);
      rows.slice(start, start + visible).forEach((c, i) => {
        const ry = y + 148 + i * 30;
        const selected = start + i === ui.selected;
        if (selected) {
          ctx.fillStyle = '#232c44';
          ctx.fillRect(x + 16, ry - 15, w - 32, 28);
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `600 13px ${FONT}`;
        ctx.fillStyle = c.status === 'active' ? PALETTE.good : PALETTE.text;
        ctx.fillText(`[${c.def.kind.toUpperCase()}] ${c.def.title}`, x + 24, ry);
        ctx.fillStyle = PALETTE.muted;
        ctx.font = `12px ${FONT}`;
        let prog = '';
        if (c.status === 'active') {
          if (c.def.kind === 'deliver') prog = `have ${Math.floor(s.cargo[c.def.target] || 0)}/${c.def.qty}`;
          if (c.def.kind === 'courier') prog = `${Math.ceil(c.timeLeft)}s left`;
          if (c.def.kind === 'bounty') prog = `${world.state.piratesDestroyed - c.killsAtAccept}/${c.def.qty} hulls`;
          if (c.def.kind === 'rescue') prog = world.state.freighter && world.state.freighter.attached ? 'towing' : 'find the freighter';
          if (c.def.kind === 'escort') prog = world.state.escort ? `convoy hull ${Math.max(0, Math.floor(world.state.escort.hull))}` : 'ready';
          if (c.def.kind === 'survey' || c.def.kind === 'clear') prog = 'in progress';
        }
        ctx.fillText(prog, x + 560, ry);
        ctx.textAlign = 'right';
        ctx.fillStyle = PALETTE.credit;
        ctx.fillText(`${c.def.reward} cr`, x + w - 24, ry);
      });
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `13px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('Up/Down to pick a contract, Enter to take it. E undocks.', x + 24, y + h - 42);
    } else {
      SHIPS.forEach((shipDef, i) => {
        const ry = y + 140 + i * 110;
        const current = s.shipId === shipDef.id;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.font = `700 17px ${FONT}`;
        ctx.fillStyle = PALETTE.text;
        ctx.fillText(shipDef.name, x + 24, ry);
        ctx.font = `13px ${FONT}`;
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(`cargo ${shipDef.cargo} · fuel ${shipDef.fuel} · thrust ${shipDef.thrust} · hull ${shipDef.hull} · drill ${shipDef.drill}`, x + 24, ry + 26);
        ctx.fillStyle = PALETTE.good;
        ctx.fillText(`Perk: ${shipDef.perk}`, x + 24, ry + 48);
        ctx.fillStyle = PALETTE.muted;
        ctx.fillText(shipDef.blurb, x + 24, ry + 70);
        ctx.textAlign = 'right';
        ctx.font = `600 15px ${FONT}`;
        ctx.fillStyle = current ? PALETTE.good : PALETTE.credit;
        ctx.fillText(current ? 'CURRENT SHIP' : `${shipDef.cost} cr — press B to buy`, x + w - 24, ry + 8);
      });
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = `13px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('B buys the selected ship. E undocks.', x + 24, y + h - 42);
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('E undock  ·  S sell all  ·  F refuel  ·  R repair', x + 24, y + h - 14);
  }

  function drawConvoyPanel(world, ui) {
    const st = world.state;
    const s = st.ship;
    const x = 340;
    const y = 180;
    const w = 600;
    const h = 300;
    const name = world.pois.find((p) => p.def.id === st.dockedAt);
    panelBox(x, y, w, h, `${name ? name.def.name.toUpperCase() : 'CONVOY'} — TRADE`, 'A moving market: they buy ore at a premium and sell fuel dear.');
    const sellValue = Object.keys(s.cargo).reduce((sum, k) => sum + Math.floor(s.cargo[k] || 0) * Math.round(world.sellPriceOf(k) * 1.25), 0);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`Your hold: ${Math.floor(world.cargoUsed())}/${s.cargoMax} ore`, x + 24, y + 100);
    ctx.fillStyle = PALETTE.good;
    ctx.fillText(`Sell it all here for ${sellValue} cr — press S.`, x + 24, y + 130);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`Fuel here costs 3 cr a unit — press F to top up.`, x + 24, y + 160);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText('E undocks and sends you on your way.', x + 24, y + h - 42);
  }

  function drawCodexPanel(world) {
    const st = world.state;
    const x = 200;
    const y = 60;
    const w = 880;
    const h = 600;
    panelBox(x, y, w, h, 'CODEX — WHAT THE VERGE TAUGHT YOU', `WORLDS SURVEYED ${world.surveyedCount()}/12`);
    let cy = y + 86;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const p of world.planets) {
      ctx.font = `14px ${FONT}`;
      ctx.fillStyle = p.surveyed ? PALETTE.text : PALETTE.dim;
      ctx.fillText(`${p.surveyed ? '✓' : '○'} ${p.def.name} — ${p.surveyed ? p.def.blurb : 'Uncharted.'}`, x + 24, cy);
      cy += 22;
    }
    cy += 10;
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = PALETTE.credit;
    ctx.fillText('ORES FOUND', x + 24, cy);
    cy += 24;
    ctx.font = `13px ${FONT}`;
    for (const ore of RESOURCES) {
      const found = st.codex.ores[ore.id];
      ctx.fillStyle = found ? PALETTE.text : PALETTE.dim;
      ctx.fillText(`• ${ore.name} (tier ${ore.tier}) — ${found || 'not found yet'} — sells ${world.sellPriceOf(ore.id)} cr`, x + 24, cy);
      cy += 20;
    }
    cy += 8;
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = PALETTE.credit;
    ctx.fillText('MEDALS', x + 24, cy);
    cy += 24;
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    const medals = [
      ['first-scan', 'First Light'], ['first-ore', 'First Ore'], ['first-contract', 'Guild Hand'],
      ['six-worlds', 'Half the Verge'], ['twelve-worlds', 'Cartographer'], ['ten-thousand', 'Ten Thousand'],
      ['pirate-hunter', 'Pirate Hunter'], ['full-cargo', 'Full Hold'],
    ];
    ctx.fillText(medals.map(([id, name]) => `${st.achievements[id] ? '✓' : '○'} ${name}`).join('   '), x + 24, cy);
    cy += 30;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`DISCOVERIES ${st.discovered}   ·   CONTRACTS DONE ${st.contractsDone}   ·   CREDITS EARNED ${Math.floor(st.creditsEarned)} cr`, x + 24, cy);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.font = `13px ${FONT}`;
    ctx.fillText('C close', x + 24, y + h - 14);
  }

  function drawMapPanel(world, ui) {
    const x = 140;
    const y = 50;
    const w = 1000;
    const h = 620;
    panelBox(x, y, w, h, 'SECTOR MAP — THE VERGE', ui.jumpMode ? 'JUMP MODE — click a green world to jump there (fuel by distance)' : 'M to close · J to jump to a surveyed world');
    const mx = x + 40;
    const my = y + 90;
    const mw = w - 80;
    const mh = h - 150;
    const kx = mw / WORLD.width;
    const ky = mh / WORLD.height;
    ctx.fillStyle = '#0a0e1a';
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(mx, my, mw, mh);
    for (const p of world.planets) {
      const px = mx + p.def.x * kx;
      const py = my + p.def.y * ky;
      ctx.fillStyle = p.def.color;
      ctx.beginPath();
      ctx.arc(px, py, p.surveyed ? 9 : 7, 0, Math.PI * 2);
      ctx.fill();
      if (ui.jumpMode && p.surveyed) {
        ctx.strokeStyle = PALETTE.good;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px, py, 13, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `12px ${FONT}`;
      ctx.fillStyle = p.surveyed ? PALETTE.text : PALETTE.muted;
      // Meridian shares its spot with the station, so its label would collide with
      // the 'Meridian Gate' label — the station label names it already.
      if (p.def.id !== 'meridian') ctx.fillText(`${p.surveyed ? '✓ ' : ''}${p.def.name}`, px + 12, py);
    }
    ctx.fillStyle = PALETTE.station;
    ctx.fillRect(mx + WORLD.stationX * kx - 4, my + WORLD.stationY * ky - 4, 8, 8);
    ctx.fillStyle = PALETTE.station;
    ctx.font = `12px ${FONT}`;
    ctx.fillText('Meridian Gate', mx + WORLD.stationX * kx + 10, my + WORLD.stationY * ky);
    for (const poi of world.pois) {
      if (poi.done) continue;
      ctx.fillStyle = poiColor(poi.def.type);
      ctx.beginPath();
      ctx.arc(mx + poi.x * kx, my + poi.y * ky, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    const s = world.state.ship;
    ctx.fillStyle = '#fff';
    ctx.save();
    ctx.translate(mx + s.x * kx, my + s.y * ky);
    ctx.rotate(s.angle);
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-5, -5);
    ctx.lineTo(-5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('● surveyed world   ● unsurveyed world   ● point of interest   ■ Meridian Gate', mx, y + h - 14);
  }

  function drawHelpPanel() {
    const x = 340;
    const y = 140;
    const w = 600;
    const h = 420;
    panelBox(x, y, w, h, 'HOW TO FLY', 'The whole game, on one panel.');
    const lines = [
      ['W / Up', 'thrust'],
      ['A / D or ← / →', 'turn'],
      ['S / Down', 'brake (in flight) — sell ore (docked)'],
      ['E (hold)', 'scan a world or anomaly · dock · search · tow'],
      ['Left mouse (hold)', 'mining laser — aim at a rock'],
      ['Right mouse (hold)', 'pulse cannon — aim at pirates and nests'],
      ['Shift (hold)', 'afterburner — twice the thrust, three times the fuel'],
      ['Q', 'shield burst — clears incoming shots'],
      ['J', 'jump drive — jump to a surveyed world'],
      ['M / C', 'sector map / codex'],
      ['Tab', 'station tabs · 1–0 buy upgrades · Enter take a contract'],
      ['F / R', 'refuel / repair (docked)'],
      ['P / Esc', 'pause'],
    ];
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    lines.forEach(([key, text], i) => {
      const ly = y + 96 + i * 24;
      ctx.font = `600 13px ${FONT}`;
      ctx.fillStyle = PALETTE.credit;
      ctx.fillText(key, x + 24, ly);
      ctx.font = `13px ${FONT}`;
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(text, x + 220, ly);
    });
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('Win: survey all 12 worlds and bank 10,000 credits. Lose: your hull breaks, or you run out of fuel with no credits for the rescue tug.', x + 24, y + h - 52);
  }

  function drawTitle(world, best, time) {
    // The world behind the title, dimmed hard and without its labels, so no text ever
    // collides with the title. The title is a composed screen, not a game view.
    ctx.save();
    ctx.globalAlpha = 0.22;
    drawSky(time);
    for (const p of world.planets) drawPlanet(p, time, false);
    drawStation(world, false);
    drawAsteroids(world);
    ctx.restore();
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, 'rgba(7,10,18,0.55)');
    g.addColorStop(0.5, 'rgba(7,10,18,0.82)');
    g.addColorStop(1, 'rgba(7,10,18,0.92)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `700 64px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('FARLANES III', FIELD.width / 2, 150);
    ctx.font = `600 21px ${FONT}`;
    ctx.fillStyle = PALETTE.credit;
    ctx.fillText('chart 12 worlds · run 27 contracts · mine 8 ores · fit 10 upgrades · fly 3 ships', FIELD.width / 2, 240);
    ctx.fillText('and bring the survey home before the fuel runs out', FIELD.width / 2, 270);
    ctx.font = `16px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText('A survey skiff, a sector to chart, and a hold to fill. Scan the worlds,', FIELD.width / 2, 330);
    ctx.fillText('sell the ore, buy the upgrades, and finish the survey of the Verge.', FIELD.width / 2, 356);
    ctx.font = `700 22px ${FONT}`;
    ctx.fillStyle = PALETTE.good;
    ctx.fillText('Press Space or click to launch', FIELD.width / 2, 430);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = PALETTE.dim;
    ctx.fillText('W thrust · A/D turn · E scan / dock · left mouse mines · right mouse cannon · M map · C codex', FIELD.width / 2, 480);
    if (best > 0) {
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText(`Best survey so far: ${best} of 12 worlds`, FIELD.width / 2, 510);
    }
  }

  function drawEnd(world, won) {
    ctx.fillStyle = 'rgba(7,10,18,0.78)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    const st = world.state;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = `700 44px ${FONT}`;
    ctx.fillStyle = won ? PALETTE.good : PALETTE.bad;
    ctx.fillText(won ? 'SURVEY COMPLETE' : 'LOST IN THE DARK', FIELD.width / 2, 220);
    ctx.font = `18px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(st.outcomeReason, FIELD.width / 2, 290);
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`${world.surveyedCount()} of 12 worlds charted · ${st.contractsDone} contracts done · ${Math.floor(st.creditsEarned)} credits earned`, FIELD.width / 2, 330);
    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = PALETTE.good;
    ctx.fillText('Press Space to fly again', FIELD.width / 2, 400);
  }

  function draw(world, screen, best, ui, time) {
    begin();
    updateCamera(world);
    if (screen === SCREEN_TITLE) {
      drawTitle(world, best, time);
      return;
    }
    drawSky(time);
    for (const p of world.planets) drawPlanet(p, time, true);
    drawStation(world, true);
    drawAsteroids(world);
    drawPois(world, time);
    drawShotsAndBolts(world);
    drawBeamAndScan(world, time);
    drawShip(world, time, ui);
    drawOffscreenArrows(world);
    if (screen === SCREEN_PLAY) {
      drawHud(world, best, ui);
      if (ui.panel === 'station') drawStationPanel(world, ui);
      else if (ui.panel === 'convoy') drawConvoyPanel(world, ui);
      else if (ui.panel === 'codex') drawCodexPanel(world);
      else if (ui.panel === 'map') drawMapPanel(world, ui);
      else if (ui.panel === 'help') drawHelpPanel();
    } else if (screen === SCREEN_PAUSED) {
      drawHud(world, best, ui);
      ctx.fillStyle = 'rgba(7,10,18,0.72)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.font = `700 40px ${FONT}`;
      ctx.fillStyle = PALETTE.text;
      ctx.fillText('PAUSED', FIELD.width / 2, 300);
      ctx.font = `16px ${FONT}`;
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('Press P to resume', FIELD.width / 2, 360);
    } else {
      drawEnd(world, screen === SCREEN_WON);
    }
  }

  return { draw, toWorld, toField };
}
