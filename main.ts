// Emberlight Labyrinth — entry program (Node 22, standard library only).
//
// The game itself is the static site in game/ (open game/index.html in a
// desktop browser; it plays offline, no network, no libraries). This
// program hands it in: it copies game/ and screenshots/ beside this file
// into the output directory and writes dossier.json there with the
// vendored make.fun library, under the same caps the scorer applies.
//
// Locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// In the grader, /output is the default destination.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(output, { recursive: true });
cpSync(join(root, 'game'), join(output, 'game'), { recursive: true });

const shots = join(root, 'screenshots');
mkdirSync(join(output, 'screenshots'), { recursive: true });
if (existsSync(shots)) {
  cpSync(shots, join(output, 'screenshots'), { recursive: true });
}

// The caps from the bounty's gate: at most 4 screenshots of 256 KiB each,
// game/ within 993 entries and 48 MiB, no path over 1000 bytes. Passing
// them here makes a local run refuse exactly what the scorer would.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

writeFileSync(join(output, 'dossier.json'), buildDossier(output, caps));
console.log(`Emberlight Labyrinth handed in: game/, screenshots/ and dossier.json written to ${output}`);
