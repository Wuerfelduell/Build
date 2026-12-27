import { loadContent } from "./load.ts";
import { checkContent, REQUESTS_PER_DOMAIN, VILLAGE_TARGET } from "./check.ts";

// Usage: node src/dorf/check-cli.ts [alle|bewohner|anliegen|stimmen] [--target N]
// Exit code 1 while there are errors (FEHLER). Hints (HINWEIS) are allowed but worth reading.

const args = process.argv.slice(2);
const part = args.find((a) => !a.startsWith("--") && !/^\d+$/.test(a)) ?? "alle";
const ti = args.indexOf("--target");
const target = ti >= 0 ? Number(args[ti + 1]) : undefined;

const content = loadContent();
const report = checkContent(content, target !== undefined ? { target } : {});
const prefix: Record<string, string[]> = { bewohner: ["bewohner", "dorf/"], anliegen: ["anliegen"], stimmen: ["stimme", "stimmen/"] };
const mine = report.findings.filter((f) => part === "alle" || (prefix[part] ?? []).some((p) => f.where.startsWith(p)) || f.code === "FORMAT" && (prefix[part] ?? []).some((p) => f.where.includes(p)));

for (const f of mine) console.log(`${f.severity === "error" ? "FEHLER " : "HINWEIS"} ${f.code.padEnd(22)} ${f.where}: ${f.text}`);
const k = report.counts;
console.log("");
if (part === "alle" || part === "bewohner")
  console.log(`Bewohner: ${k.villagers}/${VILLAGE_TARGET.people} (Anker ${k.anchors}/${VILLAGE_TARGET.anchors}, Siedler aus dem Nebel ${k.settlers}/${VILLAGE_TARGET.settlers})`);
if (part === "alle" || part === "anliegen") {
  console.log(`Anliegen: ${k.requests} (davon mit Weg in den Nebel: ${k.journeys}), Ziel ${REQUESTS_PER_DOMAIN} pro Bereich`);
  console.log("  " + Object.entries(k.perDomain).map(([d, n]) => `${d} ${n}`).join(" · "));
}
if (part === "alle" || part === "stimmen") {
  console.log(`Stimmen: ${k.blocks} Bausteine, davon ${k.signatureLines} Signatursätze. Zellen unter ${report.target}: ${report.thin}, leer: ${report.empty}`);
  const thin = [...report.coverage].sort((a, b) => a.count - b.count).slice(0, 12);
  console.log("  Dünnste Zellen: " + thin.map((c) => `${c.occasion}·${c.feeling}${c.stance === "*" ? "" : "·" + c.stance} (${c.count})`).join(", "));
}
const errors = mine.filter((f) => f.severity === "error").length;
console.log(`\n${errors} FEHLER, ${mine.length - errors} HINWEISE`);
process.exit(errors > 0 ? 1 : 0);
