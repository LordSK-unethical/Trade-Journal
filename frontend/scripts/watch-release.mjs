// Rebuilds the Windows release (electron:dist) whenever frontend sources change.
// Usage: npm run release:watch   (from frontend/)
import { watch } from "node:fs";
import { spawn } from "node:child_process";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const targets = ["src", "electron", "index.html", "package.json", "vite.config.ts"];

let timer = null;
let building = false;
let pending = false;

function runBuild() {
  if (building) {
    pending = true;
    return;
  }
  building = true;
  console.log(`\n[release-watch] rebuilding release... ${new Date().toLocaleTimeString()}`);
  // shell: true is required on Windows to spawn npm.cmd.
  const child = spawn("npm run electron:dist", { cwd: root, stdio: "inherit", shell: true });
  child.on("exit", (code) => {
    building = false;
    console.log(`[release-watch] build ${code === 0 ? "succeeded" : `failed (exit ${code})`}`);
    if (pending) {
      pending = false;
      runBuild();
    }
  });
}

function schedule() {
  clearTimeout(timer);
  // Debounce: wait for a burst of saves to settle before rebuilding.
  timer = setTimeout(runBuild, 2000);
}

for (const target of targets) {
  watch(path.join(root, target), { recursive: true }, schedule).on("error", () => {});
}
console.log("[release-watch] watching for changes - press Ctrl+C to stop");
