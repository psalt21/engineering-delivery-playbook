// Assembles the static playground into _site/.
// tsc has already compiled src/gate-engine.ts to _site/gate-engine.js (plain ES module,
// no bundler). This script only copies the hand-written site files next to it.
import { cp, mkdir, writeFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "_site");

await access(path.join(out, "gate-engine.js")); // fails loudly if tsc did not run
await mkdir(out, { recursive: true });
await cp(path.join(root, "site"), out, { recursive: true });
await writeFile(path.join(out, ".nojekyll"), "");
console.log("Playground assembled in", path.relative(process.cwd(), out) || out);
