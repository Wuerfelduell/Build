import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parseBlock, parseRequest, parseVillager, type Block, type Issue, type Request, type Villager } from "./schema.ts";

// Loads everything under content/: villagers (content/dorf/bewohner/<slug>.json), requests
// (content/anliegen/*.json, each an array) and the text bank (content/stimmen/**/*.jsonl,
// one block per line, empty lines and // comments skipped).

export const CONTENT_DIR = new URL("../../content/", import.meta.url).pathname;

export type Settlement = { name: string; description: string };
export type Content = {
  settlement: Settlement | null;
  villagers: Villager[];
  requests: Request[];
  blocks: Block[];
  issues: Issue[];
};

const files = (dir: string, ext: string): string[] =>
  existsSync(dir)
    ? (readdirSync(dir, { recursive: true }) as string[]).map((f) => f.replace(/\\/g, "/")).filter((f) => f.endsWith(ext)).sort()
    : [];

function readJson(path: string, label: string, issues: Issue[]): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    issues.push({ path: label, text: `kein gültiges JSON (${(e as Error).message})` });
    return undefined;
  }
}

export function loadContent(dir: string = CONTENT_DIR): Content {
  const issues: Issue[] = [];
  const sPath = join(dir, "dorf/siedlung.json");
  const s = existsSync(sPath) ? readJson(sPath, "dorf/siedlung.json", issues) : undefined;
  const settlement = s !== undefined && typeof s === "object" && s !== null ? (s as Settlement) : null;

  const villagers: Villager[] = [];
  for (const f of files(join(dir, "dorf/bewohner"), ".json")) {
    const label = `dorf/bewohner/${f}`;
    const slug = f.replace(/^.*\//, "").replace(/\.json$/, "");
    const raw = readJson(join(dir, "dorf/bewohner", f), label, issues);
    if (raw === undefined) continue;
    const own: Issue[] = [];
    const v = parseVillager(slug, raw, own);
    for (const i of own) issues.push({ path: `${label}: ${i.path}`, text: i.text });
    if (v !== null) villagers.push(v);
  }

  const requests: Request[] = [];
  for (const f of files(join(dir, "anliegen"), ".json")) {
    const label = `anliegen/${f}`;
    const raw = readJson(join(dir, "anliegen", f), label, issues);
    if (raw === undefined) continue;
    if (!Array.isArray(raw)) {
      issues.push({ path: label, text: "Liste von Anliegen erwartet" });
      continue;
    }
    raw.forEach((x, i) => {
      const r = parseRequest(x, issues, `${label}[${i}]`);
      if (r !== null) requests.push(r);
    });
  }

  const blocks: Block[] = [];
  for (const f of files(join(dir, "stimmen"), ".jsonl")) {
    const label = `stimmen/${f}`;
    readFileSync(join(dir, "stimmen", f), "utf8")
      .split(/\r?\n/)
      .forEach((raw, i) => {
        const line = raw.trim();
        if (line === "" || line.startsWith("//")) return;
        let json: unknown;
        try {
          json = JSON.parse(line);
        } catch {
          issues.push({ path: `${label}:${i + 1}`, text: "kein gültiges JSON" });
          return;
        }
        const b = parseBlock(json, issues, `${label}:${i + 1}`);
        if (b !== null) blocks.push(b);
      });
  }
  return { settlement, villagers, requests, blocks, issues };
}
