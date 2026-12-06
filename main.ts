// FARLANES III — the hand-in (Node 22, standard library only). The game is the game/
// folder beside this file: plain static files a desktop browser loads offline. This
// program hands it in: it copies game/ and screenshots/ to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored make.fun library.
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps: only text_max_bytes shapes the bytes; the rest refuse an entry
// the scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993
// files in game/ or 48 MiB of game files in all; a path under game/ over 1000 bytes).
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: DOSSIER_MAX_BYTES },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(handInSummary(out, dossier.length));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(handInReport(out, err));
  process.exitCode = 1;
}

/**
 * One line on stdout for a good hand-in: what was copied and how big the dossier is,
 * so a local run shows the entry is complete before it is ever submitted.
 */
function handInSummary(dir: string, dossierBytes: number): string {
  let files = 0;
  let bytes = 0;
  const walk = (d: string) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) { files += 1; bytes += lstatSync(p).size; }
    }
  };
  try {
    walk(join(dir, 'game'));
  } catch {
    // handInReport below would have caught a missing game/; the summary stays silent.
  }
  let shots = 0;
  try {
    shots = readdirSync(join(dir, 'screenshots')).filter((n) => !n.startsWith('.')).length;
  } catch {
    shots = 0;
  }
  return `main.ts: handed in ${files} game files (${bytes} bytes), ${shots} screenshot${shots === 1 ? '' : 's'}, dossier.json ${dossierBytes} bytes.`;
}

/**
 * What main.ts prints on stderr when buildDossier refuses: the quick checks it can run
 * itself (screenshots, game/ size and count, index.html), then buildDossier's own words.
 */
function handInReport(dir: string, err: Error): string {
  const found: string[] = [];
  const shotsDir = join(dir, 'screenshots');
  try {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    found.push(`screenshots: ${shots.length} file(s) — ${shots.join(', ') || 'none'}`);
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      found.push(`  ${name}: ${size} bytes${size > DOSSIER_MAX_BYTES ? ' — over the 256 KiB cap' : ''}`);
    }
    if (shots.length > DOSSIER_MAX_IMAGES) found.push(`too many screenshots: ${shots.length} > ${DOSSIER_MAX_IMAGES}`);
  } catch {
    found.push('screenshots: directory missing');
  }
  try {
    let files = 0;
    let bytes = 0;
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = join(d, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.isFile()) { files += 1; bytes += lstatSync(p).size; }
      }
    };
    walk(join(dir, 'game'));
    found.push(`game/: ${files} files, ${bytes} bytes`);
  } catch {
    found.push('game/: directory missing');
  }
  if (!existsSync(join(dir, 'game', 'index.html'))) found.push('game/index.html: missing');
  return `main.ts refused the hand-in:\n${found.map((line) => `  ${line}`).join('\n')}\nbuildDossier: ${err.message}`;
}
