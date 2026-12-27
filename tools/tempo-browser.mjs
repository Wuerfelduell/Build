// Optional local check with an existing Playwright installation, e.g.
// CHROMIUM=/usr/bin/chromium node tools/tempo-browser.mjs TEMPO-1
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { createServer } from "vite";

const { chromium } = createRequire(import.meta.url)("playwright");
const seed = process.argv[2] ?? "TEMPO-1";
const { seeds } = JSON.parse(readFileSync(new URL("../tests/fixtures/tempo-hashes.json", import.meta.url), "utf8"));
const expected = seeds.find((r) => r.seed === seed);
if (!expected) throw new Error("Unbekannter Seed " + seed);

const server = await createServer({ server: { host: "127.0.0.1", port: 0 }, logLevel: "error" });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  const page = await browser.newPage();
  // Serve an empty document from the same origin. Loading the game would start another generation.
  await page.route("**/tempo.html", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
  await page.goto(server.resolvedUrls.local[0] + "tempo.html");
  const hash = await page.evaluate(async (seed) => {
    const { generateCheckedWorld, generateSolvableWorld } = await import("/src/magic/solver/identify.ts");
    const result = generateSolvableWorld(seed);
    const worker = new Worker("/src/magic/worker.ts", { type: "module" });
    try {
      await new Promise((resolve, reject) => {
        worker.onerror = (e) => reject(new Error(e.message));
        worker.onmessage = ({ data }) => {
          if (!data.ok) return reject(new Error(data.reasons.join(", ")));
          if (data.ring !== result.reports.length - 1) return;
          if (JSON.stringify(data.world) !== JSON.stringify(result.world)) return reject(new Error("Worker-Welt weicht ab"));
          resolve();
        };
        worker.postMessage({ world: generateCheckedWorld(seed).world });
      });
    } finally {
      worker.terminate();
    }
    const bytes = new TextEncoder().encode(JSON.stringify(result));
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
    return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  }, seed);
  if (hash !== expected.hash) throw new Error(hash + " statt " + expected.hash);
  console.log(seed, "Chromium", browser.version(), "wie Node, Worker-Welt identisch", hash);
} finally {
  await browser?.close();
  await server.close();
}
