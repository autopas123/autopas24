import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const targets = ["main.js"];
for (const dir of ["js", "api"]) {
  walk(dir);
}

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full);
    else if (full.endsWith(".js") || full.endsWith(".mjs")) targets.push(full);
  }
}

let failed = 0;
for (const file of targets) {
  const res = spawnSync(process.execPath, ["--check", file], { stdio: "inherit" });
  if (res.status !== 0) {
    console.error(`SYNTAX FAIL: ${file}`);
    failed += 1;
  } else {
    console.log(`OK: ${file}`);
  }
}
if (failed > 0) process.exit(1);
console.log(`Checked ${targets.length} JS files cleanly.`);
