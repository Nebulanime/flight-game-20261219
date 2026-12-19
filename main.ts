// AURORA RUNNER — build entry (Node 22, stdlib only, deterministic).
// Copies game/ + screenshots/ into the output dir and writes dossier.json
// via the vendored make.fun kit. No network, no timestamps in output names.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

function copyTree(name: string): void {
  const from = join(repoRoot, name);
  const to = join(outputDir, name);
  if (!existsSync(from)) {
    mkdirSync(to, { recursive: true });
    return;
  }
  cpSync(from, to, { recursive: true, force: true });
}

function main(): void {
  // Fail loudly before copying anything if the game shell is missing;
  // a dossier without game/index.html is useless to the gate.
  const indexHtml = join(repoRoot, 'game', 'index.html');
  if (!existsSync(indexHtml)) {
    throw new Error(`aurora-runner: missing ${indexHtml} — nothing to package`);
  }
  mkdirSync(outputDir, { recursive: true });
  copyTree('game');
  copyTree('screenshots');
  const dossier = buildDossier(repoRoot, {
    text_max_bytes: 512 * 1024,
    screenshots: { max: 8, max_bytes: 2 * 1024 * 1024 },
    game_max_files: 200,
    game_max_bytes: 8 * 1024 * 1024,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`aurora-runner: wrote game/, screenshots/, dossier.json (${dossier.length} bytes) to ${outputDir}`);
}

main();
