import { cpSync, rmSync, existsSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");
const buildLibraryScript = resolve(repoRoot, "packages/core/scripts/build-library.mjs");
const coreSrc = resolve(repoRoot, "packages/core/src");
const targetCoreDir = resolve(__dirname, "public/core");

if (!existsSync(coreSrc)) {
  throw new Error(`Missing core source directory: ${coreSrc}`);
}

execFileSync(process.execPath, [buildLibraryScript], { stdio: "inherit" });

rmSync(targetCoreDir, { recursive: true, force: true });
mkdirSync(targetCoreDir, { recursive: true });
cpSync(coreSrc, targetCoreDir, {
  recursive: true,
  filter: (src) => !src.endsWith(".d.ts") && !src.endsWith(".json"),
});

console.log(`Synced @tapetown-audio/recall-sheet ESM modules -> ${targetCoreDir}`);
