// Puts the Ruffle emulator and the sample games where the browser can load them.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const samples = join(root, "..", "sample-swf-files");

function emptyFolder(name) {
  const folder = join(root, "public", name);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  return folder;
}

const ruffle = join(root, "node_modules", "@ruffle-rs", "ruffle");
if (!existsSync(ruffle)) throw new Error("Ruffle is not installed. Run npm install first.");
cpSync(ruffle, emptyFolder("ruffle"), { recursive: true, filter: (path) => !/\.(map|d\.ts)$/.test(path) });

// Every SWF in sample-swf-files is listed on the page.
const games = emptyFolder("games");
const names = existsSync(samples) ? readdirSync(samples).filter((name) => /\.swf$/i.test(name)) : [];
for (const name of names) cpSync(join(samples, name), join(games, name));
if (!names.length) console.warn(`No sample games found in ${samples}, so the page will start empty.`);
