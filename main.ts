// SKYWARD LEDGER — hand-in program (Node 22, standard library only).
//
// The game is the static site under game/ (plain HTML/CSS/ES modules, no
// network). This program copies game/ and screenshots/ into the output
// directory and writes dossier.json there using the vendored make.fun
// library, which is the summary the judge reads.
//
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play:       node serve.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, type DossierCaps } from "./vendor/makefun-game.ts";

const root = fileURLToPath(new URL(".", import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Mirror the scorer's caps so a local run refuses what the grader refuses:
// at most 4 screenshots of 256 KiB, at most 993 entries and 48 MiB under
// game/, dossier text capped at 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outDir, { recursive: true });
cpSync(join(root, "game"), join(outDir, "game"), { recursive: true });
if (existsSync(join(root, "screenshots"))) {
  cpSync(join(root, "screenshots"), join(outDir, "screenshots"), { recursive: true });
}

const dossier = buildDossier(outDir, caps);
writeFileSync(join(outDir, "dossier.json"), dossier);
console.log(`Skyward Ledger handed in: dossier.json ${dossier.length} bytes -> ${outDir}`);
