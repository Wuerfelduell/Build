// Browser loader for content/: Vite bundles the JSON and JSONL files, parsed with the same functions as Node.
import { parseBlock, parseRequest, parseVillager, type Block, type Issue, type Request, type Villager } from "../dorf/schema.ts";
import type { GameContent } from "./content.ts";

const villagerFiles = import.meta.glob("../../content/dorf/bewohner/*.json", { eager: true, import: "default" }) as Record<string, unknown>;
const requestFiles = import.meta.glob("../../content/anliegen/*.json", { eager: true, import: "default" }) as Record<string, unknown>;
const blockFiles = import.meta.glob("../../content/stimmen/**/*.jsonl", { eager: true, query: "?raw", import: "default" }) as Record<string, string>;
const settlementFile = import.meta.glob("../../content/dorf/siedlung.json", { eager: true, import: "default" }) as Record<string, { name: string; description: string }>;

export function loadBrowserContent(): GameContent & { issues: Issue[] } {
  const issues: Issue[] = [];
  const villagers: Villager[] = [];
  for (const [path, raw] of Object.entries(villagerFiles).sort()) {
    const slug = path.replace(/^.*\//, "").replace(/\.json$/, "");
    const v = parseVillager(slug, raw, issues);
    if (v) villagers.push(v);
  }
  const requests: Request[] = [];
  for (const [path, raw] of Object.entries(requestFiles).sort()) {
    (Array.isArray(raw) ? raw : []).forEach((r, i) => { const p = parseRequest(r, issues, `${path}[${i}]`); if (p) requests.push(p); });
  }
  const blocks: Block[] = [];
  for (const [path, text] of Object.entries(blockFiles).sort()) {
    text.split("\n").forEach((line, i) => {
      const t = line.trim();
      if (!t || t.startsWith("//")) return;
      try { const b = parseBlock(JSON.parse(t), issues, `${path}:${i + 1}`); if (b) blocks.push(b); } catch { issues.push({ path: `${path}:${i + 1}`, text: "kein JSON" }); }
    });
  }
  return { settlement: Object.values(settlementFile)[0] ?? null, villagers, requests, blocks, issues };
}
